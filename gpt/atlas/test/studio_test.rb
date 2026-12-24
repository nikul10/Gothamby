require_relative "test_helper"

class StudioTest < ActiveSupport::TestCase
  def scenario
    analyst = member
    analyst.within do |ws|
      yield analyst, Entity.find_by!(code: "W01"), ws
      raise ActiveRecord::Rollback
    end
  end

  test "08 09 10 replay every threshold crossing after a stopped worker exactly once" do
    scenario do |analyst, row, ws|
      watch = WatchDelivery.new(analyst)
      watch.save(title: "Crossings", minimum: 100, status: "enabled")
      [ 120, 150, 10 ].each_with_index do |value, index|
        row.update!(cartons: value, revision: index + 2)
        ws.increment!(:watermark)
        WatchDelivery.capture!(ws, analyst.user_id, [ row.id ])
      end
      2.times { watch.reconcile }
      alerts = Artifact.where(kind: "alert").order(:created_at).pluck(:body)
      assert_equal %w[entered updated exited], alerts.pluck("trigger")
      assert_equal [ 2, 3, 4 ], alerts.pluck("source_revision")
      assert_equal [ 1, 2, 3 ], alerts.pluck("source_watermark")
    end
  end

  test "T13 delegated review checks access twice and sends one private reference without the filter" do
    scenario do |analyst, row, ws|
      publisher = member("publisher")
      alert = Artifact.append!(analyst, "alert", "Private watch", {
        epoch: analyst.epoch, source: row.id, source_revision: row.revision, priority: "high", status: "unread"
      }, personal: true)
      service = WatchDelivery.new(analyst)
      assert_raises(Pundit::NotAuthorizedError) { service.assign(alert, member("reader").id) }
      assert_raises(ActiveRecord::RecordNotFound) { service.assign(alert, member("publisher", "Sandbox").id) }
      item = service.assign(alert, publisher.id)
      2.times { AssignAlertJob.perform_now(analyst.id, item.id) }
      publisher.within do
        inbox = Artifact.where(kind: "alert")
        assert_equal 1, inbox.count
        assert_equal "high", inbox.first.body["priority"]
        assert_equal row.id, inbox.first.body["source"]
        refute_includes inbox.first.to_json, "Private watch"
      end
      analyst.within do
        stale = Artifact.append!(analyst, "alert", "Old", item.body.merge("recipient_epoch" => 0), personal: true)
        AssignAlertJob.perform_now(analyst.id, stale.id)
      end
      publisher.within { assert_equal 1, Artifact.where(kind: "alert").count }
    end
  end

  test "08 09 duplicate and late watch deliveries are idempotent" do
    scenario do |analyst, row, ws|
      watch = WatchDelivery.new(analyst)
      watch.save(title: "New arrivals", minimum: 100, status: "enabled")
      row.update!(cartons: 120, revision: 2)
      ws.increment!(:watermark)
      3.times { watch.reconcile }
      assert_equal 1, Artifact.where(kind: "alert").count
      assert_equal "entered", Artifact.find_by!(kind: "alert").body["trigger"]
    end
  end

  test "T16 revised assumptions invalidate validation and only compatible options are compared" do
    scenario do |analyst, row|
      service = CaseReview.new(analyst)
      item = service.start("Delayed shipment", row, "high")
      input = { "name" => "Storage", "cost" => "100", "assumptions" => "Local", "days" => "14", "currency" => "INR" }
      item = service.change(item, "option", input)
      previous = item.body["options"].last["id"]
      item = service.change(item, "validate", "option" => previous, "method" => "Quote")
      item = service.change(item, "option", input.merge("previous" => previous, "cost" => "115"))
      id = item.body["options"].last["id"]
      item = service.change(item, "option", input.merge("currency" => "USD"))
      publisher = CaseReview.new(member("publisher"))
      [ id, previous ].each do |choice|
        assert_raises(WarehouseImport::Invalid) { publisher.change(item, "select", "option" => choice, "rationale" => "Available") }
      end
      item = service.change(item, "validate", "option" => id, "method" => "New quote")
      item = publisher.change(item, "select", "option" => id, "rationale" => "Available")
      assert_equal [ id ], item.body["decisions"].last["alternatives"]
      assert_equal [ "100", "115" ], item.body["assessments"].pluck("value")
      assert_equal 2, item.body["options"].second["version"]
    end
  end

  test "11 13 14 15 validation, selection, archive, review, stale input and history" do
    scenario do |analyst, row|
      service = CaseReview.new(analyst)
      item = service.start("Closure", row)
      2.times do |n|
        item = service.change(item, "option", "name" => "Plan #{n}", "cost" => "20.10", "assumptions" => "One week")
        item = service.change(item, "validate", "option" => item.body["options"].last["id"], "method" => "Quote")
      end
      assert_equal 2, item.body["options"].count { |o| o["reviewer"] }
      choice = { "option" => item.body["options"].first["id"], "rationale" => "Available now" }
      assert_raises(Pundit::NotAuthorizedError) { service.change(item, "select", choice) }
      publisher = CaseReview.new(member("publisher"))
      item = publisher.change(item, "select", choice)
      previous = item
      item = service.change(item, "resolve", {})
      item = service.change(item, "archive", {})
      assert item.body["review_due"]
      assert item.body["archived"]
      item = service.change(item, "review", "outcome" => "No delay")
      item = service.change(item, "reopen", {})
      row.update!(revision: 2)
      assert_raises(WarehouseImport::Invalid) { publisher.change(item, "select", choice) }
      assert_equal "Available now", previous.reload.body["decisions"].first["rationale"]
    end
  end

  test "T14 17 independent edits compose and stale writes preserve both committed blocks" do
    scenario do |analyst, row|
      service = Publication.new(analyst)
      doc = service.capture("Closure", "Summary", row, "dossier")
      %w[heading list].each do |kind|
        doc = service.revise(doc, "add_block", "block_kind" => kind, "text" => "First draft")
      end
      a, b = doc.body["blocks"].map { |v| { "block_id" => v["id"], "expected" => v["version"] } }
      current = service.revise(doc, "edit_block", a.merge("text" => "Updated heading"))
      current = service.revise(current, "edit_block", b.merge("text" => "Updated list"))
      assert_equal [ "Updated heading", "Updated list" ], current.body["blocks"].pluck("text")
      assert_raises(ActiveRecord::StaleObjectError) { service.revise(current, "edit_block", a.merge("text" => "Conflicting")) }
      restored = service.revise(current, "restore", "version" => doc.id)
      assert_raises(ActiveRecord::StaleObjectError) { service.revise(restored, "edit_block", b.merge("text" => "Old tab")) }
      pending = service.revise(restored, "submit", {})
      assert_raises(WarehouseImport::Invalid) { service.revise(pending, "edit_block", a) }
      assert_equal "Updated heading", current.reload.body["blocks"].first["text"]
    end
  end

  test "T15 preview warns on changed snapshots and blocks a restricted scene before publishing" do
    scenario do |analyst, row|
      service = Publication.new(analyst)
      deck = service.capture("Premises", "Access", row, "deck")
      site = Entity.find_by!(code: "W02")
      data = { "text" => "South gate", "warehouse" => site.id, "layout" => "split" }
      assert_raises(WarehouseImport::Invalid) { service.revise(deck, "slide", data.merge("layout" => "unknown")) }
      next_version = service.revise(deck, "slide", data)
      pending = service.revise(next_version, "submit", {})
      site.update!(revision: site.revision + 1)
      assert_equal({ ready: true, sources: 2, changed: 1 }, Publication.audience(pending))
      site.update!(finance: true)
      assert_equal({ ready: false }, Publication.audience(pending))
      reviewer = member("publisher")
      reviewer.within do
        assert_raises(Pundit::NotAuthorizedError) { Publication.new(reviewer).revise(pending, "publish", {}) }
      end
    end
  end

  test "17 19 20 private branch conflict, anchored comments and frozen scenes" do
    scenario do |analyst, row|
      service = Publication.new(analyst)
      deck = service.capture("Overview", "Baseline", row, "deck")
      private_copy = service.revise(deck, "branch", "text" => "My edit")
      note = service.revise(deck, "comment", "text" => "Clarify", "region" => "Caption")
      revision = service.revise(deck, "slide", "text" => "Reference", "warehouse" => row.id)
      assert_raises(ActiveRecord::StaleObjectError) { service.revise(revision, "merge", "branch" => private_copy.id) }
      linked = service.revise(revision, "reattach", "comment" => note.id, "region" => "Scene 1")
      assert_equal revision.id, linked.body["parent"]
      assert_equal deck.id, linked.body["previous_anchor"]
      assert_equal "Baseline", private_copy.body["base_text"]
      assert_equal deck.id, note.reload.body["parent"]
      row.update!(cartons: 15)
      assert_equal 10, revision.reload.body.dig("scenes", 0, "record", "cartons")
      assert_equal "My edit", private_copy.reload.body["text"]
      restored = service.revise(revision, "restore", "version" => deck.id)
      assert_equal "draft", restored.body["state"]
      assert_empty restored.body["scenes"]
      assert_equal "schematic-v1", revision.reload.body.dig("scenes", 0, "style")
    end
  end
end
