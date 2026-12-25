require_relative "test_helper"

class RoleMatrixTest < ActionDispatch::IntegrationTest
  READERS = %w[reader analyst publisher steward].freeze
  ROLES = (READERS + %w[auditor administrator]).freeze
  AUTHORS = %w[analyst publisher].freeze
  IMPORTERS = %w[analyst steward].freeze

  # Keep login throttling intact. Each test browser has its own cookies and
  # address from the documentation-only IPv4 range.
  def login(role)
    reset!
    integration_session.remote_addr = "192.0.2.#{ROLES.index(role) + 1}"
    host! "localhost"
    get "/"
    token = Nokogiri::HTML(response.body).at_css('meta[name="csrf-token"]')["content"]
    password = JSON.parse(Rails.root.join("tmp/demo-test.json").read).fetch(role)
    post "/api/v1/session", params: { email: "#{role}@example.invalid", password: password },
      headers: { "X-CSRF-Token" => token }, as: :json
    assert_response :success
    account = response.parsed_body
    assert_equal role, account["role"]
    @headers = { "X-CSRF-Token" => account["csrf"], "X-Workspace" => account["workspace"], "X-Access-Epoch" => account["epoch"].to_s }
  end

  def request_api(path, payload = nil, status: 200)
    if payload
      post "/api/v1/#{path}", headers: @headers, params: payload, as: :json
    else
      get "/api/v1/#{path}", headers: @headers, as: :json
    end
    assert_equal status, response.status, "#{path} in #{integration_session.remote_addr}"
    assert_includes response.headers["Cache-Control"], "no-store", path
    response.parsed_body
  end

  test "T02 T19 T24 six real sessions enforce independent dashboard, governance and export rights" do
    author = member
    author.within do
      warehouse = Entity.find_by!(code: "W01")
      report = Artifact.append!(author, "report", "Role comparison", { rows: [ RecordView.summary(warehouse) ] })
      matrix = {
        READERS => %w[briefing objects catalog studio patterns schema-revisions visuals/layout visuals/annotation] +
          [ "objects/#{warehouse.id}", "objects/#{warehouse.id}/links", "objects/#{warehouse.id}/fields", "artifacts/#{report.id}" ],
        IMPORTERS => %w[fixture runs mappings],
        AUTHORS => [ "assignees", "exports/#{report.id}", "artifacts/#{report.id}.pdf" ],
        %w[steward] => [ "resolutions", "objects/#{warehouse.id}/retention" ],
        %w[auditor] => %w[audit-events],
        %w[administrator] => %w[operations access]
      }
      ROLES.each do |role|
        login(role)
        matrix.each do |roles, paths|
          paths.each do |path|
            request_api(path, status: roles.include?(role) ? 200 : 403)
            next if roles.include?(role)
            assert_not_includes response.body, warehouse.id
            assert_not_includes response.body, report.title
          end
        end
        next unless READERS.include?(role)
        objects = request_api("objects").fetch("objects")
        invoices = objects.select { |row| row["kind"] == "invoice" }
        assert_equal(role == "analyst" ? %w[I01 I02 I03] : %w[I01 I02], invoices.pluck("code"))
        assert_equal invoices.size, request_api("briefing")["invoices"]
      end
      raise ActiveRecord::Rollback
    end
  end

  test "T02 T19 T24 disallowed roles cannot submit commands or obtain export packages" do
    key = SecureRandom.uuid
    commands = {
      %w[administrator] => %W[invitations retention access/#{key} operations/retry],
      %w[steward] => %W[schema-revisions schema-revisions/preview resolutions resolutions/#{key} objects/#{key}/facts objects/#{key}/fields],
      IMPORTERS => %W[mappings imports imports/preview imports/validate runs runs/#{key} objects/#{key}/assertions],
      AUTHORS => %W[collections artifacts patterns studio studio/#{key} studio/#{key}/blocks/#{key} media offline],
      %w[publisher] => %W[artifacts/#{key}/approve],
      READERS => %w[lookup queries patterns/run intelligence]
    }
    ROLES.each do |role|
      login(role)
      commands.each do |allowed, paths|
        next if allowed.include?(role)
        paths.each { |path| request_api(path, {}, status: 403) }
      end
    end
  end

  test "T09 T14 T19 T24 changes in source visibility remove titles, conversations, links and citations" do
    author = member
    author.within do
      site = Entity.find_by!(code: "W01")
      other = Entity.find_by!(code: "W02")
      service = Publication.new(author)
      draft = service.capture("Restricted briefing title", "Access", other, "deck")
      scene = service.revise(draft, "slide", "warehouse" => site.id, "text" => "Restricted ramp")
      pending = service.revise(scene, "submit", {})
      service.revise(pending, "comment", "text" => "Private ramp details", "region" => "Scene 1")
      report = Artifact.append!(author, "report", "Restricted inventory", { rows: [ RecordView.summary(site) ] })
      Artifact.append!(author, "message", "Dispatch", { source: other.id, attachment: report.id, text: "Check restricted inventory" })
      login("publisher")
      assert_includes request_api("briefing").fetch("pending").pluck("label"), pending.title
      assert_includes request_api("objects").fetch("reports").pluck("title"), report.title
      assert_equal 1, request_api("lookup", { term: "W01" })["citations"].size
      assert_equal [ 3, 2, 1 ], request_api("studio/#{pending.stream_id}/history").pluck("revision")
      assert_includes request_api("studio").to_json, "Private ramp details"
      author.within { site.update!(finance: true) }
      assert_not_includes request_api("briefing").fetch("pending").pluck("label"), pending.title
      assert_not_includes request_api("objects").fetch("reports").pluck("title"), report.title
      assert_empty request_api("lookup", { term: "W01" })["citations"]
      assert_empty request_api("studio/#{pending.stream_id}/history")
      assert_not_includes request_api("studio").to_json, "Private ramp details"
      assert_not_includes request_api("studio").to_json, "Check restricted inventory"
      request_api("objects/#{site.id}", status: 404)
      request_api("objects/#{site.id}/links", status: 404)
      request_api("artifacts/#{report.id}.pdf", status: 403)
      request_api("exports/#{report.id}", status: 403)
      result = request_api("queries", { search: "Depot 01", sort: -1, bbox: "72,23,73,24", include_links: true })
      %w[rows buckets links related].each { |key| assert_empty result.fetch(key) }
      assert_equal 0, result["shipments"]
      analysis = request_api("intelligence", { view: "shortage", target: 80, cross_region: true })
      assert_equal 19, analysis.dig("summary", "count")
      assert_not_includes analysis.to_json, site.id
      login("analyst")
      assert_equal site.id, request_api("objects/#{site.id}").dig("object", "id")
      raise ActiveRecord::Rollback
    end
  end
end
