# Compare adjacent, equal-length UTC windows. A transition on the shared
# boundary belongs to the earlier window. Each count represents actions,
# even when the same action was returned or blocked more than once.
class AfterActionReview
  KIND = "after_action_review"
  WINDOWS = [ 7, 14, 30, 90 ].freeze
  GROUPS = %w[assigned verified late first_pass blocked returned cancelled open overdue].freeze
  PAGE = 12
  EVENT_GROUPS = { "Assign" => "assigned", "Verify" => "verified", "Cancel" => "cancelled",
    "Block" => "blocked", "Return" => "returned" }.freeze
  Step = Data.define(:id, :at, :operation, :state, :due)

  def initialize(member)
    @member = member
    @workspace = member.workspace
    raise Pundit::NotAuthorizedError unless AgencyRegister::KINDS.key?(@workspace.portal) &&
      WorkspacePolicy.new(member, @workspace).publish?
    scope = Artifact.where(workspace_id: member.workspace_id)
    @actions = scope.where(kind: BriefingActions::KIND)
    @reviews = scope.where(kind: KIND)
  end

  def report(input)
    group = input.fetch(:group, "open")
    period = input.fetch(:period, "current")
    page = input.fetch(:page, 1)
    invalid unless GROUPS.include?(group) && %w[current previous].include?(period) && page.is_a?(Integer) && page.between?(1, 1_000_000)
    snapshot = saved_snapshot(input[:saved_id])
    days = snapshot ? snapshot.fetch("days") : input.fetch(:days, 7)
    invalid unless days.is_a?(Integer) && WINDOWS.include?(days)
    at = snapshot ? Time.iso8601(snapshot.fetch("at")) : Time.current.utc.floor(6)
    watermark = snapshot ? snapshot.fetch("watermark") : @workspace.watermark
    current = Window.new(at, days)
    previous = Window.new(current.start, days)
    histories(at, watermark).each_value do |steps|
      current.record(steps)
      previous.record(steps)
    end
    metrics = snapshot || { at: at.iso8601(6), days: days, watermark: watermark,
      current: current.totals, previous: previous.totals, daily: current.daily }
    selected = period == "current" ? current : previous
    ids = selected.matches.fetch(group)
    number = page.clamp(1, [ 1, ids.size.ceildiv(PAGE) ].max)
    rows = ids.sort_by { |step| [ -step.at.to_r, step.id ] }.slice((number - 1) * PAGE, PAGE)
    token = verifier.generate(metrics, purpose: purpose, expires_in: 5.minutes) if snapshot.nil? && @member.role == "publisher"
    { snapshot: metrics, page: number, total: ids.size, items: items(rows), token: token }
  end

  def save(input)
    raise Pundit::NotAuthorizedError unless @member.role == "publisher"
    note = input[:note]
    token = input[:token]
    invalid unless input[:reviewed] == true && note.is_a?(String) && !note.include?("\u0000") && note.strip.length.between?(1, 1000)
    invalid unless token.is_a?(String) && token.bytesize.between?(1, 65_536)
    snapshot = verifier.verified(token, purpose: purpose)&.with_indifferent_access
    unless snapshot && snapshot[:watermark] == @workspace.watermark
      raise WarehouseImport::Invalid, "Review expired or changed. Refresh the report and check the figures again."
    end
    Artifact.append!(@member, KIND, "#{snapshot[:days]}-day review",
      { actor: @member.id, note: note.strip, snapshot: snapshot })
  end

  def history
    @reviews.order(created_at: :desc, id: :asc).limit(20).map do |r|
      { id: r.id, actor: r.body.fetch("actor"), note: r.body.fetch("note"),
        at: r.body.dig("snapshot", "at"), days: r.body.dig("snapshot", "days"), created_at: r.created_at }
    end
  end

  private

  def saved_snapshot(id)
    return if id.nil?
    invalid unless id.is_a?(String) && AgencyHandovers::UUID.match?(id)
    @reviews.find(id).body.fetch("snapshot")
  end

  def histories(at, watermark)
    rows = @actions.where(created_at: ..at, watermark: ..watermark).order(:stream_id, :revision)
    fields = %w[operation state due].map { |key| Arel.sql("body->>'#{key}'") }
    rows.pluck(:stream_id, :id, :created_at, *fields).each_with_object({}) do |(stream, *values), groups|
      (groups[stream] ||= []) << Step.new(*values)
    end
  end

  def items(steps)
    ids = steps.map(&:id)
    @actions.where(id: ids).in_order_of(:id, ids).map do |r|
      r.slice(:id, :title, :revision, :created_at).merge(r.body.slice("deck", "version", "position", "operation", "state", "due"))
    end
  end

  def verifier
    Rails.application.message_verifier(:after_action_review)
  end

  def purpose
    [ "review-v1", @workspace.id, @member.id, @member.epoch ].join("/")
  end

  def invalid
    raise WarehouseImport::Invalid, "Check the time window, result filter and required review note."
  end

  class Window
    attr_reader :start, :matches, :daily

    def initialize(finish, days)
      @finish = finish
      @start = finish - days.days
      @matches = GROUPS.index_with { [] }
      @durations = []
      @daily = Array.new(days) { |i| { until: (@start + (i + 1).days).iso8601(6), assigned: 0, verified: 0 } }
    end

    def record(steps)
      latest = steps.reverse_each.find { |step| step.at <= @finish }
      return unless latest
      unless BriefingActions::CLOSED.include?(latest.state)
        @matches["open"] << latest
        @matches["overdue"] << latest if Time.iso8601(latest.due) < @finish
      end
      seen = {}
      steps.each do |step|
        break if step.at > @finish
        next if step.at <= @start
        group = EVENT_GROUPS[step.operation]
        next unless group
        seen[group] = step
      end
      seen.each do |group, step|
        @matches[group] << step
        next unless %w[assigned verified].include?(group)
        day = ((step.at.to_r - @start.to_r) / 86_400).ceil - 1
        @daily.fetch(day)[group.to_sym] += 1
      end
      verified = seen["verified"]
      return unless verified
      @matches["late"] << verified if verified.at > Time.iso8601(verified.due)
      @matches["first_pass"] << verified unless steps.any? { |s| s.operation == "Return" && s.at <= verified.at }
      @durations << verified.at - steps.first.at
    end

    def totals
      @matches.transform_values(&:size).merge(median_minutes: median)
    end

    private

    def median
      return if @durations.empty?
      sorted = @durations.sort
      n = sorted.size
      ((sorted[(n - 1) / 2] + sorted[n / 2]) / 120.0).round(1)
    end
  end
end
