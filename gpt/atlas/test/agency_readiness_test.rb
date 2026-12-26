require_relative "test_helper"

class AgencyReadinessTest < ActiveSupport::TestCase
  def plan
    { staff: 1, hours: 1, review: 30, handover: 15, order: "priority" }
  end

  def exercise
    @author = member("analyst", "Police")
    @author.within do
      @service = AgencyReadiness.new(@author)
      @input = { plans: [ plan, plan.merge(staff: 2, order: "deadline") ] }
      yield
      raise ActiveRecord::Rollback
    end
  end

  test "shift end counts, misses, and earlier completion respect deadlines and lanes" do
    travel_to(Time.utc(2026, 12, 26)) do
      exercise do
        task = { kind: "review", created_at: Time.current, rank: 2 }
        jobs = [ task.merge(id: "a", escalated: true), task.merge(id: "b", due: 1.minute.ago),
          task.merge(id: "c", due: 30.minutes.from_now), task.merge(id: "d", due: 90.minutes.from_now) ]
        @service.define_singleton_method(:workload) { jobs }
        result = @service.compare(@input)
        a, b = result[:snapshot][:plans]
        assert_equal [ 2, 2, 1, 120, [ 2 ] ], a.values_at(:completed, :remaining, :missed, :finish, :hourly)
        assert_equal [ 4, 0, 0, 60, [ 4 ] ], b.values_at(:completed, :remaining, :missed, :finish, :hourly)
        assert_equal 1, result[:snapshot][:counts][:overdue]
        assert_equal %w[c d], @service.compare(@input.merge(filter: "delayed"))[:items].pluck(:id)
        assert_equal %w[b c d], @service.compare(@input.merge(filter: "improved"))[:items].pluck(:id)
        jobs.clear
        assert_equal 0, @service.compare(@input)[:snapshot][:plans].first[:finish]
      end
    end
  end

  test "minimum staffing accounts for stranded minutes, impossible shifts and stress rounding" do
    exercise do
      task = { kind: "review", created_at: Time.current, rank: 2 }
      jobs = 3.times.map { |n| task.merge(id: n) }
      @service.define_singleton_method(:workload) { jobs }
      a, b = @service.compare(plans: [ plan.merge(review: 40), plan ])[:snapshot][:plans]
      assert_equal 3, a[:minimum_staff]
      assert_equal 2, b[:minimum_staff]
      assert_equal({ completed: 1, missed: 0, finish: 114 }, b[:stress])
      jobs[0][:due] = 35.minutes.from_now
      c, d = @service.compare(plans: [ plan, plan.merge(review: 61) ])[:snapshot][:plans]
      assert_equal 0, c[:missed]
      assert_equal 1, c[:stress][:missed]
      assert_nil d[:minimum_staff]
      jobs.replace(25.times.map { |n| task.merge(id: n) })
      assert_nil @service.compare(plans: [ plan.merge(review: 60), plan ])[:snapshot][:plans][0][:minimum_staff]
      jobs.clear
      assert_equal 0, @service.compare(@input)[:snapshot][:plans].first[:minimum_staff]
    end
  end

  test "pending receipts are separate from open alerts and snapshots retain no task list" do
    exercise do
      r = AgencyRegister.new(@author).create(title: "Training exercise", category: "Lost property", priority: "Urgent", note: "Training")
      entry = AgencyAlerts.new(@author).snapshots([ r.stream_id ]).fetch(r.stream_id)
      service = AgencyHandovers.new(@author)
      sent = service.submit(title: "Exercise", note: "Verify", recipient: member("publisher", "Police").id, reviewed: true, hours: 1, items: [ entry ])
      local = @service.compare(@input.merge(filter: "handover", offline: true))
      assert_nil local[:snapshot][:roster]
      assert_includes local[:items].pluck(:id), sent.id
      online = @service.compare(@input)
      assert_equal 3, online[:snapshot][:roster]
      assert_equal online[:snapshot][:plans], local[:snapshot][:plans]
      assert_operator online[:snapshot][:counts][:reviews], :>=, 1
      data = { token: local[:token], note: "Cover receipts", reviewed: true, choice: "B" }
      saved = @service.save(data)
      refute_includes saved.body.to_json, sent.id
      service.respond(sent.id, operation: "Withdraw", response: "Correct")
      assert_equal local[:total] - 1, @service.compare(@input.merge(filter: "handover"))[:total]
      assert_equal local[:total], saved.reload.body.dig("snapshot", "counts", "handovers")
      other = member("analyst", "CID")
      other.within do
        planner = AgencyReadiness.new(other)
        assert_raises(WarehouseImport::Invalid) { planner.save(data) }
        refute_includes planner.history.pluck(:id), saved.id
      end
    end
  end

  test "reject malformed inputs, expired or invalid snapshots and unreviewed decisions" do
    exercise do
      [ nil, {}, plan.merge(order: "guess"), plan.merge(hours: 13), plan.merge(review: 0), plan.merge(staff: 1.5) ].each do |bad|
        assert_raises(WarehouseImport::Invalid) { @service.compare(plans: [ bad, plan ]) }
      end
      [ { plans: [] }, { offline: "true" }, { page: 0 }, { filter: "unknown" } ].each do |bad|
        assert_raises(WarehouseImport::Invalid) { @service.compare(@input.merge(bad)) }
      end
      data = { token: @service.compare(@input)[:token], note: "Plan for training", reviewed: true, choice: "A" }
      [ { token: "invalid" }, { note: " " }, { reviewed: false }, { choice: "C" } ].each do |bad|
        assert_raises(WarehouseImport::Invalid) { @service.save(data.merge(bad)) }
      end
      travel 6.minutes do
        assert_raises(WarehouseImport::Invalid) { @service.save(data) }
      end
      @author.workspace.increment!(:watermark)
      assert_raises(WarehouseImport::Invalid) { @service.save(data) }
      assert_raises(Pundit::NotAuthorizedError) { AgencyReadiness.new(member("reader", "Police")).save(data) }
    end
  end
end
