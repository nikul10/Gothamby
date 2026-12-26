# A shared training brief is a sequence of immutable snapshots. The recipient
# signs off on specific revisions, never on a mutable list of search results.
class AgencyHandovers
  KIND = "agency_handover"
  PAGE = 10
  MAX_ITEMS = 12
  UUID = /\A[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\z/

  def initialize(member)
    @member = member
    @workspace = member.workspace
    @alerts = AgencyAlerts.new(member)
    @rows = Artifact.where(workspace_id: member.workspace_id, kind: KIND)
  end

  def list(input)
    page = input.fetch(:page, "1")
    invalid unless page.is_a?(String) && page.match?(/\A[1-9]\d{0,4}\z/)
    q = input.fetch(:q, "")
    invalid unless q.is_a?(String) && q.length <= 100 && !q.include?("\u0000")
    heads = @rows.heads
    if q.present?
      heads = heads.where("concat_ws(chr(10), title, body->>'note', body->>'response', jsonb_path_query_array(body, '$.items[*].title')::text) ILIKE ?",
        "%#{ApplicationRecord.sanitize_sql_like(q.strip)}%")
    end
    pending = heads.where("body->>'state' = 'Pending'")
    due = pending.where("body->>'due' IS NOT NULL")
    now = Time.current
    scopes = {
      "all" => heads,
      "incoming" => heads.where("body->>'recipient' = ? AND body->>'state' = 'Pending'", @member.id),
      "overdue" => due.where("(body->>'due')::timestamptz < ?", now),
      "soon" => due.where("(body->>'due')::timestamptz BETWEEN ? AND ?", now, now + 1.hour),
      "sent" => heads.where("body->>'sender' = ?", @member.id),
      "returned" => heads.where("body->>'sender' = ? AND body->>'state' = 'Returned'", @member.id)
    }
    group = input.fetch(:group, "all")
    scope = scopes.fetch(group) { invalid }
    counts = scopes.transform_values(&:count)
    number = page.to_i.clamp(1, [ 1, (counts[group] + PAGE - 1) / PAGE ].max)
    scope = scope.order(Arel.sql("body->>'due' ASC NULLS LAST")) if %w[soon overdue incoming].include?(group)
    rows = scope.order(created_at: :desc, id: :asc).limit(PAGE).offset((number - 1) * PAGE)
    { page: number, counts: counts, items: rows.map { |row| summary(row) } }
  end

  def detail(id)
    row = @rows.find(id)
    history = @rows.where(stream_id: row.stream_id).order(revision: :desc)
    current = history.first
    {
      watermark: @workspace.watermark, head: current.id, handover: summary(row), note: row.body["note"],
      response: row.body["response"], items: compare(row),
      history: history.limit(30).map { |item| summary(item) }
    }
  end

  def submit(input)
    authorize_editor!
    previous = nil
    if input[:previous_id]
      invalid unless input[:previous_id].is_a?(String) && UUID.match?(input[:previous_id])
      previous = @rows.heads.find(input[:previous_id])
      raise Pundit::NotAuthorizedError unless previous.body["sender"] == @member.id
      invalid unless previous.body["state"] == "Returned"
    end
    recipient = input[:recipient]
    invalid unless recipient.is_a?(String) && UUID.match?(recipient)
    target = AgencyFollowUp.candidates(@member).find_by(id: recipient)
    invalid unless target && target.user_id != @member.user_id && input[:reviewed] == true
    hours = input.fetch(:hours, 0)
    invalid unless hours.is_a?(Integer) && [ 0, 1, 4, 8, 24 ].include?(hours)
    due = hours.positive? ? hours.hours.from_now.utc.iso8601(3) : nil
    title = text(input[:title], 100)
    invalid if title.match?(/[[:cntrl:]]/)
    items = input[:items]
    invalid unless items.is_a?(Array) && items.size.between?(1, MAX_ITEMS)
    streams = items.map do |item|
      invalid unless item.respond_to?(:key?) && item[:stream_id].is_a?(String) && UUID.match?(item[:stream_id])
      item[:stream_id]
    end
    invalid unless streams.uniq.length == items.size
    live = @alerts.snapshots(streams)
    snapshots = items.map do |item|
      source = live[item[:stream_id]]
      unless source && source[:state] != "Reviewed" && source[:id] == item[:id] &&
          source[:rules] == item[:rules] && source[:decision_id] == item[:decision_id] && source[:owner] == item[:owner]
        raise WarehouseImport::Invalid, "A selected alert changed. Refresh the selection and review again."
      end
      source
    end
    Artifact.append!(@member, KIND, title, {
      hours: hours, due: due, state: "Pending", sender: @member.id, recipient: recipient, actor: @member.id,
      note: text(input[:note], 1200), items: snapshots, response: nil
    }, previous: previous)
  end

  def respond(id, input)
    authorize_editor!
    row = @rows.heads.find(id)
    body = row.body
    invalid unless body["state"] == "Pending"
    op = input[:operation]
    actor = op == "Withdraw" ? body["sender"] : body["recipient"]
    raise Pundit::NotAuthorizedError unless @member.id == actor
    state = case op
    when "Acknowledge"
      invalid unless input[:reviewed] == true
      if compare(row).any? { |entry| entry[:change] }
        raise WarehouseImport::Invalid, "Sources changed. Return the handover for an update."
      end
      "Acknowledged"
    when "Return" then "Returned"
    when "Withdraw" then "Withdrawn"
    else invalid
    end
    response = text(input[:response], 500)
    Artifact.append!(@member, KIND, row.title, body.merge("state" => state, "actor" => @member.id, "response" => response), previous: row)
  end

  private

  def summary(row)
    due = row.body["due"]
    pending = row.body["state"] == "Pending"
    timing = if due
      remaining = Time.iso8601(due) - (pending ? Time.current : row.created_at)
      if pending
        remaining.negative? ? "Overdue" : (remaining <= 3600 ? "Due within an hour" : "Due")
      else
        remaining.negative? ? "Responded late" : "Responded on time"
      end
    end
    row.slice(:id, :stream_id, :title, :revision, :created_at)
      .merge(due: due, timing: timing, hours: row.body.fetch("hours", 0))
      .merge(row.body.slice("sender", "recipient", "state", "actor")).merge(count: row.body["items"].size)
  end

  def compare(row)
    items = row.body["items"]
    live = @alerts.snapshots(items.pluck("stream_id"))
    items.map do |sent|
      current = live[sent["stream_id"]]
      change = if !current
        "No longer flagged"
      elsif current[:id] != sent["id"]
        "New record revision"
      elsif current[:rules] != sent["rules"]
        "Deadline changed"
      elsif current[:decision_id] != sent["decision_id"] || current[:owner] != sent["owner"]
        "Review changed"
      end
      { sent: sent, current: current, change: change }
    end
  end

  def authorize_editor!
    raise Pundit::NotAuthorizedError unless WorkspacePolicy.new(@member, @workspace).publish?
  end

  def text(value, max)
    invalid unless value.is_a?(String) && value.strip.present? && value.size <= max && !value.include?("\u0000")
    value.strip
  end

  def invalid
    raise WarehouseImport::Invalid, "Check the handover, active recipient, selected alerts and required notes."
  end
end
