require_relative "test_helper"

class AgencyInsightsTest < ActiveSupport::TestCase
  def exercise(portal)
    actor = member("analyst", portal)
    actor.within do
      yield AgencyRegister.new(actor), AgencyInsights.new(actor)
      raise ActiveRecord::Rollback
    end
  end

  test "first desk wait survives handovers and the 50 revision history limit" do
    exercise("Police") do |book, report|
      start = book.create(title: "Training", category: "Lost property", priority: "Urgent", note: "Start")
      lookup = -> { report.desk_times.fetch(:times).find { |a| a[:stream_id] == start.stream_id } }
      assert_nil lookup.call[:assigned]
      first = book.change(start.id, operation: "Assign", desk: "Traffic desk", note: "First")
      item = first
      51.times do |i|
        item = book.change(item.id, operation: "Hand over", desk: i.even? ? "Community desk" : "Traffic desk", note: "Review")
      end
      assert_equal 50, book.history(start.stream_id).length
      fact = lookup.call
      assert_equal start.created_at, fact[:opened]
      assert_equal first.created_at, fact[:assigned]
      assert_equal 51, fact[:moves]
      assert_equal 53, fact[:revision]
      assert_raises(Pundit::NotAuthorizedError) { report.custody(first.id, position: "0") }
    end
  end

  test "custody changes are scoped to one file and seal, including cancelled offers and acceptance" do
    exercise("CID") do |book, report|
      recipient = member("publisher", "CID")
      file = book.create(title: "File", note: "Register")
      exhibit = { operation: "Register exhibit", description: "Envelope", note: "Registered" }
      first = book.change(file.id, exhibit.merge(seal: "B"))
      item = book.change(first.id, exhibit.merge(seal: "A"))
      offer = { operation: "Offer transfer", seal: "A", recipient: recipient.id, note: "Offered" }
      13.times do
        item = book.change(item.id, offer)
        item = book.change(item.id, operation: "Cancel transfer", seal: "A", note: "Cancelled")
      end
      pending = book.change(item.id, offer)
      last = recipient.within do
        AgencyRegister.new(recipient).change(pending.id, operation: "Accept transfer", seal: "A", note: "Receipt")
      end
      head = report.custody(last.id, position: "1")
      assert head[:more]
      assert_equal 25, head[:events].size
      assert_equal "A", head[:seal]
      assert_equal recipient.id, head[:events][0][:holder]
      assert_nil head[:events][0][:pending]
      assert_equal recipient.id, head[:events][1][:pending]
      assert_equal "Cancel transfer", head[:events][2][:action]
      older = report.custody(last.id, position: "1", before: head[:events].last[:revision].to_s)
      refute older[:more]
      assert_equal (3..31).to_a.reverse, (head[:events] + older[:events]).pluck(:revision)
      assert_equal [ 2 ], report.custody(last.id, position: "0")[:events].pluck(:revision)
      assert_raises(ActiveRecord::RecordNotFound) { report.custody(item.id, position: "1") }
      assert_raises(ActiveRecord::RecordNotFound) { report.custody(last.id, position: "2") }
      assert_raises(WarehouseImport::Invalid) { report.custody(last.id, position: "-1") }
      assert_raises(WarehouseImport::Invalid) { report.custody(last.id, position: "1", before: "500") }
      assert_raises(Pundit::NotAuthorizedError) { report.desk_times }
    end
  end

  test "other workspaces cannot read either report" do
    exercise("Defence") do |_, report|
      assert_raises(Pundit::NotAuthorizedError) { report.desk_times }
      assert_raises(Pundit::NotAuthorizedError) { report.custody(SecureRandom.uuid, position: "0") }
    end
  end
end
