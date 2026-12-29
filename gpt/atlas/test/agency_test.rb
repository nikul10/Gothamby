require_relative "test_helper"

class AgencyTest < ActiveSupport::TestCase
  def register(portal, role = "analyst")
    actor = member(role, portal)
    actor.within { yield AgencyRegister.new(actor), actor }
  end

  test "police incident assignment, handover and resolution preserve the original report" do
    register("Police") do |book, _|
      item = book.create(title: "Exercise", category: "Lost property", priority: "Urgent", note: "Initial")
      assert_raises(WarehouseImport::Invalid) { book.change(item.id, operation: "Resolve", note: "Early") }
      assigned = book.change(item.id, operation: "Assign", desk: "Community desk", note: "Assigned")
      assert_raises(ActiveRecord::RecordNotFound) { book.change(item.id, operation: "Assign", desk: "Community desk", note: "Stale") }
      handed = book.change(assigned.id, operation: "Hand over", desk: "Property office", note: "Found")
      resolved = book.change(handed.id, operation: "Resolve", note: "Returned")
      assert_equal "Resolved", resolved.body["state"]
      assert_equal [ 4, 3, 2, 1 ], book.history(item.stream_id).pluck(:revision)
      assert_equal "Initial", item.reload.body["note"]
      assert_raises(WarehouseImport::Invalid) { book.change(resolved.id, operation: "Register exhibit", note: "Invalid") }
      register("CID") do |other, _|
        assert_empty other.history(item.stream_id)
        assert_not_includes other.overview[:items].pluck(:id), resolved.id
      end
      raise ActiveRecord::Rollback
    end
  end

  test "CID custody remains with the sender until the named recipient accepts" do
    register("CID") do |book, owner|
      item = book.create(title: "Exercise", note: "Intake")
      input = { operation: "Register exhibit", seal: "REF-1", description: "Training sheet", note: "Logged" }
      logged = book.change(item.id, input)
      assert_raises(WarehouseImport::Invalid) { book.change(logged.id, input) }
      offer = { operation: "Offer transfer", seal: "REF-1", note: "Request" }
      assert_raises(WarehouseImport::Invalid) { book.change(logged.id, offer.merge(recipient: member("publisher").id)) }
      target = member("publisher", "CID")
      pending = book.change(logged.id, offer.merge(recipient: target.id))
      assert_equal owner.id, pending.body["exhibits"].first["holder"]
      accept = { operation: "Accept transfer", seal: "REF-1", note: "Seal intact" }
      assert_raises(Pundit::NotAuthorizedError) { book.change(pending.id, accept) }
      register("CID", "publisher") do |review, _|
        close = { operation: "Close file", note: "Reviewed" }
        assert_raises(WarehouseImport::Invalid) { review.change(pending.id, close) }
        receipt = review.change(pending.id, accept)
        assert_equal target.id, receipt.body["exhibits"].first["holder"]
        assert_equal "Closed", review.change(receipt.id, close).body["state"]
      end
      raise ActiveRecord::Rollback
    end
  end

  test "a video observation records a human review without mutating custody or accepting raw video" do
    register("CID") do |book, _|
      item = book.create(title: "Video exercise", note: "Intake")
      input = { operation: "Video observation", source: "training-flight-v1", time_ms: 1530, tag: "Condition", note: "Inspect roof", data: "untrusted" }
      [ { source: "http://example.invalid" }, { time_ms: -1 }, { time_ms: 30_001 }, { tag: "Other" } ].each do |change|
        assert_raises(WarehouseImport::Invalid) { book.change(item.id, input.merge(change)) }
      end
      note = book.change(item.id, input)
      assert_equal input.slice(:source, :time_ms, :tag).stringify_keys, note.body["media"]
      assert_equal item.body["exhibits"], note.body["exhibits"]
      assert_equal "Open", note.body["state"]
      assert_not_includes note.body.to_json, "untrusted"
      register("CID", "publisher") do |review, _|
        closed = review.change(note.id, operation: "Close file", note: "Reviewed")
        assert_nil closed.body["media"]
        assert_raises(WarehouseImport::Invalid) { review.change(closed.id, input) }
      end
      raise ActiveRecord::Rollback
    end
  end

  test "Defence workshops accept valid service estimates and record returns" do
    register("Defence") do |book, _|
      item = book.create(title: "Training generator", family: "Power", note: "Intake")
      fields = { operation: "Schedule service", note: "Inspection" }
      [ -1, 0, 73, "2", 1.5 ].each { |hours| assert_raises(WarehouseImport::Invalid) { book.change(item.id, fields.merge(hours: hours)) } }
      plan = book.change(item.id, fields.merge(hours: 4))
      assert_equal "Service", plan.body["state"]
      ready = book.change(plan.id, operation: "Complete service", note: "Passed")
      assert_equal "Ready", ready.body["state"]
      assert_nil ready.body["hours"]
      raise ActiveRecord::Rollback
    end
  end
