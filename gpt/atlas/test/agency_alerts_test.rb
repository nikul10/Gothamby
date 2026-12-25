require_relative "test_helper"

class AgencyAlertsTest < ActiveSupport::TestCase
  def exercise(portal)
    author = member("analyst", portal)
    author.within do
      yield author, AgencyRegister.new(author), AgencyAlerts.new(author)
      raise ActiveRecord::Rollback
    end
  end

  test "escalation survives reassignment and blocks closure until a publisher clears it" do
    exercise("Police") do |author, book, alerts|
      r = book.create(title: "Escalation drill", category: "Traffic report", priority: "Routine", note: "Training")
      recipient = member("publisher", "Police")
      input = { rules: %w[intake], note: "Needs supervisor review", operation: "Escalate" }
      assert_raises(WarehouseImport::Invalid) { alerts.update(r.id, input.merge(note: "  ")) }
      alerts.update(r.id, input)
      assert_equal r.id, alerts.inbox(group: "escalated", q: r.title)[:items].first[:id]
      alerts.update(r.id, input.merge(operation: "Claim"))
      assert_raises(WarehouseImport::Invalid) { alerts.update(r.id, input.merge(operation: "Review")) }
      assert_raises(Pundit::NotAuthorizedError) { alerts.update(r.id, input.merge(operation: "Clear")) }
      [ author, member("reader", "Police"), member("analyst", "CID") ].each do |bad|
        assert_raises(WarehouseImport::Invalid) { alerts.update(r.id, input.merge(operation: "Assign", recipient: bad.id)) }
      end
      alerts.update(r.id, input.merge(operation: "Assign", recipient: recipient.id, note: "Next shift"))
      assert_equal recipient.id, alerts.history(r.stream_id).first[:owner]
      assert_raises(Pundit::NotAuthorizedError) { alerts.update(r.id, input.merge(operation: "Release")) }
      recipient.within do
        next_shift = AgencyAlerts.new(recipient)
        mine = next_shift.inbox(group: "mine", q: r.title)[:items].first
        assert_equal input[:note], mine[:escalation]
        next_shift.update(r.id, input.merge(operation: "Clear", note: "Checked"))
        next_shift.update(r.id, input.merge(operation: "Review", note: "Finished"))
        assert_empty next_shift.inbox(group: "escalated", q: r.title)[:items]
        assert_equal "Reviewed", next_shift.inbox(group: "reviewed", q: r.title)[:items].first[:state]
      end
    end
  end

  test "groups, filters and pagination use the full matching set" do
    exercise("Police") do |author, book, alerts|
      first_item = book.create(title: "Paged exercise oldest", category: "Traffic report", priority: "Urgent", note: "Training")
      workspace = author.workspace
      Artifact.insert_all!(549.times.map do |i|
        { **workspace.scope_ids, kind: "incident", title: "Paged exercise #{i}", author_id: author.user_id,
          body: first_item.body.merge("priority" => "Routine"), watermark: workspace.watermark, created_at: first_item.created_at + 1.second }
      end)
      refute_includes book.overview[:items].pluck(:id), first_item.id
      first = alerts.inbox(q: "Paged exercise")
      assert_equal 550, first[:counts]["open"]
      assert_equal first_item.id, first[:items].first[:id]
      last = alerts.inbox(q: "Paged exercise", page: "99")
      assert_equal 46, last[:page]
      assert_equal 10, last[:items].size
      assert_empty first[:items].pluck(:id) & last[:items].pluck(:id)
      assert_equal 1, alerts.inbox(q: "Paged exercise", rule: "urgent")[:counts]["all"]
      assert_raises(WarehouseImport::Invalid) { alerts.inbox(group: "unknown") }
      assert_raises(WarehouseImport::Invalid) { alerts.inbox(page: "-1") }
    end
  end

  test "one alert per source, claim ownership, review, reopen and expiry" do
    exercise("Police") do |author, book, alerts|
      r = book.create(title: "Queue 50%", category: "Lost property", priority: "Urgent", note: "Original")
      data = alerts.inbox(q: "queue 50%")
      assert_equal 1, data[:counts]["open"]
      rules = data[:items].first[:rules]
      assert_equal %w[urgent intake], rules
      input = { rules: rules, note: "", operation: "Claim" }
      alerts.update(r.id, input)
      assert_equal 1, alerts.inbox(q: r.title)[:counts]["mine"]
      assert_raises(WarehouseImport::Invalid) { alerts.update(r.id, input) }
      review = input.merge(operation: "Review", note: "Confirmed")
      other = member("publisher", "Police")
      other.within { assert_raises(Pundit::NotAuthorizedError) { AgencyAlerts.new(other).update(r.id, review) } }
      author.within do
        assert_raises(WarehouseImport::Invalid) { alerts.update(r.id, review.merge(note: "")) }
        alerts.update(r.id, review)
        assert_empty alerts.inbox(q: r.title)[:items]
        assert_equal "Confirmed", alerts.inbox(q: r.title, group: "reviewed")[:items].first[:note]
        alerts.update(r.id, review.merge(operation: "Reopen"))
        alerts.update(r.id, input)
        alerts.update(r.id, review)
        changed = book.change(r.id, operation: "Assign", desk: "Community desk", note: "Ready")
        assert_equal "Unclaimed", alerts.inbox(q: r.title)[:items].first[:state]
        assert_raises(ActiveRecord::RecordNotFound) { alerts.update(r.id, input) }
        assert_raises(WarehouseImport::Invalid) { alerts.update(changed.id, input) }
        book.change(changed.id, operation: "Resolve", note: "Closed")
        assert_empty alerts.inbox(q: r.title, group: "all")[:items]
        assert_equal 5, alerts.history(r.stream_id).size
      end
    end
  end

  test "a deadline crossing invalidates a review without changing the underlying record" do
    exercise("Defence") do |author, book, alerts|
      start = book.create(title: "Alert pump", family: "Water", note: "Original")
      work = book.change(start.id, operation: "Schedule service", hours: 6, note: "Check")
      r = book.change(work.id, operation: "Add follow-up", owner: author.id, subject: "Review pump", due: 1.hour.from_now.utc.iso8601, note: "Check")
      input = { rules: %w[soon service], note: "Done", operation: "Claim" }
      alerts.update(r.id, input)
      alerts.update(r.id, input.merge(operation: "Review"))
      assert_empty alerts.inbox(q: r.title)[:items]
      travel 2.hours do
        fresh = AgencyAlerts.new(author)
        alert = fresh.inbox(q: r.title, rule: "overdue")[:items].first
        assert_equal %w[overdue service], alert[:rules]
        assert_equal "Unclaimed", alert[:state]
        assert_raises(WarehouseImport::Invalid) { fresh.update(r.id, input) }
        fresh.update(r.id, input.merge(rules: alert[:rules]))
        fresh.update(r.id, input.merge(rules: alert[:rules], operation: "Release"))
        assert_equal 1, fresh.inbox(q: r.title)[:counts]["unclaimed"]
      end
    end
  end

  test "pending custody offers are scoped to CID and alerts cannot authorize custody changes" do
    exercise("CID") do |author, book, alerts|
      r = book.create(title: "Queue file", note: "Original")
      r = book.change(r.id, operation: "Register exhibit", description: "Training", seal: "AB-451", note: "Added")
      target = member("publisher", "CID")
      r = book.change(r.id, operation: "Offer transfer", seal: "AB-451", recipient: target.id, note: "Offer")
      assert_equal 1, alerts.inbox(q: r.title, rule: "transfer")[:counts]["all"]
      input = { rules: %w[transfer], operation: "Claim", note: "" }
      alerts.update(r.id, input)
      assert_equal target.id, r.reload.body["exhibits"].first["pending"]
      member("reader", "CID").within do
        assert_raises(Pundit::NotAuthorizedError) { AgencyAlerts.new(member("reader", "CID")).update(r.id, input) }
      end
      other = member("analyst", "Police")
      other.within do
        assert_raises(ActiveRecord::RecordNotFound) { AgencyAlerts.new(other).history(r.stream_id) }
        assert_raises(ActiveRecord::RecordNotFound) { AgencyAlerts.new(other).update(r.id, input) }
      end
    end
  end
end
