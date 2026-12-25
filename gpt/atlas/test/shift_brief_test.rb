require_relative "test_helper"

class ShiftBriefTest < ActiveSupport::TestCase
  def with_record
    m = member("analyst", "CID")
    m.within do
      book = AgencyRegister.new(m)
      item = book.create(title: "Confidential exercise", note: "Intake")
      yield m, book, item
      raise ActiveRecord::Rollback
    end
  end

  def task(person)
    { operation: "Add follow-up", subject: "Check receipt", note: "Training", due: 2.hours.from_now.utc.iso8601, owner: person.id }
  end

  test "a named owner accepts and completes, other members cannot bypass acceptance" do
    with_record do |m, book, item|
      recipient = member("publisher", "CID")
      spec = task(recipient)
      assigned = book.change(item.id, spec)
      assert_equal "Assigned", assigned.body.dig("follow_up", "state")
      assert_raises(WarehouseImport::Invalid) { book.change(assigned.id, spec) }
      accept = { operation: "Accept follow-up", note: "Received" }
      finish = { operation: "Complete follow-up", note: "Done" }
      assert_raises(Pundit::NotAuthorizedError) { book.change(assigned.id, accept) }
      receipt = book.change(assigned.id, operation: "Register exhibit", note: "Intact", description: "Envelope", seal: "XX-03")
      assert_equal assigned.body["follow_up"], receipt.body["follow_up"]
      recipient.within do
        other = AgencyRegister.new(recipient)
        assert_raises(WarehouseImport::Invalid) { other.change(receipt.id, finish) }
        assert_raises(WarehouseImport::Invalid) { other.change(receipt.id, operation: "Close file", note: "Too early") }
        accepted = other.change(receipt.id, accept)
        assert_equal "Accepted", accepted.body.dig("follow_up", "state")
        done = other.change(accepted.id, finish)
        assert_equal "Completed", done.body.dig("follow_up", "state")
        assert_equal m.id, done.body["exhibits"].first["holder"]
        closed = other.change(done.id, operation: "Close file", note: "Done")
        assert_equal "Closed", closed.body["state"]
        assert_raises(WarehouseImport::Invalid) { other.change(closed.id, spec) }
      end
    end
  end

  test "only active authors in the workspace can be assigned, with valid deadline and plain subject" do
    with_record do |m, book, item|
      [ { owner: member("analyst", "Police").id }, { owner: member("reader", "CID").id }, { due: "now" },
        { due: 91.days.from_now.utc.iso8601 }, { due: 1.hour.ago.utc.iso8601 }, { due: "2027-02-31T00:00:00Z" },
        { subject: " " }, { subject: "one\nline" } ].each do |change|
        assert_raises(WarehouseImport::Invalid) { book.change(item.id, task(m).merge(change)) }
      end
      assigned = book.change(item.id, task(m))
      accepted = book.change(assigned.id, operation: "Accept follow-up", note: "Ack")
      changed = book.change(accepted.id, task(member("publisher", "CID")).merge(operation: "Reassign follow-up"))
      assert_equal "Assigned", changed.body.dig("follow_up", "state")
      assert_equal assigned.body.dig("follow_up", "id"), changed.body.dig("follow_up", "id")
      cancelled = book.change(changed.id, operation: "Cancel follow-up", note: "Duplicated")
      assert_equal "Cancelled", cancelled.body.dig("follow_up", "state")
      assert_raises(ActiveRecord::RecordNotFound) { book.calendar_record(assigned.id) }
      assert_raises(Pundit::NotAuthorizedError) { AgencyFollowUp.new(m).calendar(cancelled) }
    end
  end

  test "hourly and daily counts include revisions, bounded detail and no other tenant" do
    with_record do |m, book, item|
      service = ShiftBrief.new(m)
      baseline = service.call(hours: "8")
      assert_equal 8, baseline[:buckets].length
      book.change(item.id, task(m))
      aggregate = service.call(hours: "8")
      assert_equal baseline[:buckets].sum { |b| b[:revised] } + 1, aggregate[:buckets].sum { |b| b[:revised] }
      assert_equal "Check receipt", aggregate[:activity].first[:task]
      assert_equal 7, service.call(hours: "168")[:buckets].size
      assert_raises(WarehouseImport::Invalid) { service.call(hours: "999") }
      other = member("analyst", "Police")
      other.within do
        refute_includes ShiftBrief.new(other).call({})[:activity].pluck(:stream_id), item.stream_id
      end
    end
  end
end
