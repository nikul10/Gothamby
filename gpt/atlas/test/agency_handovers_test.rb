require_relative "test_helper"

class AgencyHandoversTest < ActiveSupport::TestCase
  def exercise
    @sender = member("analyst", "Police")
    @recipient = member("publisher", "Police")
    @sender.within do
      @book = AgencyRegister.new(@sender)
      @source = @book.create(title: "Evening desk exercise", category: "Lost property", priority: "Urgent", note: "Initial")
      @service = AgencyHandovers.new(@sender)
      yield
      raise ActiveRecord::Rollback
    end
  end

  def input
    entry = AgencyAlerts.new(@sender).snapshots([ @source.stream_id ]).fetch(@source.stream_id)
    { title: "Evening desk", note: "Check the intake", recipient: @recipient.id, items: [ entry ], reviewed: true }
  end

  def acknowledge
    { operation: "Acknowledge", reviewed: true, response: "Checked" }
  end

  test "deadline filters and searches use only the latest version and keep late receipts" do
    exercise do
      assert_raises(WarehouseImport::Invalid) { @service.submit(input.merge(hours: -1)) }
      assert_raises(WarehouseImport::Invalid) { @service.submit(input.merge(hours: "8")) }
      sent = @service.submit(input.merge(hours: 4, title: "Special 40% check"))
      assert_equal sent.id, @service.list(q: "40%")[:items].first[:id]
      assert_equal sent.id, @service.list(q: "EVENING DESK EXERCISE")[:items].first[:id]
      assert_empty @service.list(group: "soon", q: "40%")[:items]
      travel 3.hours + 10.minutes do
        assert_equal sent.id, @service.list(group: "soon", q: "40%")[:items].first[:id]
      end
      travel 5.hours do
        assert_equal sent.id, @service.list(group: "overdue", q: "40%")[:items].first[:id]
        @recipient.within do
          receiver = AgencyHandovers.new(@recipient)
          ack = receiver.respond(sent.id, acknowledge)
          assert_empty receiver.list(group: "overdue", q: "40%")[:items]
          assert_equal "Responded late", receiver.detail(ack.id)[:handover][:timing]
          assert_equal ack.id, receiver.list(q: "checked")[:items].first[:id]
        end
      end
    end
  end

  test "only the recipient may acknowledge a frozen set of reviewed references" do
    exercise do
      data = input
      data[:items].first[:title] = "Untrusted title"
      sent = @service.submit(data)
      assert_equal @source.title, sent.body["items"].first["title"]
      assert_raises(Pundit::NotAuthorizedError) { @service.respond(sent.id, acknowledge) }
      @recipient.within do
        receiver = AgencyHandovers.new(@recipient)
        assert_equal sent.id, receiver.list(group: "incoming")[:items].first[:id]
        assert_raises(WarehouseImport::Invalid) { receiver.respond(sent.id, acknowledge.merge(reviewed: false)) }
        ack = receiver.respond(sent.id, acknowledge)
        assert_equal "Acknowledged", ack.body["state"]
        assert_equal "Pending", sent.reload.body["state"]
        assert_equal ack.id, receiver.detail(sent.id)[:head]
        assert_raises(ActiveRecord::RecordNotFound) { receiver.respond(sent.id, acknowledge) }
      end
    end
  end

  test "changed source must be returned and corrected before acknowledgment" do
    exercise do
      sent = @service.submit(input)
      @source = @book.change(@source.id, operation: "Assign", desk: "Community desk", note: "Moved")
      assert_equal "New record revision", @service.detail(sent.id)[:items].first[:change]
      returned = @recipient.within do
        receiver = AgencyHandovers.new(@recipient)
        assert_raises(WarehouseImport::Invalid) { receiver.respond(sent.id, acknowledge) }
        receiver.respond(sent.id, operation: "Return", response: "Update desk")
      end
      @sender.within do
        assert_equal returned.id, @service.list(group: "returned")[:items].first[:id]
        corrected = @service.submit(input.merge(previous_id: returned.id))
        assert_equal sent.stream_id, corrected.stream_id
        detail = @service.detail(corrected.id)
        assert_nil detail[:items].first[:change]
        assert_equal 3, detail[:history].size
        @book.change(@source.id, operation: "Resolve", note: "Done")
        assert_equal "No longer flagged", @service.detail(corrected.id)[:items].first[:change]
      end
    end
  end

  test "rejects unauthorized or stale alert selections and changed deadlines" do
    exercise do
      data = input
      [ data.merge(items: []), data.merge(items: data[:items] * 2), data.merge(reviewed: false),
        data.merge(recipient: @sender.id), data.merge(recipient: member("analyst", "CID").id),
        data.merge(recipient: member("reader", "Police").id), data.merge(previous_id: []) ].each do |bad|
        assert_raises(WarehouseImport::Invalid) { @service.submit(bad) }
      end
      sent = @service.submit(data)
      AgencyAlerts.new(@sender).update(@source.id, operation: "Claim", rules: %w[urgent intake], note: "")
      assert_raises(WarehouseImport::Invalid) { @service.submit(data) }
      assert_equal "Review changed", @service.detail(sent.id)[:items].first[:change]
      @source = @book.change(@source.id, operation: "Add follow-up", subject: "Verify", note: "New", owner: @sender.id, due: 1.hour.from_now.utc.iso8601)
      latest = @service.submit(input)
      travel 2.hours do
        assert_equal "Deadline changed", AgencyHandovers.new(@sender).detail(latest.id)[:items].first[:change]
      end
      reader = member("reader", "Police")
      reader.within { assert_raises(Pundit::NotAuthorizedError) { AgencyHandovers.new(reader).submit(data) } }
      outsider = member("analyst", "CID")
      outsider.within { assert_raises(ActiveRecord::RecordNotFound) { AgencyHandovers.new(outsider).detail(sent.id) } }
    end
  end
end
