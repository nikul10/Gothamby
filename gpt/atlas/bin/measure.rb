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
    FROM memberships JOIN workspaces ON workspaces.id=memberships.workspace_id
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
puts JSON.pretty_generate(objects: 100_000, edges: 500_000, sessions: clients.size, cpus: Etc.nprocessors,
  client_peak: File.readlines("/proc/self/status").grep(/^VmHWM/).first&.strip, timeouts: 0, results: metrics)
clients.each(&:close)
