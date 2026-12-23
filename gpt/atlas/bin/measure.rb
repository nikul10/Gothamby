require "pg"
require "json"
require "benchmark"
require "etc"

target = ENV.fetch("DRILL_TARGET")
abort unless target.match?(/\Aatlas_drill_[a-f0-9]{24}\z/)
clients = Array.new(10) { PG.connect(dbname: target) }
clients.each do |db|
  db.exec("SET statement_timeout = '5s'")
  db.exec(<<~SQL)
    SELECT set_config('atlas.tenant', tenant_id::text, false),
      set_config('atlas.workspace', workspace_id::text, false),
      set_config('atlas.actor', user_id::text, false)
    FROM memberships JOIN workspaces ON workspaces.id=memberships.workspace_id WHERE memberships.role='reader'
  SQL
end
queries = {
  profile: "SELECT * FROM entities WHERE id=$1",
  filter: "SELECT id,code,cartons FROM entities WHERE kind='warehouse' AND region='West' AND cartons>=100 ORDER BY code LIMIT 50",
  graph: "SELECT e.id,e.code FROM links l JOIN entities e ON e.id=l.target_id WHERE origin_id=$1 LIMIT 500"
}
db = clients.first
ids = db.exec("SELECT id FROM entities LIMIT 200").column_values(0)
abort "Wrong dataset" unless db.exec("SELECT count(*) FROM entities").getvalue(0, 0) == "100000" &&
  db.exec("SELECT count(*) FROM links").getvalue(0, 0) == "500000"
results = clients.each_with_index.map do |client, index|
  Thread.new do
    samples = queries.keys.to_h { |key| [ key, [] ] }
    20.times do |n|
      queries.each do |key, statement|
        args = key == :filter ? [] : [ ids[index * 20 + n] ]
        elapsed = Benchmark.realtime do
          rows = client.exec_params(statement, args)
          raise "Unexpected cardinality" unless rows.ntuples == { graph: 5, profile: 1, filter: 50 }.fetch(key)
        end
        samples[key] << elapsed * 1000
      end
    end
    samples
  end
end.map(&:value)
metrics = queries.to_h do |key, statement|
  values = results.flat_map { |r| r[key] }.sort
  plan = db.exec_params("EXPLAIN " + statement, key == :filter ? [] : [ ids.first ]).column_values(0)
  [ key, { n: values.size, p50_ms: values[99].round(2), p95_ms: values[189].round(2), plan: plan } ]
end
report = { objects: 100_000, edges: 500_000, sessions: clients.size, cpus: Etc.nprocessors,
  client_peak: File.readlines("/proc/self/status").grep(/^VmHWM/).first&.strip, timeouts: 0, results: metrics }
clients.each(&:close)

# Use the Rails request stack on the same disposable volume fixture.
# No network transport, worker or browser time is included in these samples.
require_relative "../config/environment"
abort unless Rails.env.test?
ActiveRecord::Base.establish_connection(ActiveRecord::Base.connection_db_config.configuration_hash.merge(database: target, pool: 14))
abort unless ApplicationRecord.connection.current_database == target && Workspace.count == 1
report[:db_preparation_ms] = (Benchmark.realtime { WebDatabase.prepare! } * 1000).round(2)
space = Workspace.first.id
sessions = Array.new(10) do
  client = ActionDispatch::Integration::Session.new(Rails.application)
  client.host! "localhost"
  client.get "/"
  csrf = Nokogiri::HTML(client.response.body).at_css('meta[name="csrf-token"]')["content"]
  client.post "/api/v1/session", params: { email: "volume@example.invalid", password: ENV.fetch("VOLUME_KEY") },
    headers: { "X-CSRF-Token" => csrf }, as: :json
  abort "Login failed" unless client.response.successful?
  [ client, { "X-CSRF-Token" => client.response.parsed_body["csrf"], "X-Workspace" => space } ]
end
samples = sessions.each_with_index.map do |(client, headers), index|
  Thread.new do
    series = { profile: [], filter: [], graph: [] }
    11.times do |n|
      id = ids[index * 11 + n]
      series.each_key do |operation|
        elapsed = Benchmark.realtime do
          case operation
          when :profile then client.get "/api/v1/objects/#{id}", headers: headers, as: :json
          when :graph then client.get "/api/v1/objects/#{id}/links", headers: headers, as: :json
          when :filter then client.post "/api/v1/queries", params: { region: "West", minimum: 100 }, headers: headers, as: :json
          end
        end
        raise "Request failed for #{operation} (#{client.response.status})" unless client.response.successful?
        body = client.response.parsed_body
        raise "Wrong profile" if operation == :profile && body.dig("object", "id") != id
        raise "Wrong link count" if operation == :graph && body.fetch("objects").size != 5
        raise "Wrong page size" if operation == :filter && body.fetch("rows").size != 50
        series[operation] << elapsed * 1000
      end
    end
    series
  end
end.map(&:value)
report[:rails_in_process] = samples.first.keys.to_h do |key|
  # Keep and report the cold first request per session separately as well as the combined run.
  first = samples.map { |series| series.fetch(key).first }.sort
  warm = samples.flat_map { |series| series.fetch(key).drop(1) }.sort
  values = (first + warm).sort
  [ key, { n: values.size, p50_ms: values[54].round(2), p95_ms: values[104].round(2),
    first_per_session_ms: first.map { |v| v.round(2) },
    warm: { n: warm.size, p50_ms: warm[49].round(2), p95_ms: warm[94].round(2) } } ]
end
# Include a real commit and reconciliation. No queue wait or UI polling is included.
observer = Membership.find_by!(role: "analyst")
observer.within { WatchDelivery.new(observer).save(title: "Capacity", minimum: 500, status: "enabled") }
updates = 20.times.map do |index|
  elapsed = Benchmark.realtime do
    observer.within do |workspace|
      workspace.lock!
      site = Entity.find(ids.first)
      site.update!(cartons: index.even? ? 501 : 450, revision: site.revision + 1)
      workspace.increment!(:watermark)
      WatchDelivery.capture!(workspace, observer.user_id, [ site.id ])
    end
    ReconcileJob.perform_now(space)
  end
  observer.within { raise "Watch mismatch" unless Artifact.where(kind: "alert").count == index + 1 }
  elapsed * 1000
end.sort
report[:watch_in_process] = { n: updates.size, p50_ms: updates[9].round(2), p95_ms: updates[18].round(2) }
report[:rails_peak] = File.readlines("/proc/self/status").grep(/^VmHWM/).first&.strip
report[:cpu_model] = File.readlines("/proc/cpuinfo").grep(/^model name/).first&.split(":")&.last&.strip
report[:recorded] = Time.now.utc.iso8601
File.write("tmp/benchmark.json", JSON.pretty_generate(report) + "\n")
File.chown(Rails.root.stat.uid, Rails.root.stat.gid, "tmp/benchmark.json") if Process.uid.zero?
