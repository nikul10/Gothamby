# Run with bin/rails runner in the seeded test environment only.
abort "Test database required" unless Rails.env.test?
people = Membership.joins(:workspace).where(workspaces: { name: "Defence" })
publisher = people.find_by!(role: "publisher")
owner = people.find_by!(role: "analyst")
publisher.within do |ws|
  studio = AgencyBriefings.new(publisher)
  draft = studio.draft(title: "Administrative workload", slides: [ { heading: "Training", layout: "statement", content: "", notes: "" } ])
  deck = studio.publish(draft.id, reviewed: true)
  desk = BriefingActions.new(publisher)
  sample = desk.create(briefing: deck.id, position: 1, owner: owner.id, title: "Simulated workload A", note: "Check", hours: 8)
  5.times do
    Artifact.insert_all!(1000.times.map do |i|
      { **ws.scope_ids, title: "Simulated workload #{i}", kind: BriefingActions::KIND, body: sample.body,
        author_id: publisher.user_id, watermark: ws.watermark, created_at: sample.created_at }
    end)
  end
  list = nil
  times = 5.times.map do
    start = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    list = desk.list(q: "Simulated workload", page: "2")
    [ list, desk.detail(sample.id) ].to_json
    elapsed = Process.clock_gettime(Process::CLOCK_MONOTONIC) - start
    raise "Missing work" unless list[:counts]["open"] >= 5001 && list[:items].size == 12
    (elapsed * 1000).round(1)
  end
  puts JSON.generate(workspace: "Defence", synthetic: true, actions: list[:counts]["open"],
    queue_and_detail_ms: times, median_ms: times.sort[2])
  raise ActiveRecord::Rollback
end
