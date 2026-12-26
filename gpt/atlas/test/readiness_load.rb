# Run with bin/rails runner test/readiness_load.rb in the seeded test DB.
abort "Test database required" unless Rails.env.test?
actor = Membership.joins(:workspace).where(role: "analyst", workspaces: { name: "Police" }).first!
actor.within do |ws|
  first = AgencyRegister.new(actor).create(title: "Load exercise", category: "Traffic report", priority: "Routine", note: "Synthetic")
  5.times do
    Artifact.insert_all!(1000.times.map do |i|
      { **ws.scope_ids, kind: "incident", title: "Exercise #{i}", author_id: actor.user_id,
        body: first.body, watermark: ws.watermark, created_at: first.created_at }
    end)
  end
  plan = { staff: 3, hours: 8, review: 15, handover: 5, order: "priority" }
  result = nil
  times = 5.times.map do
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    result = AgencyReadiness.new(actor).compare(plans: [ plan, plan.merge(staff: 5, order: "oldest") ], page: 2)
    elapsed = Process.clock_gettime(Process::CLOCK_MONOTONIC) - started
    raise "Workload truncated" unless result[:total] >= 5001 && result[:items].length == 12
    raise "Unexpected completions" unless result[:snapshot][:plans].pluck(:completed) == [ 96, 160 ]
    (elapsed * 1000).round(1)
  end
  puts JSON.generate({ workspace: "Police", synthetic: true, tasks: result[:total], scenario_pair_ms: times,
    median_ms: times.sort[2], completed: result[:snapshot][:plans].pluck(:completed) })
  raise ActiveRecord::Rollback
end
