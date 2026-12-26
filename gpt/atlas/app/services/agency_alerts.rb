# One entry per current source revision. A deadline crossing is a new reason
# for review even when the underlying record hasn't been edited.
class AgencyAlerts
  KIND = "agency_alert"
  PAGE = 12
  GROUPS = %w[open unclaimed mine escalated reviewed all].freeze
  REASONS = %w[all overdue soon urgent intake transfer service].freeze

  def initialize(member)
    @member = member
    @workspace = member.workspace
    @records = AgencyLibrary.new(member).records.heads
    @actions = Artifact.where(workspace_id: member.workspace_id, kind: KIND)
    @now = Time.current.utc
  end

  def inbox(input)
    group = input.fetch(:group, "open")
    rule = input.fetch(:rule, "all")
    page = input.fetch(:page, "1")
    q = input.fetch(:q, "")
    invalid unless GROUPS.include?(group) && REASONS.include?(rule)
    invalid unless page.is_a?(String) && page.match?(/\A[1-9]\d{0,4}\z/)
    invalid unless q.is_a?(String) && q.length <= 100 && !q.include?("\u0000")
    rows = candidates
    rows = rows.where("title ILIKE ?", "%#{ApplicationRecord.sanitize_sql_like(q.strip)}%") if q.present?
    list = describe_rows(rows)
    list.select! { |item| item[:rules].include?(rule) } unless rule == "all"
    counts = GROUPS.index_with { |key| list.count { |item| matches?(item, key) } }
    list.select! { |item| matches?(item, group) }
    list.sort_by! { |item| [ item[:state] == "Reviewed" ? 1 : 0, item[:escalation] ? 0 : 1, item[:rank], item[:due] || item[:created_at].iso8601(3), item[:id] ] }
    number = [ page.to_i, [ (list.length + PAGE - 1) / PAGE, 1 ].max ].min
    { now: @now, watermark: @workspace.watermark, page: number, counts: counts, items: list.slice((number - 1) * PAGE, PAGE) }
  end

  # Use the same rules and decision versions as the inbox, before pagination.
  def open_reviews
    describe_rows(candidates).reject { |item| item[:state] == "Reviewed" }
  end

  def snapshots(streams)
    describe_rows(@records.where(stream_id: streams)).index_by { |row| row[:stream_id] }
  end

  def history(stream)
    @records.find_by!(stream_id: stream)
    @actions.where("body->>'record' = ?", stream).order(created_at: :desc, id: :desc).limit(30).map do |row|
      row.body.slice("source", "revision", "action", "actor", "note", "rules").merge(id: row.id, at: row.created_at, owner: row.body["owner"])
    end
  end

  # Called inside WorkspaceController#write, which serializes commands and
  # grant changes and checks the client watermark and idempotency key.
  def update(id, input)
    raise Pundit::NotAuthorizedError unless WorkspacePolicy.new(@member, @workspace).publish?
    note = input[:note]
    op = input[:operation]
    invalid unless note.is_a?(String) && note.length <= 500 && !note.include?("\u0000")
    if %w[Review Reopen Assign Escalate Clear].include?(op) && note.blank?
      raise WarehouseImport::Invalid, "Add a note explaining this decision."
    end
    record = @records.find(id)
    item = describe(record)
    invalid unless item && input[:rules] == item[:rules]
    previous = @actions.heads.find_by("body->>'source' = ?", record.id)
    active = AgencyFollowUp.candidates(@member).pluck(:id).to_set
    status(item, previous, active)
    case op
    when "Claim"
      invalid unless item[:state] == "Unclaimed"
      item.merge!(state: "Claimed", owner: @member.id)
    when "Assign"
      invalid if item[:state] == "Reviewed"
      authorize_owner!(item) if item[:owner]
      target = input[:recipient]
      invalid unless active.include?(target) && target != item[:owner] && target != @member.id
      item.merge!(state: "Claimed", owner: target)
    when "Release"
      invalid unless item[:state] == "Claimed"
      authorize_owner!(item)
      item.merge!(state: "Unclaimed", owner: nil)
    when "Review"
      invalid unless item[:state] == "Claimed" && !item[:escalation]
      raise Pundit::NotAuthorizedError unless item[:owner] == @member.id
      item[:state] = "Reviewed"
    when "Reopen"
      invalid unless item[:state] == "Reviewed"
      item.merge!(state: "Unclaimed", owner: nil)
    when "Escalate"
      invalid if item[:state] == "Reviewed" || item[:escalation]
      item[:escalation] = note.strip
    when "Clear"
      raise Pundit::NotAuthorizedError unless @member.role == "publisher"
      invalid unless item[:escalation]
      item[:escalation] = nil
    else invalid
    end
    Artifact.append!(@member, KIND, record.title, {
      source: record.id, record: record.stream_id, revision: record.revision, rules: item[:rules],
      actor: @member.id, owner: item[:owner], escalation: item[:escalation],
      action: op, state: item[:state], note: note.strip
    }, previous: previous)
  end

  private

  def describe_rows(rows)
    list = rows.select(:id, :stream_id, :title, :revision, :created_at, :body).filter_map { |record| describe(record) }
    latest = @actions.heads.where("body->>'source' IN (?)", rows.select("id::text")).index_by { |a| a.body["source"] }
    active = AgencyFollowUp.candidates(@member).pluck(:id).to_set
    list.each do |item|
      status(item, latest[item[:id]], active)
    end
  end

  def authorize_owner!(item)
    raise Pundit::NotAuthorizedError unless item[:owner] == @member.id || @member.role == "publisher"
  end

  def candidates
    agency = case @workspace.portal
    when "Police" then @records.where("body->>'state' = 'New' OR (body->>'priority' = 'Urgent' AND body->>'state' <> 'Resolved')")
    when "CID" then @records.where("jsonb_path_exists(body, '$.exhibits[*].pending')")
    when "Defence" then @records.where("body->>'state' = 'Service'")
    end
    agency.or(@records.where("body#>>'{follow_up,state}' IN ('Assigned','Accepted') AND (body#>>'{follow_up,due}')::timestamptz <= ?", @now + 24.hours))
  end

  def describe(record)
    body = record.body
    task = body["follow_up"]
    rules = []
    if task && AgencyFollowUp::OPEN.include?(task["state"]) && Time.iso8601(task["due"]) <= @now + 24.hours
      rules << (Time.iso8601(task["due"]) < @now ? "overdue" : "soon")
      due = task["due"]
    end
    case @workspace.portal
    when "Police"
      rules << "urgent" if body["priority"] == "Urgent" && body["state"] != "Resolved"
      rules << "intake" if body["state"] == "New"
      detail = "#{body['category']} · #{body['desk']}"
    when "CID"
      pending = body["exhibits"].count { |e| e["pending"] }
      rules << "transfer" if pending.positive?
      detail = "Pending receipts · #{pending}"
    when "Defence"
      rules << "service" if body["state"] == "Service"
      detail = [ body["family"], body["hours"] ? "#{body['hours']} estimated hours" : "Ready" ].join(" · ")
    end
    return if rules.empty?
    rank = %w[overdue urgent transfer soon intake service].index { |key| rules.include?(key) }
    record.slice(:id, :stream_id, :title, :revision, :created_at).merge(rules: rules, due: due,
      rank: rank, detail: detail, task: due && task["subject"])
  end

  def status(item, previous, active)
    body = previous&.body
    body = nil unless body && body["rules"] == item[:rules]
    item.merge!(escalation: body && body["escalation"], decision_id: body && previous.id)
    if body && (body["state"] != "Claimed" || active.include?(body["owner"]))
      item.merge!(state: body["state"], owner: body["owner"], note: body["note"])
    else
      item.merge!(state: "Unclaimed", owner: nil, note: "")
    end
  end

  def matches?(item, group)
    case group
    when "open" then item[:state] != "Reviewed"
    when "unclaimed" then item[:state] == "Unclaimed"
    when "mine" then item[:state] == "Claimed" && item[:owner] == @member.id
    when "escalated" then item[:escalation].present?
    when "reviewed" then item[:state] == "Reviewed"
    when "all" then true
    end
  end

  def invalid
    raise WarehouseImport::Invalid, "Refresh the alerts and check the action, recipient and note (up to 500 characters)."
  end
end
