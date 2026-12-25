# The chart and the timeline cover the same UTC window, independently of the
# bounded register view. Group in Postgres and return only one page of detail.
class ShiftBrief
  def initialize(member)
    kind = AgencyRegister::KINDS.fetch(member.workspace.portal) { raise Pundit::NotAuthorizedError }
    @records = Artifact.where(kind: kind)
  end

  def call(params)
    hours = params.fetch(:hours, "24").to_s
    raise WarehouseImport::Invalid, "Choose 8, 24 or 168 hours" unless %w[8 24 168].include?(hours)
    now = Time.current.utc
    calendar = hours == "168"
    step = calendar ? 86_400 : 3600
    size = calendar ? 7 : hours.to_i
    start = (calendar ? now.beginning_of_day : now.beginning_of_hour) - (size - 1) * step
    scope = @records.where(created_at: start..now)
    totals = scope.group(Arel.sql("floor(extract(epoch FROM created_at) / #{step})::bigint"), Arel.sql("revision = 1")).count
    buckets = Array.new(size) do |i|
      t = start + i * step
      bin = t.to_i / step
      { at: t, opened: totals.fetch([ bin, true ], 0), revised: totals.fetch([ bin, false ], 0) }
    end
    rows = scope.order(created_at: :desc, id: :desc).limit(101).to_a
    {
      buckets: buckets, now: now, partial: rows.length > 100,
      activity: rows.first(100).map do |row|
        row.slice(:id, :stream_id, :revision, :created_at, :title).merge(
          action: row.body["action"], by: row.body["by"], note: row.body["note"], state: row.body["state"],
          task: row.body["action"].to_s.end_with?("follow-up") ? row.body.dig("follow_up", "subject") : nil
        )
      end
    }
  end
end
