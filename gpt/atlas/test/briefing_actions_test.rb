require_relative "test_helper"

class BriefingActionsTest < ActiveSupport::TestCase
  def exercise
    @publisher = member("publisher", "Police")
    @analyst = member("analyst", "Police")
    @publisher.within do
      @studio = AgencyBriefings.new(@publisher)
      @deck = { title: "Shift desk", slides: [ { heading: "Check allocation", layout: "statement", content: "Training", notes: "Private" } ] }
      @draft = @studio.draft(@deck)
      @source = @studio.publish(@draft.id, reviewed: true)
      @actions = BriefingActions.new(@publisher)
      @input = { title: "Review capacity", briefing: @source.id, position: 1, note: "Audit 40%_done", owner: @analyst.id, hours: 4 }
      yield
      raise ActiveRecord::Rollback
    end
  end

  test "only the owner may block or resume work and deadlines do not pause" do
    exercise do
      item = @actions.create(@input)
      @analyst.within do
        mine = BriefingActions.new(@analyst)
        assert_raises(Pundit::NotAuthorizedError) { mine.change(item.id, operation: "Block", note: "Early") }
        accepted = mine.change(item.id, operation: "Accept", note: "Ready")
        blocked = mine.change(accepted.id, operation: "Block", note: "Awaiting form 40%_X")
        assert_raises(Pundit::NotAuthorizedError) { mine.change(blocked.id, operation: "Submit", note: "Skip") }
        assert_raises(Pundit::NotAuthorizedError) { @actions.change(blocked.id, operation: "Resume", note: "Not owner") }
        assert_raises(WarehouseImport::Invalid) { mine.change(blocked.id, operation: "Resume", note: "  ") }
        travel 5.hours do
          later = BriefingActions.new(@analyst)
          list = later.list(q: "form 40%_X", group: "blocked", owner: @analyst.id, order: "oldest")
          assert_equal 1, list[:counts]["overdue"]
          assert_equal [ blocked.id ], list[:items].pluck(:id)
          assert_empty later.list(owner: @publisher.id, q: "form 40%_X")[:items]
          resumed = later.change(blocked.id, operation: "Resume", note: "Form received")
          assert_equal item.body["due"], resumed.body["due"]
          assert_equal "Accepted", resumed.body["state"]
          assert_empty later.list(q: "form 40%_X")[:items]
        end
      end
    end
  end

  test "resuming returned work preserves correction state and queue filters" do
    exercise do
      invalid = WarehouseImport::Invalid
      assert_raises(invalid) { @actions.list(order: "anything") }
      assert_raises(invalid) { @actions.list(owner: []) }
      item = @actions.create(@input)
      @analyst.within do
        mine = BriefingActions.new(@analyst)
        active = mine.change(item.id, operation: "Accept", note: "Ready")
        sent = mine.change(active.id, operation: "Submit", note: "Done")
        @publisher.within do
          back = @actions.change(sent.id, operation: "Return", note: "Correction")
          @analyst.within do
            blocked = mine.change(back.id, operation: "Block", note: "Waiting")
            resumed = mine.change(blocked.id, operation: "Resume", note: "Resolved")
            assert_equal "Returned", resumed.body["state"]
            assert_includes mine.list(q: "40%_done", group: "returned")[:items].pluck(:id), resumed.id
          end
        end
      end
    end
  end

  test "independent review, corrections and late verification preserve predecessors" do
    exercise do
      action = @actions.create(@input)
      assert_equal [], @actions.detail(action.id)[:operations] & %w[Accept Submit]
      assert_raises(Pundit::NotAuthorizedError) { @actions.change(action.id, operation: "Accept", note: "Take") }
      @analyst.within do
        mine = BriefingActions.new(@analyst)
        assert_includes mine.list(group: "mine")[:items].pluck(:id), action.id
        active = mine.change(action.id, operation: "Accept", note: "Accepted")
        assert_raises(ActiveRecord::RecordNotFound) { mine.change(action.id, operation: "Accept", note: "Duplicate") }
        sent = mine.change(active.id, operation: "Submit", note: "Report 1")
        assert_raises(Pundit::NotAuthorizedError) { mine.change(sent.id, operation: "Verify", reviewed: true, note: "Self") }
        @publisher.within do
          returned = @actions.change(sent.id, operation: "Return", note: "Clarify")
          @analyst.within do
            mine.change(returned.id, operation: "Submit", note: "Report 2")
          end
        end
      end
      travel 5.hours do
        desk = BriefingActions.new(@publisher)
        list = desk.list(q: "AUDIT 40%_done", group: "overdue")
        assert_equal 1, list[:counts]["review"]
        assert_equal 0, list[:counts]["soon"]
        id = list[:items].first[:id]
        assert_raises(WarehouseImport::Invalid) { desk.change(id, operation: "Verify", note: "OK") }
        closed = desk.change(id, operation: "Verify", note: "Checked", reviewed: true)
        data = desk.detail(action.id)
        assert_equal closed.id, data[:action][:id]
        assert data[:action][:late]
        assert_equal %w[Verify Submit Return Submit Accept Assign], data[:history].pluck(:operation)
        assert_empty data[:operations]
        assert_equal 1, desk.list(q: "40%_done", group: "closed")[:items].length
        assert_equal "Assigned", action.reload.body["state"]
      end
    end
  end

  test "assignment stays pinned and stale publications cannot receive new work" do
    exercise do
      assert_raises(ActiveRecord::RecordNotFound) { @actions.create(@input.merge(briefing: @draft.id)) }
      action = @actions.create(@input)
      draft = @studio.draft(@deck.merge(previous_id: @source.id))
      current = @studio.publish(draft.id, reviewed: true)
      info = @actions.detail(action.id)
      assert_equal @source.id, info[:action][:briefing]
      assert_equal current.revision, info[:latest]
      assert_raises(ActiveRecord::RecordNotFound) { @actions.create(@input) }
      new_item = @actions.change(action.id, operation: "Reassign", owner: @analyst.id, hours: 72, note: "New deadline")
      cancelled = @actions.change(new_item.id, operation: "Cancel", note: "No longer needed")
      assert_raises(Pundit::NotAuthorizedError) { @actions.change(cancelled.id, operation: "Reassign") }
      assert_equal 1, @actions.list(group: "closed", q: "40%_done")[:counts]["closed"]
    end
  end

  test "reject invalid owners, sources, inputs and access from other workspaces" do
    exercise do
      assert_raises(Pundit::NotAuthorizedError) { BriefingActions.new(member("reader", "Police")) }
      assert_raises(Pundit::NotAuthorizedError) { BriefingActions.new(member) }
      [ { position: 2 }, { owner: @publisher.id }, { owner: member("analyst", "CID").id },
        { hours: 4.0 }, { hours: 0 }, { note: " " }, { title: "a" * 121 } ].each do |invalid|
        assert_raises(WarehouseImport::Invalid) { @actions.create(@input.merge(invalid)) }
      end
      @analyst.within do
        mine = BriefingActions.new(@analyst)
        action = mine.create(@input)
        assert_raises(Pundit::NotAuthorizedError) { mine.change(action.id, operation: "Cancel", note: "Denied") }
        other = member("publisher", "CID")
        other.within do
          cid = BriefingActions.new(other)
          assert_raises(ActiveRecord::RecordNotFound) { cid.detail(action.id) }
          assert_raises(ActiveRecord::RecordNotFound) { cid.create(@input) }
        end
      end
    end
  end

  test "counts include all pages but only latest revisions" do
    exercise do
      14.times { |i| @actions.create(@input.merge(title: "Agenda #{i}")) }
      page = @actions.list(q: "40%_done", page: "8")
      assert_equal 14, page[:counts]["soon"]
      assert_equal 2, page[:items].length
      assert_equal 2, page[:page]
      assert_empty @actions.list(q: "40%done")[:items]
      assert_empty @actions.list(q: "Private")[:items]
    end
  end
end