end

class AgencyAccessTest < ActionDispatch::IntegrationTest
  test "relief snapshots enforce workspace and version, save once and log the exercise" do
    path = "/api/v1/agency/relief"
    headers = login("publisher", "Defence", "192.0.2.95")
    member("publisher", "Defence").within do |ws|
      settings = { people: 150, litres: 15, capacity: 3000, stock: 2000, output: 50, bays: 2, outage: 6,
        delivery: 500, arrival: 12, delay: 8, hours: 48, step: 2, backup: 4, buffer: 500 }
      post "#{path}/preview", params: settings, headers: headers, as: :json
      assert_response :success
      preview = response.parsed_body
      assert_equal 25, preview.dig("snapshot", "stress").length
      input = { reviewed: true, note: "Rehearsal", token: preview.fetch("token") }
      cmd = headers.merge("If-Match" => %("#{ws.watermark}"), "Idempotency-Key" => SecureRandom.uuid)
      post path, params: input, headers: cmd, as: :json
      assert_response :created
      id = response.parsed_body.fetch("id")
      post path, params: input, headers: cmd, as: :json
      assert response.parsed_body["replay"]
      assert_equal 1, Event.where(action: "agency.relief_saved", resource_id: id).count
      post path, params: input, headers: cmd.merge("Idempotency-Key" => SecureRandom.uuid), as: :json
      assert_response :conflict
      get path, headers: headers
      assert_equal id, response.parsed_body.first.fetch("id")
      get "#{path}/#{id}", headers: headers
      assert_equal preview["snapshot"], response.parsed_body.fetch("snapshot")
      get "#{path}/#{id}", headers: login("analyst", "Police", "192.0.2.95")
      assert_response :forbidden
      raise ActiveRecord::Rollback
    end
  end

  test "review assessments use the command lock and share only read access with readers" do
    headers = login("analyst", "Defence", "192.0.2.93")
    actor = member("analyst", "Defence")
    actor.within do |ws|
      item = AgencyRegister.new(actor).create(title: "Pump", family: "Water", note: "Check")
      path = "/api/v1/agency/review/#{item.stream_id}/assessments"
      cmd = headers.merge("If-Match" => %("#{ws.watermark}"), "Idempotency-Key" => SecureRandom.uuid)
      input = { reviewed: true, record_id: item.id, question: "What delayed service?", hypotheses: [ "Parts", "Queue" ],
        confidence: "Low", judgment: "Both remain possible", gap: "Check schedule",
        rows: [ { id: item.id, note: "Received", ratings: %w[Neutral Unclear] } ] }
      post path, params: input, headers: cmd, as: :json
      assert_response :created
      id = response.parsed_body.fetch("id")
      post path, params: input, headers: cmd, as: :json
      assert response.parsed_body["replay"]
      assert_equal 1, Event.where(action: "agency.assessment_saved", resource_id: id).count
      post path, params: input, headers: cmd.merge("Idempotency-Key" => SecureRandom.uuid), as: :json
      assert_response :conflict
      reader = login("reader", "Defence", "192.0.2.93")
      get path, headers: reader
      assert_response :success
      assert_equal [ id ], response.parsed_body.fetch("items").pluck("id")
      post path, params: input, headers: reader, as: :json
      assert_response :forbidden
      raise ActiveRecord::Rollback
    end
  end

  test "review reports require a current snapshot and a unique command" do
    headers = login("publisher", "Defence", "192.0.2.89")
    member("publisher", "Defence").within do |ws|
      path = "/api/v1/agency/after-action"
      post path, params: { days: 14 }, headers: headers, as: :json
      assert_response :success
      input = { token: response.parsed_body.fetch("token"), reviewed: true, note: "Review capacity" }
      cmd = headers.merge("If-Match" => %("#{ws.watermark}"), "Idempotency-Key" => SecureRandom.uuid)
      post "#{path}/reports", params: input, headers: cmd, as: :json
      assert_response :created
      id = response.parsed_body.fetch("id")
      post "#{path}/reports", params: input, headers: cmd, as: :json
      assert response.parsed_body["replay"]
      assert_equal 1, Event.where(action: "agency.after_action_saved", resource_id: id).count
      fresh = cmd.merge("Idempotency-Key" => SecureRandom.uuid)
      post "#{path}/reports", params: input, headers: fresh, as: :json
      assert_response :conflict
      post "#{path}/reports", params: input, headers: fresh.merge("If-Match" => %("#{ws.reload.watermark}")), as: :json
      assert_response :unprocessable_content
      get "#{path}/reports", headers: headers
      assert_equal id, response.parsed_body.first.fetch("id")
      reader = login("reader", "Defence", "192.0.2.89")
      get "#{path}/reports", headers: reader
      assert_response :forbidden
      post path, params: { saved_id: id }, headers: reader, as: :json
      assert_response :forbidden
      raise ActiveRecord::Rollback
    end
  end

  test "action commands reject stale edits and replay once without exposing work to readers" do
    headers = login("publisher", "Defence", "192.0.2.88")
    actor = member("publisher", "Defence")
    actor.within do |ws|
      studio = AgencyBriefings.new(actor)
      draft = studio.draft(title: "Weekly desk", slides: [ { heading: "Check estimate", layout: "statement", content: "Workload", notes: "" } ])
      deck = studio.publish(draft.id, reviewed: true)
      path = "/api/v1/agency/actions"
      cmd = headers.merge("If-Match" => %("#{ws.watermark}"), "Idempotency-Key" => SecureRandom.uuid)
      input = { briefing: deck.id, position: 1, owner: member("analyst", "Defence").id, title: "Check capacity", note: "Confirm", hours: 24 }
      post path, params: input, headers: cmd, as: :json
      assert_response :created
      id = response.parsed_body["id"]
      post path, params: input, headers: cmd, as: :json
      assert response.parsed_body["replay"]
      assert_equal 1, Event.where(action: "agency.action_assigned", resource_id: id).count
      get "#{path}/#{id}", headers: headers
      assert_response :success
      assert_equal "Check estimate", response.parsed_body.dig("action", "heading")
      post "#{path}/#{id}", params: { operation: "Cancel", note: "Stale" }, headers: cmd.merge("Idempotency-Key" => SecureRandom.uuid), as: :json
      assert_response :conflict
      reader = login("reader", "Defence", "192.0.2.88")
      get path, headers: reader
      assert_response :forbidden
      get "#{path}/#{id}", headers: reader
      assert_response :forbidden
      raise ActiveRecord::Rollback
    end
  end

  test "publishing and exporting a briefing strips notes, escapes markup and audits the exact revision" do
    headers = login("publisher", "CID", "192.0.2.87")
    member("publisher", "CID").within do |ws|
      path = "/api/v1/agency/briefings"
      cmd = -> { headers.merge("If-Match" => %("#{ws.reload.watermark}"), "Idempotency-Key" => SecureRandom.uuid) }
      slide = { heading: "Opening", layout: "statement", content: "<script>bad()</script>", notes: "Secret notes" }
      settings = { staff: 1, hours: 1, review: 30, handover: 10, order: "priority" }
      planner = AgencyReadiness.new(member("publisher", "CID"))
      token = planner.compare(plans: [ settings, settings.merge(staff: 2) ])[:token]
      plan = planner.save(token: token, note: "Original rationale", choice: "A", reviewed: true)
      slides = [ slide, slide.merge(layout: "comparison"), slide.merge(layout: "stress") ]
      post path, params: { title: "Update", slides: slides, plan_id: plan.id }, headers: cmd.call, as: :json
      assert_response :created
      draft = response.parsed_body["id"]
      post "#{path}/#{draft}/publish", params: { reviewed: true }, headers: cmd.call, as: :json
      assert_response :created
      id = response.parsed_body["id"]
      get "#{path}/#{id}/download", headers: headers
      assert_response :forbidden
      member("administrator", "CID").within do
        Membership.connection.execute("SELECT set_config('atlas.manage', 'yes', true)")
        member("publisher", "CID").update!(can_export: true)
      end
      get "#{path}/#{draft}/download", headers: headers
      assert_response :not_found
      get "#{path}/#{id}/download", headers: headers
      assert_response :success
      assert_equal "text/html", response.media_type
      assert_includes response.body, "&lt;script&gt;"
      refute_includes response.body, "Secret notes"
      refute_includes response.body, "Original rationale"
      assert_includes response.body, plan.id
      assert_equal 2, Nokogiri::HTML(response.body).css("table caption").size
      assert_equal 1, Event.where(action: "export.agency_briefing", resource_id: id).count
      get "#{path}/#{id}/download", headers: login("reader", "CID", "192.0.2.87")
      assert_response :forbidden
      raise ActiveRecord::Rollback
    end
  end

  test "readiness snapshots are versioned and retries create one event" do
    headers = login("analyst", "Defence", "192.0.2.86")
    member("analyst", "Defence").within do |workspace|
      path = "/api/v1/agency/readiness"
      plan = { staff: 1, hours: 2, review: 40, handover: 15, order: "oldest" }
      post path, params: { plans: [ plan, plan.merge(staff: 2) ] }, headers: headers, as: :json
      assert_response :success
      data = { token: response.parsed_body.fetch("token"), note: "Test staffing", choice: "B", reviewed: true }
      command = headers.merge("If-Match" => %("#{workspace.watermark}"), "Idempotency-Key" => SecureRandom.uuid)
      post "#{path}/plans", params: data, headers: command, as: :json
      assert_response :created
      id = response.parsed_body.fetch("id")
      post "#{path}/plans", params: data, headers: command, as: :json
      assert response.parsed_body["replay"]
      assert_equal 1, Event.where(action: "agency.plan_saved", resource_id: id).count
      get "#{path}/plans", headers: headers
      assert_equal id, response.parsed_body.first["id"]
      reader = login("reader", "Defence", "192.0.2.86")
      post "#{path}/plans", params: data, headers: reader, as: :json
      assert_response :forbidden
      raise ActiveRecord::Rollback
    end
  end

  def login(role, portal, address = "192.0.2.85")
    reset!
    integration_session.remote_addr = address
    host! "localhost"
    get "/"
    token = Nokogiri::HTML(response.body).at_css('meta[name="csrf-token"]')["content"]
    password = JSON.parse(Rails.root.join("tmp/demo-test.json").read).fetch(role)
    post "/api/v1/session", params: { email: "#{role}@example.invalid", password: password, portal: portal },
      headers: { "X-CSRF-Token" => token }, as: :json
    account = response.parsed_body
    { "X-CSRF-Token" => account["csrf"], "X-Workspace" => account["workspace"] }
  end

  test "handovers accept current alert references and replay a single send command" do
    headers = login("analyst", "Police")
    author = member("analyst", "Police")
    author.within do |workspace|
      item = AgencyRegister.new(author).create(title: "Briefing example", category: "Lost property", priority: "Routine", note: "Training")
      path = "/api/v1/agency/handovers"
      get "/api/v1/agency/alerts", params: { q: item.title }, headers: headers
      entry = response.parsed_body["items"].find { |e| e["id"] == item.id }
      input = { recipient: member("publisher", "Police").id, title: "Late shift", note: "Desk needed", reviewed: true, items: [ entry ] }
      command = headers.merge("If-Match" => %("#{workspace.watermark}"), "Idempotency-Key" => SecureRandom.uuid)
      post path, params: input, headers: command, as: :json
      assert_response :created
      id = response.parsed_body.fetch("id")
      post path, params: input, headers: command, as: :json
      assert response.parsed_body["replay"]
      assert_equal 1, Event.where(action: "agency.handover_sent", resource_id: id).count
      get path, params: { group: "sent" }, headers: headers
      assert_equal id, response.parsed_body["items"].first["id"]
      get "#{path}/#{id}", headers: headers
      assert_equal item.id, response.parsed_body.dig("items", 0, "sent", "id")
      version = response.parsed_body["watermark"]
      command = headers.merge("If-Match" => %("#{version}"), "Idempotency-Key" => SecureRandom.uuid)
      post "#{path}/#{id}/respond", params: { operation: "Withdraw", response: "Updating" }, headers: command, as: :json
      assert_response :created
      raise ActiveRecord::Rollback
    end
  end

  test "alert commands require permission and support audit, retry and conflict detection" do
    author = member("analyst", "Police")
    headers = login("analyst", "Police")
    author.within do |workspace|
      item = AgencyRegister.new(author).create(title: "Queue proof", category: "Lost property", priority: "Routine", note: "Training")
      path = "/api/v1/agency/alerts"
      get path, params: { q: item.title }, headers: headers
      assert_response :success
      entry = response.parsed_body["items"].find { |e| e["id"] == item.id }
      assert_equal [ "intake" ], entry["rules"]
      command = headers.merge("If-Match" => %("#{workspace.watermark}"), "Idempotency-Key" => SecureRandom.uuid)
      body = { rules: entry["rules"], operation: "Claim", note: "" }
      post "#{path}/#{item.id}", params: body, headers: command, as: :json
      assert_response :created
      id = response.parsed_body["id"]
      post "#{path}/#{item.id}", params: body, headers: command, as: :json
      assert response.parsed_body["replay"]
      assert_equal 1, Event.where(action: "agency.alert_updated", resource_id: id).count
      post "#{path}/#{item.id}", params: body, headers: command.merge("Idempotency-Key" => SecureRandom.uuid), as: :json
      assert_response :conflict
      get "#{path}/#{item.stream_id}/history", headers: headers
      assert_equal [ "Claim" ], response.parsed_body.pluck("action")
      reader = login("reader", "Police")
      post "#{path}/#{item.id}", params: body, headers: reader, as: :json
      assert_response :forbidden
      raise ActiveRecord::Rollback
    end
  end

  test "report review, save and PDF export each enforce their permissions" do
    headers = login("analyst", "Defence")
    author = member("analyst", "Defence")
    member("administrator", "Defence").within do
      Membership.connection.execute("SELECT set_config('atlas.manage', 'yes', true)")
      author.update!(can_export: false)
      author.within do |workspace|
        item = AgencyRegister.new(author).create(title: "Training unit", family: "Power", note: "Received")
        path = "/api/v1/agency/review/#{item.stream_id}"
        get path, headers: headers
        assert_response :success
        assert_includes response.parsed_body.dig("draft", "text"), "Power"
        get "#{path}/timeline?group=records&order=asc", headers: headers
        assert_response :success
        assert_equal item.id, response.parsed_body["events"].first["id"]
        command = headers.merge("If-Match" => %("#{workspace.watermark}"), "Idempotency-Key" => SecureRandom.uuid)
        post "#{path}/reports", params: { reviewed: true, note: "Checked", record_id: item.id }, headers: command, as: :json
        assert_response :created
        id = response.parsed_body.fetch("id")
        url = "/api/v1/agency/reports/#{id}/download"
        get url, headers: headers
        assert_response :forbidden
        member("administrator", "Defence").within { author.update!(can_export: true) }
        get url, headers: headers
        assert_response :success
        assert_equal "application/pdf", response.media_type
        assert response.body.start_with?("%PDF-")
        assert_equal 1, Event.where(action: "export.agency_pdf", resource_id: id).count
        get "/api/v1/agency/reports/#{item.id}/download", headers: headers
        assert_response :not_found
      end
      raise ActiveRecord::Rollback
    end
  end

  test "document publication requires author, review, current version and a single command" do
    input = { title: "Agenda", pages: [ "Register test proof" ], reviewed: true, format: "Text" }
    headers = login("reader", "Defence")
    post "/api/v1/agency/documents", params: input, headers: headers, as: :json
    assert_response :forbidden
    post "/api/v1/agency/discover", params: { mode: "ask", question: "Total repair hours" }, headers: headers, as: :json
    assert_response :success
    assert_equal "report", response.parsed_body["mode"]
    headers = login("analyst", "Police")
    author = member("analyst", "Police")
    author.within do |workspace|
      headers.merge!("If-Match" => %("#{workspace.watermark}"), "Idempotency-Key" => SecureRandom.uuid)
      post "/api/v1/agency/documents", params: input, headers: headers, as: :json
      assert_response :created
      id = response.parsed_body.fetch("id")
      post "/api/v1/agency/documents", params: input, headers: headers, as: :json
      assert_response :success
      assert response.parsed_body["replay"]
      assert_equal 1, Event.where(action: "agency.document_added", resource_id: id).count
      get "/api/v1/agency/sources/#{id}", headers: headers
      assert_response :success
      assert_equal input[:pages], response.parsed_body.dig("body", "pages")
      post "/api/v1/agency/documents", params: input, headers: headers.merge("Idempotency-Key" => SecureRandom.uuid), as: :json
      assert_response :conflict
      raise ActiveRecord::Rollback
    end
  end

  test "a private iCalendar reminder needs a current owner, an export grant and a current record" do
    headers = login("analyst", "Police")
    author = member("analyst", "Police")
    member("administrator", "Police").within do
      Membership.connection.execute("SELECT set_config('atlas.manage', 'yes', true)")
      author.update!(can_export: false)
      author.within do
        book = AgencyRegister.new(author)
        item = book.create(title: "Private title", category: "Lost property", priority: "Routine", note: "Private note")
        due = 2.hours.from_now.utc
        task = book.change(item.id, operation: "Add follow-up", subject: "Private task", note: "Private note", owner: author.id, due: due.iso8601)
        get "/api/v1/agency/briefing?hours=24", headers: headers
        assert_response :success
        assert_equal 24, response.parsed_body["buckets"].length
        path = "/api/v1/agency/#{task.id}/reminder"
        get path, headers: headers
        assert_response :forbidden
        member("administrator", "Police").within { author.update!(can_export: true) }
        get path, headers: headers
        assert_response :success
        assert_equal "text/calendar", response.media_type
        assert_includes response.body, "DTSTART:#{due.strftime("%Y%m%dT%H%M%SZ")}\r\n"
        assert_not_includes response.body, "Private"
        assert_equal 1, Event.where(action: "export.calendar", resource_id: task.id).count
        assert_raises(Pundit::NotAuthorizedError) { AgencyFollowUp.new(member("publisher", "Police")).calendar(task) }
        book.change(task.id, operation: "Cancel follow-up", note: "Closed")
        get path, headers: headers
        assert_response :not_found
      end
      raise ActiveRecord::Rollback
    end
  end

  test "interface selection verifies membership and keeps reader permissions and tenant boundaries" do
    login("reader", "Unknown")
    assert_response :unauthorized
    headers = login("reader", "Police")
    assert_response :success
    assert_equal member("reader", "Police").workspace_id, headers["X-Workspace"]
    get "/api/v1/agency", headers: headers
    assert_response :success
    post "/api/v1/agency", params: { title: "Blocked" }, headers: headers, as: :json
    assert_response :forbidden
    get "/api/v1/agency", headers: headers.merge("X-Workspace" => member("reader", "CID").workspace_id)
    assert_response :conflict
    get "/api/v1/objects", headers: headers
    assert_response :forbidden
    get "/api/v1/schema-revisions", headers: headers
    assert_response :forbidden
    headers = login("analyst", "Logistics")
    get "/api/v1/agency", headers: headers
    assert_response :forbidden
  end

  test "background requests cannot overwrite a newer workspace cookie" do
    headers = login("analyst", "Logistics")
    assert_response :success
    assert response.headers["Set-Cookie"].present?
    %w[me objects briefing].each do |path|
      get "/api/v1/#{path}", headers: headers
      assert_response :success
      assert_nil response.headers["Set-Cookie"]
    end
    target = member("analyst", "Police").workspace_id
    post "/api/v1/workspace-switches", params: { workspace: target }, headers: headers, as: :json
    assert_response :success
    assert response.headers["Set-Cookie"].present?
    get "/api/v1/agency", headers: headers.merge("X-Workspace" => target)
    assert_response :success
    assert_nil response.headers["Set-Cookie"]
    get "/api/v1/me"
    assert_equal target, response.parsed_body["workspace"]
  end

  test "revoked agency access blocks a running session and that interface on fresh login" do
    headers = login("reader", "CID")
    assert_response :success
    reader = member("reader", "CID")
    member("administrator", "CID").within do
      Membership.connection.execute("SELECT set_config('atlas.manage', 'yes', true)")
      reader.update!(denied: true)
      get "/api/v1/agency", headers: headers
      assert_response :unauthorized
      login("reader", "CID")
      assert_response :unauthorized
      login("reader", "Defence")
      assert_response :success
      assert_not_includes response.parsed_body["workspaces"].pluck("portal"), "CID"
      raise ActiveRecord::Rollback
    end
  end

  test "agency commands require fresh revisions and replay without duplicating reports" do
    headers = login("analyst", "Police")
    assert_response :success
    member("analyst", "Police").within do |workspace|
      input = { title: "Report", category: "Lost property", priority: "Routine", note: "Training" }
      headers.merge!("If-Match" => %("#{workspace.watermark}"), "Idempotency-Key" => SecureRandom.uuid)
      post "/api/v1/agency", params: input, headers: headers, as: :json
      assert_response :created
      id = response.parsed_body.fetch("id")
      post "/api/v1/agency", params: input, headers: headers, as: :json
      assert_response :success
      assert_equal({ "id" => id, "replay" => true }, response.parsed_body)
      post "/api/v1/agency", params: input, headers: headers.merge("Idempotency-Key" => SecureRandom.uuid), as: :json
      assert_response :conflict
      assert_equal 1, Event.where(action: "agency.registered", resource_id: id).count
      raise ActiveRecord::Rollback
    end
  end
end
