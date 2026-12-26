require_relative "test_helper"

class AfterActionReviewTest < ActiveSupport::TestCase
  def exercise
    @actor = member("publisher", "Police")
    travel_to Time.utc(2022, 8, 22, 10) do
      @actor.within do
        @review = AfterActionReview.new(@actor)
        yield
        raise ActiveRecord::Rollback
      end
    end
  end

  def action(due, *events)
    stream = SecureRandom.uuid
    ws = @actor.workspace
    events.each_with_index.map do |(at, op), i|
      Artifact.create!(**ws.scope_ids, stream_id: stream, revision: i + 1, title: "Training",
        author_id: @actor.user_id, kind: BriefingActions::KIND, created_at: at, watermark: ws.watermark,
        body: { deck: "Weekly", version: 2, position: 1, operation: op,
          state: BriefingActions::STATES.fetch(op, "Assigned"), due: due.iso8601 })
    end
  end

  test "shared boundaries, distinct transitions, historical backlog and median from first assignment" do
    exercise do
      early, * = action(8.days.ago, [ 9.days.ago, "Assign" ], [ 4.days.ago, "Return" ],
        [ 3.days.ago, "Reassign" ], [ 2.days.ago, "Verify" ])
      action(1.day.ago, [ 7.days.ago, "Assign" ], [ 1.day.ago, "Verify" ])
      blocked = action(1.hour.ago, [ 6.days.ago, "Assign" ], [ 5.days.ago, "Block" ],
        [ 2.days.ago, "Resume" ], [ 1.day.ago, "Block" ]).last
      action(1.day.from_now, [ 1.hour.ago, "Assign" ], [ Time.current, "Cancel" ])
      report = @review.report(group: "blocked")
      assert_equal [ blocked.id ], report[:items].pluck("id")
      totals = report[:snapshot][:current].with_indifferent_access
      assert_equal [ 2, 2, 1, 1, 1, 1, 1, 1, 1 ], totals.values_at(*AfterActionReview::GROUPS)
      assert_equal 9360, totals[:median_minutes]
      daily = report[:snapshot][:daily]
      assert_equal [ 1, 0, 0, 0, 0, 0, 1 ], daily.pluck(:assigned)
      assert_equal [ 0, 0, 0, 0, 1, 1, 0 ], daily.pluck(:verified)
      previous = @review.report(period: "previous", group: "overdue")
      assert_equal 2, previous[:snapshot][:previous]["assigned"]
      assert_equal [ early.id ], previous[:items].pluck("id")
    end
  end

  test "saved figures and pages retain the original cutoff and are workspace scoped" do
    exercise do
      13.times { action(2.hours.from_now, [ 1.hour.ago, "Assign" ]) }
      report = @review.report(days: 90, page: 10)
      assert_equal 2, report[:page]
      assert_equal 1, report[:items].size
      input = { note: "Check deadlines", token: report[:token], reviewed: true }
      saved = @review.save(input)
      assert_equal saved.id, @review.history.first[:id]
      action(1.hour.from_now, [ 10.minutes.from_now, "Assign" ])
      travel 1.hour
      assert_equal 14, @review.report({})[:total]
      past = @review.report(page: 2, saved_id: saved.id)
      assert_nil past[:token]
      assert_equal report[:snapshot].as_json, past[:snapshot]
      assert_equal report[:items], past[:items]
      assert_raises(WarehouseImport::Invalid) { @review.save(input) }
      other = member("publisher", "CID")
      other.within do
        foreign = AfterActionReview.new(other)
        assert_raises(ActiveRecord::RecordNotFound) { foreign.report(saved_id: saved.id) }
      end
    end
  end

  test "validation, empty data and publisher signoff" do
    exercise do
      invalid = WarehouseImport::Invalid
      [ { days: 1 }, { group: "any" }, { page: 0 }, { period: "all" }, { saved_id: [] } ].each do |args|
        assert_raises(invalid) { @review.report(args) }
      end
      report = @review.report({})
      assert_nil report[:snapshot][:current][:median_minutes]
      input = { reviewed: true, token: report[:token], note: "Reviewed" }
      [ { reviewed: false }, { note: " " }, { note: "a" * 1001 }, { token: "bad" } ].each do |args|
        assert_raises(invalid) { @review.save(input.merge(args)) }
      end
      analyst = AfterActionReview.new(member("analyst", "Police"))
      assert_nil analyst.report({})[:token]
      assert_raises(Pundit::NotAuthorizedError) { analyst.save(input) }
      assert_raises(Pundit::NotAuthorizedError) { AfterActionReview.new(member("reader", "Police")) }
    end
  end
end
