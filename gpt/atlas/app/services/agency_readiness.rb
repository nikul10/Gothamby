# Scenarios describe administrative review time only. Running a scenario
# cannot change queue order, assignments, custody or service state.
class AgencyReadiness
  KIND = "agency_plan"
  PAGE = 12
  FILTERS = %w[all review handover escalated delayed improved].freeze
  ORDERS = %w[priority deadline oldest].freeze
  # A read-only training fixture. An unavailable roster must never mean zero.
  ROSTER = { "Police" => 3, "CID" => 2, "Defence" => 4 }.freeze

  def initialize(member)
    @member = member
    @workspace = member.workspace
    @alerts = AgencyAlerts.new(member)
    @now = Time.current.utc
    @plans = Artifact.where(workspace_id: member.workspace_id, kind: KIND)
  end

  def compare(input)
    page = input.fetch(:page, 1)
    filter = input.fetch(:filter, "all")
    offline = input.fetch(:offline, false)
    invalid unless [ true, false ].include?(offline) && FILTERS.include?(filter) && page.is_a?(Integer) && page.between?(1, 100_000)
    plans = input[:plans]
    invalid unless plans.is_a?(Array) && plans.size == 2
    plans = plans.map { |plan| validate(plan) }
    tasks = workload
    results = plans.map { |plan| simulate(tasks, plan) }
    counts = { total: tasks.size, reviews: tasks.count { |t| t[:kind] == "review" },
      handovers: tasks.count { |t| t[:kind] == "handover" }, escalated: tasks.count { |t| t[:escalated] },
      overdue: tasks.count { |t| t[:due] && t[:due] < @now } }
    snapshot = {
      at: @now.iso8601(3), watermark: @workspace.watermark, counts: counts,
      roster: offline ? nil : ROSTER.fetch(@workspace.portal),
      plans: results.map { |r| r.except(:schedule) }
    }
    matches = tasks.sort_by { |task| results.first[:schedule].fetch(task[:id])[:finish] }.filter_map do |task|
      a, b = results.map { |result| result[:schedule].fetch(task[:id]) }
      next unless matches?(filter, task, a, b)
      task.except(:rank).merge(a: a, b: b)
    end
    number = page.clamp(1, [ 1, (matches.size + PAGE - 1) / PAGE ].max)
    { snapshot: snapshot, page: number, total: matches.size, items: matches.slice((number - 1) * PAGE, PAGE),
      token: verifier.generate(snapshot, purpose: purpose, expires_in: 5.minutes) }
  end

  def save(input)
    raise Pundit::NotAuthorizedError unless WorkspacePolicy.new(@member, @workspace).publish?
    note = input[:note]
    token = input[:token]
    invalid unless token.is_a?(String) && token.bytesize.between?(1, 16_384)
    invalid unless note.is_a?(String) && note.strip.length.between?(1, 800) && !note.include?("\u0000")
    invalid unless %w[A B].include?(input[:choice]) && input[:reviewed] == true
    snapshot = verifier.verified(token, purpose: purpose)
    unless snapshot && snapshot.with_indifferent_access[:watermark] == @workspace.watermark
      raise WarehouseImport::Invalid, "Comparison expired or changed. Refresh the planner and review again."
    end
    Artifact.append!(@member, KIND, "Shift capacity · Plan #{input[:choice]}",
      { snapshot: snapshot, note: note.strip, choice: input[:choice], actor: @member.id })
  end

  def history
    @plans.order(created_at: :desc, id: :asc).limit(20).map do |item|
      item.body.merge(id: item.id, created_at: item.created_at)
    end
  end

  private

  def verifier
    Rails.application.message_verifier(:agency_readiness)
  end

  def purpose
    [ "shift-v1", @workspace.id, @member.id, @member.epoch ].join("/")
  end

  def validate(input)
    invalid unless input.respond_to?(:key?)
    plan = { staff: input[:staff], hours: input[:hours], review: input[:review], handover: input[:handover], order: input[:order] }
    { staff: 1..24, hours: 1..12, review: 1..120, handover: 1..120 }.each do |key, range|
      invalid unless plan[key].is_a?(Integer) && range.cover?(plan[key])
    end
    invalid unless ORDERS.include?(plan[:order])
    plan
  end

  def workload
    reviews = @alerts.open_reviews.map do |r|
      r.slice(:id, :title, :revision, :created_at, :rank, :stream_id).merge(
        kind: "review", detail: r[:detail], due: r[:due] && Time.iso8601(r[:due]), escalated: r[:escalation].present?)
    end
    pending = Artifact.where(workspace_id: @workspace.id, kind: AgencyHandovers::KIND).heads.where("body->>'state' = 'Pending'")
    reviews + pending.map do |r|
      r.slice(:id, :title, :revision, :created_at, :stream_id).merge(
        kind: "handover", detail: "Included alerts · #{r.body['items'].size}", due: r.body["due"] && Time.iso8601(r.body["due"]), escalated: false, rank: 6)
    end
  end

  def sort_key(task, order)
    oldest = [ task[:created_at], task[:id] ]
    deadline = task[:due]&.to_f || Float::INFINITY
    case order
    when "oldest" then oldest
    when "deadline" then [ deadline, *oldest ]
    when "priority" then [ task[:escalated] ? 0 : 1, deadline < @now.to_f ? 0 : 1, task[:rank], deadline, *oldest ]
    end
  end

  # Reuse the same order for capacity and stress projections. Rounding is
  # per item, so even a one-minute review consumes two minutes under stress.
  def simulate(tasks, plan)
    ordered = tasks.sort_by { |t| sort_key(t, plan[:order]) }
    durations = ordered.map { |task| plan.fetch(task[:kind].to_sym) }
    result = schedule(ordered, durations, plan)
    stress = schedule(ordered, durations.map { |n| (n * 5 + 3) / 4 }, plan, details: false)
    plan.merge(result, stress: stress.slice(:completed, :missed, :finish),
      minimum_staff: minimum_staff(durations, plan[:hours] * 60))
  end

  def minimum_staff(durations, limit)
    return 0 if durations.empty?
    return if durations.max > limit
    # Start at the total work lower bound. Test every candidate because
    # uneven task lengths can leave unused time on individual lanes.
    (durations.sum.ceildiv(limit)..24).find do |staff|
      lanes = Array.new(staff, 0)
      durations.all? { |minutes| assign(lanes, minutes) <= limit }
    end
  end

  def assign(lanes, minutes)
    lane = lanes.index(lanes.min)
    lanes[lane] += minutes
  end

  def schedule(ordered, durations, plan, details: true)
    available = Array.new(plan[:staff], 0)
    limit = plan[:hours] * 60
    shift_end = @now + limit.minutes
    schedule = {}
    bins = Array.new(plan[:hours], 0)
    risks = 0
    ordered.each_with_index do |task, index|
      finish = assign(available, durations[index])
      within = finish <= limit
      due = task[:due]
      missed = !!(due && due >= @now && due <= shift_end && due < @now + finish.minutes)
      risks += 1 if missed
      bins[(finish - 1) / 60] += 1 if within
      schedule[task[:id]] = { finish: finish, within: within, missed: missed } if details
    end
    { schedule: schedule, minutes: available.sum, finish: available.max, completed: bins.sum, hourly: bins,
      remaining: ordered.size - bins.sum, missed: risks }
  end

  def matches?(filter, task, a, b)
    case filter
    when "all" then true
    when "review", "handover" then task[:kind] == filter
    when "escalated" then task[:escalated]
    when "delayed" then !a[:within] || !b[:within] || a[:missed] || b[:missed]
    when "improved" then b[:finish] < a[:finish]
    end
  end

  def invalid
    raise WarehouseImport::Invalid, "Check both plans, the selected view and any required decision note."
  end
end
