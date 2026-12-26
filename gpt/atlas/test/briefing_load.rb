# Rails runner. Measure revision reads separately from HTML rendering and transport.
abort "Test database required" unless Rails.env.test?
actor = Membership.joins(:workspace).where(role: "publisher", workspaces: { name: "CID" }).first!
actor.within do
  studio = AgencyBriefings.new(actor)
  slide = { heading: "Exercise", layout: "statement", content: "A" * 700, notes: "B" * 800 }
  data = { title: "Review", slides: [ slide ] * 12 }
  50.times { studio.draft(data) }
  row = studio.draft(data)
  28.times { row = studio.draft(data.merge(previous_id: row.id)) }
  release = studio.publish(row.id, reviewed: true)
  50.times { studio.comment(release.id, position: 12, note: "C" * 500) }
  times = 5.times.map do
    start = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    list = studio.list
    deck = studio.detail(release.id)
    stage = studio.stage(release.id)
    [ list, deck, stage ].to_json
    elapsed = Process.clock_gettime(Process::CLOCK_MONOTONIC) - start
    raise "Incomplete detail" unless list.size == 50 && deck[:history].size == 30 && deck[:comments].size == 50
    (elapsed * 1000).round(1)
  end
  puts JSON.generate(workspace: "CID", synthetic: true, slides: 12, history: 30, feedback: 50,
    list_detail_stage_ms: times, median_ms: times.sort[2])
  raise ActiveRecord::Rollback
end
