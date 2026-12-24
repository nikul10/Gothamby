require_relative "test_helper"

class ApiTest < ActionDispatch::IntegrationTest
  def sign_in(role)
    host! "localhost"
    get "/"
    assert_response :success
    token = Nokogiri::HTML(response.body).at_css('meta[name="csrf-token"]')["content"]
    password = JSON.parse(Rails.root.join("tmp/demo-test.json").read).fetch(role)
    post "/api/v1/session", params: { email: "#{role}@example.invalid", password: password },
      headers: { "X-CSRF-Token" => token }, as: :json
    assert_response :success
    @headers = { "X-CSRF-Token" => response.parsed_body["csrf"], "X-Workspace" => response.parsed_body["workspace"] }
  end

  test "T09 T15 export only a reviewed revision with escaped scene content and current access" do
    sign_in("analyst")
    author = member
    author.within do
      site = Entity.find_by!(code: "W01")
      service = Publication.new(author)
      draft = service.capture("<b>Summary</b>", "Depot", site, "deck")
      get "/api/v1/exports/#{draft.id}", headers: @headers
      assert_response :forbidden
      deck = service.revise(draft, "slide", "warehouse" => site.id, "text" => "<script>bad()</script> 北")
      get "/api/v1/studio/#{deck.id}/audience", headers: @headers
      assert_response :success
      assert_equal({ "ready" => true, "sources" => 1, "changed" => 0 }, response.parsed_body)
      note = service.revise(deck, "speaker_note", "scene" => deck.body.dig("scenes", 0, "id"), "text" => "Author only")
      get "/api/v1/studio", headers: @headers
      assert_includes response.body, "Author only"
      assert_not_includes deck.reload.body.to_json, "Author only"
      pending = service.revise(deck, "submit", {})
      reviewer = member("publisher")
      published = reviewer.within do
        assert_nil Artifact.find_by(id: note.id)
        Publication.new(reviewer).revise(pending, "publish", {})
      end
      get "/api/v1/exports/#{published.id}", headers: @headers
      assert_response :success
      assert_includes response.headers["Content-Disposition"], "attachment"
      assert_equal 1, Event.where(action: "export.html", resource_id: published.id, actor_id: author.user_id).count
      doc = Nokogiri::HTML5(response.body.force_encoding("UTF-8"))
      assert_not_includes doc.text, "Author only"
      assert_empty doc.css("script, img, iframe")
      assert_includes doc.at_css("section").text, "<script>bad()</script> 北"
      assert_includes doc.at_css("table").text, "W01"
      author.within do
        Artifact.append!(author, "message", "Dispatch", { text: "Check the gate", source: site.id, attachment: published.id })
      end
      get "/api/v1/studio", headers: @headers
      assert_includes response.body, "Check the gate"
      assert_equal "Depot", response.parsed_body.find { |entry| entry["kind"] == "message" }.dig("body", "preview", "summary")
      author.within { service.revise(published, "edit", "text" => "another draft") }
      get "/api/v1/studio", headers: @headers
      assert_not_includes response.body, "Check the gate"
      get "/api/v1/exports/#{published.id}", headers: @headers
      assert_response :not_found
      raise ActiveRecord::Rollback
    end
  end

  test "T05 scenario 05 compare stock using the effective and recorded dates through the API" do
    sign_in("steward")
    steward = member("steward")
    steward.within do |ws|
      row = travel_to(Time.utc(2026, 1, 5)) do
        Entity.create!(**ws.scope_ids, code: "LATE", name: "Historical", kind: "warehouse", cartons: 10)
      end
      travel_to(Time.utc(2026, 1, 9)) do
        row.correct!(cartons: 12, actor: steward.user, effective_on: "2026-01-05", reason: "Late count")
      end
      path = "/api/v1/objects/#{row.id}/count"
      get path, params: { effective: "2026-01-05", known: "2026-01-06" }, headers: @headers
      assert_response :success
      assert_equal 10, response.parsed_body.dig("then", "cartons")
      assert_equal 12, response.parsed_body.dig("now", "cartons")
      get path, params: { effective: "2026-01-03", known: "2026-01-04" }, headers: @headers
      assert_nil response.parsed_body.fetch("then")
      get path, params: { effective: "2026-01-05", known: "2026-01-04" }, headers: @headers
      assert_response :unprocessable_entity
      raise ActiveRecord::Rollback
    end
  end

  test "T02 T09 scenario 08 export permission removed while rendering blocks the response" do
    sign_in("analyst")
    author = member
    author.within do
      site = Entity.find_by!(code: "W01")
      report = Artifact.append!(author, "report", "Restricted at delivery", { rows: [ RecordView.summary(site) ] })
      changed = false
      revoke = lambda do |*args|
        next if changed || !args.last[:identifier].to_s.end_with?("publication.html.erb")
        changed = true
        member("administrator").within do
          Membership.connection.execute("SELECT set_config('atlas.manage', 'yes', true)")
          author.update!(can_export: false, epoch: author.epoch + 1)
        end
        author.within { nil }
      end
      old = author.epoch
      ActiveSupport::Notifications.subscribed(revoke, "render_template.action_view") do
        get "/api/v1/exports/#{report.id}", headers: @headers
      end
      assert changed
      assert_response :forbidden
      refute_includes response.body, report.title
      assert_not Event.exists?(action: "export.html", resource_id: report.id)
      get "/api/v1/objects", headers: @headers.merge("X-Access-Epoch" => old.to_s)
      assert_response :conflict
      assert_equal (old + 1).to_s, response.headers["X-Access-Epoch"]
      refute_includes response.body, "W01"
      raise ActiveRecord::Rollback
    end
  end

  test "T14 scenario 17 block compare and swap, command replay and conflict" do
    sign_in("analyst")
    author = member
    author.within do
      service = Publication.new(author)
      doc = service.capture("Review", "Baseline", Entity.find_by!(code: "W01"), "dossier")
      initial = service.revise(doc, "add_block", "block_kind" => "heading", "text" => "Original")
      part = initial.body["blocks"].first
      path = "/api/v1/studio/#{doc.stream_id}/blocks/#{part['id']}"
      headers = @headers.merge("Idempotency-Key" => SecureRandom.uuid, "If-Match" => part["version"].to_json)
      post path, headers: headers, params: { text: "Revision A" }, as: :json
      assert_response :created
      id = response.parsed_body["id"]
      post path, headers: headers, params: { text: "Revision A" }, as: :json
      assert_response :ok
      assert response.parsed_body["replay"]
      assert_equal id, response.parsed_body["id"]
      post path, headers: headers, params: { text: "Unexpected change" }, as: :json
      assert_response :conflict
      post path, headers: headers.merge("Idempotency-Key" => SecureRandom.uuid), params: { text: "Revision B" }, as: :json
      assert_response :conflict
      assert_equal "Revision A", Artifact.find(id).body.dig("blocks", 0, "text")
      assert_equal 3, Artifact.where(stream_id: doc.stream_id).count
      raise ActiveRecord::Rollback
    end
  end

  test "T19 audit reads are logged, paged and filtered without exposing command payloads" do
    sign_in("auditor")
    auditor = member("auditor")
    auditor.within do |ws|
      51.times do |i|
        Event.create!(**ws.scope_ids, actor_id: auditor.user_id, action: "test.operation", command: "private#{i}", watermark: i)
      end
      filters = { actor: auditor.user_id.first(8), action_name: "test.operation" }
      assert_difference -> { Event.where(action: "audit.viewed").count }, 2 do
        get "/api/v1/audit-events", params: filters, headers: @headers
        assert_response :success
        refute_includes response.body, "private"
        assert response.parsed_body["more"]
        first = response.parsed_body["rows"]
        assert_equal 50, first.size
        get "/api/v1/audit-events", params: filters.merge(before: first.last["id"]), headers: @headers
        assert_equal 1, response.parsed_body["rows"].size
        refute response.parsed_body["more"]
      end
      raise ActiveRecord::Rollback
    end
  end

  test "T19 operations require an administrator" do
    sign_in("reader")
    get "/api/v1/operations", headers: @headers, as: :json
    assert_response :forbidden
    sign_in("administrator")
    get "/api/v1/operations", headers: @headers, as: :json
    assert_response :success
    assert_kind_of Integer, response.parsed_body.fetch("failed")
    assert_kind_of Array, response.parsed_body.fetch("inventory")
  end

  test "T02 rejects missing identity, forged workspace, CSRF, and reader mutations" do
    get "/api/v1/objects", as: :json
    assert_response :unauthorized
    sign_in("reader")
    get "/api/v1/objects", headers: @headers.merge("X-Workspace" => SecureRandom.uuid), as: :json
    assert_response :conflict
    analyst = member
    analyst.within do
      draft = Artifact.append!(analyst, "report_review", "Not approved", { rows: [ RecordView.summary(Entity.find_by!(code: "W01")) ] })
      get "/api/v1/artifacts/#{draft.id}", headers: @headers, as: :json
      assert_response :not_found
      get "/api/v1/artifacts/#{draft.id}.pdf", headers: @headers
      assert_response :not_found
      get "/api/v1/objects", headers: @headers
      assert_not_includes response.body, "Not approved"
      raise ActiveRecord::Rollback
    end
    post "/api/v1/imports", params: { csv: Fixture.csv }, headers: @headers.except("X-CSRF-Token"), as: :json
    assert_response :unauthorized
    post "/api/v1/imports", params: { csv: Fixture.csv }, headers: @headers, as: :json
    assert_response :forbidden
    delete "/api/v1/session", headers: @headers, as: :json
    assert_response :no_content
    get "/api/v1/objects", headers: @headers, as: :json
    assert_response :unauthorized
  end

  test "T06 finance fields and edges unavailable by ID, graph and search" do
    sign_in("analyst")
    get "/api/v1/objects", headers: @headers, as: :json
    assert_response :success
    restricted = response.parsed_body["objects"].find { |o| o["code"] == "I03" }.fetch("id")
    sign_in("reader")
    get "/api/v1/objects", headers: @headers, as: :json
    assert_response :success
    assert_not_includes response.body, restricted
    assert_not_includes response.body, "I03"
    get "/api/v1/objects/#{restricted}", headers: @headers, as: :json
    assert_response :not_found
    assert_not_includes response.body, restricted
  end

  test "T04 stale revision and invalid CSV make no changes" do
    sign_in("analyst")
    headers = @headers.merge("Idempotency-Key" => SecureRandom.uuid, "If-Match" => '"-1"')
    post "/api/v1/imports", params: { csv: Fixture.csv }, headers: headers, as: :json
    assert_response :conflict
    headers["If-Match"] = '"0"'
    post "/api/v1/imports", params: { csv: Fixture.csv(22..23).sub("W23", "") }, headers: headers, as: :json
    assert_response :unprocessable_entity
    get "/api/v1/objects", headers: @headers, as: :json
    assert_equal 0, response.parsed_body["watermark"]
    assert_not_includes response.body, "W22"
  end

  test "T04 replay under a fresh command key preserves the watermark and batch" do
    sign_in("analyst")
    receipts = 2.times.map do
      headers = @headers.merge("Idempotency-Key" => SecureRandom.uuid, "If-Match" => '"0"')
      post "/api/v1/imports", params: { csv: Fixture.csv }, headers: headers, as: :json
      assert_response :ok
      assert_equal 0, response.parsed_body.fetch("added")
      response.parsed_body.fetch("id")
    end
    assert_equal 1, receipts.uniq.size
    get "/api/v1/objects", headers: @headers, as: :json
    assert_equal 0, response.parsed_body.fetch("watermark")
  end

  test "T08 T13 T18 scenario 08 revocation blocks active session and byte ranges" do
    sign_in("reader")
    reader = member("reader")
    admin = member("administrator")
    headers = @headers.merge("Range" => "bytes=0-5")
    if MediaSample.original.file?
      get "/api/v1/media", headers: headers
      assert_response :partial_content
    end
    admin.within do
      Membership.connection.execute("SELECT set_config('atlas.manage', 'yes', true)")
      reader.update!(denied: true)
      %w[objects studio media visuals/annotation].each do |path|
        get "/api/v1/#{path}", headers: headers, as: :json
        assert_response :unauthorized
        assert_includes response.headers["Cache-Control"], "no-store"
      end
      raise ActiveRecord::Rollback
    end
  end

  test "T18 authorized byte ranges, bounded clips and reader export denial" do
    skip "Generate training media with bin/media" unless MediaSample.original.file?
    sign_in("analyst")
    get "/api/v1/media", headers: @headers.merge("Range" => "bytes=5-20")
    assert_response :partial_content
    assert_equal 16, response.body.bytesize
    get "/api/v1/media", headers: @headers.merge("Range" => "bytes=999999999-")
    assert_equal 416, response.status
    analyst = member
    analyst.within do
      input = ActionController::Parameters.new(start: 0, finish: 1, title: "Gate")
      clip = MediaSample.segment(analyst, Entity.find_by!(code: "W01"), input)
      get "/api/v1/media/#{clip.id}", headers: @headers.merge("Range" => "bytes=0-9")
      assert_response :partial_content
      assert_equal 1, Event.where(action: "export.clip", resource_id: clip.id).count
      raise ActiveRecord::Rollback
    end
    sign_in("reader")
    get "/api/v1/media/#{SecureRandom.uuid}", headers: @headers
    assert_response :forbidden
  end
end
