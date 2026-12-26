# Administrative commitments stay anchored to a single published slide.
# Every transition appends a revision under the workspace command lock.
class BriefingActions
  KIND = "briefing_action"
  PAGE = 12
  WINDOWS = [ 1, 4, 8, 24, 48, 72, 168 ].freeze
  CLOSED = %w[Verified Cancelled].freeze
  STATES = { "Block" => "Blocked", "Resume" => "Accepted", "Accept" => "Accepted", "Submit" => "Submitted", "Return" => "Returned",
    "Verify" => "Verified", "Reassign" => "Assigned", "Cancel" => "Cancelled" }.freeze

  def initialize(member)
    @member = member
    @workspace = member.workspace
    raise Pundit::NotAuthorizedError unless AgencyRegister::KINDS.key?(@workspace.portal) &&
      WorkspacePolicy.new(member, @workspace).publish?
    scope = Artifact.where(workspace_id: member.workspace_id)
    @actions = scope.where(kind: KIND)
    @published = scope.where(kind: AgencyBriefings::KIND).where("body->>'state' = 'Published'")
    @now = Time.current.utc
  end

  def list(input)
    page = input.fetch(:page, "1")
    group = input.fetch(:group, "open")
    q = input.fetch(:q, "")
    invalid unless page.is_a?(String) && page.match?(/\A[1-9]\d{0,5}\z/)
    invalid unless q.is_a?(String) && q.length <= 100 && !q.include?("\u0000")
    owner = input.fetch(:owner, "")
    order = input.fetch(:order, "default")
    invalid unless owner.is_a?(String) && (owner.empty? || AgencyHandovers::UUID.match?(owner))
    invalid unless %w[default newest oldest].include?(order)
    latest = @actions.select("DISTINCT ON (stream_id) artifacts.*").order(:stream_id, revision: :desc)
    rows = Artifact.from(latest, :artifacts)
    rows = rows.where("body->>'owner' = ?", owner) unless owner.empty?
    if q.present?
      rows = rows.where("concat_ws(chr(10),title,body->>'deck',body->>'heading',body->>'instructions',body->>'note') ILIKE ?",
        "%#{ApplicationRecord.sanitize_sql_like(q.strip)}%")
    end
    # Read only the routing fields for the full filtered queue. A second,
    # bounded lookup loads the bodies of the twelve matching revisions.
    queue = rows.order(Arel.sql("body->>'due' ASC"), id: :asc)
    order = "newest" if group == "closed" && order == "default"
    queue = rows.order(created_at: :desc, id: :asc) if order == "newest"
    queue = rows.order(created_at: :asc, id: :asc) if order == "oldest"
    counts = %w[open mine blocked returned review overdue soon closed].index_with(0)
    invalid unless counts.key?(group)
    ids = []
    now = @now.iso8601(3)
    soon = (@now + 24.hours).iso8601(3)
    queue.pluck(:id, Arel.sql("body->>'state'"), Arel.sql("body->>'owner'"), Arel.sql("body->>'due'")).each do |id, state, owner, due|
      tags = CLOSED.include?(state) ? [ "closed" ] : [ "open" ]
      if tags.first == "open"
        tags << "mine" if owner == @member.id
        tags << "blocked" if state == "Blocked"
        tags << "returned" if state == "Returned"
        tags << "review" if state == "Submitted"
        tags << "overdue" if due < now
        tags << "soon" if due.between?(now, soon)
      end
      tags.each { |tag| counts[tag] += 1 }
      ids << id if tags.include?(group)
    end
    number = page.to_i.clamp(1, [ 1, ids.length.ceildiv(PAGE) ].max)
    page_ids = ids.slice((number - 1) * PAGE, PAGE)
    items = @actions.where(id: page_ids).in_order_of(:id, page_ids)
    { counts: counts, page: number, items: items.map { |r| summary(r) }, owners: eligible,
      watermark: @workspace.watermark }
  end

  def detail(id)
    requested = @actions.find(id)
    revisions = @actions.where(stream_id: requested.stream_id).order(revision: :desc)
    current = revisions.first
    source = @published.find(current.body.fetch("briefing"))
    latest = @published.where(stream_id: source.stream_id).maximum(:revision)
    { action: summary(current), instructions: current.body.fetch("instructions"), operations: allowed(current),
      history: revisions.map { |r| summary(r).slice(:revision, :created_at, :state, :due, :owner)
        .merge(r.body.slice("actor", "operation", "note")) }, watermark: @workspace.watermark,
      owners: eligible, latest: latest }
  end

  def create(input)
    id = input[:briefing]
    invalid unless id.is_a?(String) && AgencyHandovers::UUID.match?(id)
    deck = @published.heads.find(id)
    index = input[:position]
    invalid unless index.is_a?(Integer) && index.between?(1, deck.body["slides"].size)
    title = text(input[:title], 120)
    invalid if title.match?(/[[:cntrl:]]/)
    note = text(input[:note], 800)
    body = { "briefing" => deck.id, "deck" => deck.title, "version" => deck.revision,
      "heading" => deck.body["slides"][index - 1].fetch("heading"), "position" => index,
      "instructions" => note, "state" => "Assigned", "actor" => @member.id, "operation" => "Assign", "note" => note }
    Artifact.append!(@member, KIND, title, body.merge(assignment(input)))
  end

  def change(id, input)
    current = @actions.heads.find(id)
    operation = input[:operation]
    raise Pundit::NotAuthorizedError unless allowed(current).include?(operation)
    invalid if operation == "Verify" && input[:reviewed] != true
    body = current.body.merge("actor" => @member.id, "operation" => operation, "state" => STATES.fetch(operation),
      "note" => text(input[:note], 800))
    # Resuming a returned item must preserve the request for correction.
    body["resume_state"] = current.body["state"] if operation == "Block"
    body["state"] = body.fetch("resume_state") if operation == "Resume"
    body.delete("resume_state") unless operation == "Block"
    body.merge!(assignment(input)) if operation == "Reassign"
    Artifact.append!(@member, KIND, current.title, body, previous: current)
  end

  private

  def allowed(row)
    status = row.body["state"]
    return [] if CLOSED.include?(status)
    mine = row.body["owner"] == @member.id
    result = []
    result << "Accept" if mine && status == "Assigned"
    result << "Resume" if mine && status == "Blocked"
    result.push("Submit", "Block") if mine && %w[Accepted Returned].include?(status)
    if @member.role == "publisher"
      result.push("Verify", "Return") if !mine && status == "Submitted"
      result.push("Reassign", "Cancel")
    end
    result
  end

  def eligible
    @eligible ||= begin
      people = AgencyFollowUp.candidates(@member).to_a
      reviewers = people.select { |p| p.role == "publisher" }.map(&:user_id).uniq
      people.select { |p| reviewers.any? { |uid| uid != p.user_id } }.map(&:id)
    end
  end

  def assignment(input)
    invalid unless eligible.include?(input[:owner]) && WINDOWS.include?(input[:hours]) && input[:hours].is_a?(Integer)
    raise Pundit::NotAuthorizedError unless @member.role == "publisher" || input[:owner] == @member.id
    { "owner" => input[:owner], "due" => (@now + input[:hours].hours).iso8601(3) }
  end

  def summary(row)
    body = row.body
    closed = CLOSED.include?(body["state"])
    due = Time.iso8601(body["due"])
    row.slice(:id, :title, :revision, :created_at)
      .merge(body.slice("briefing", "deck", "heading", "position", "version", "owner", "state", "due"))
      .merge(late: (closed ? row.created_at : @now) > due)
  end

  def text(value, limit)
    invalid unless value.is_a?(String) && !value.include?("\u0000") && value.strip.size.between?(1, limit)
    value.strip
  end

  def invalid
    raise WarehouseImport::Invalid, "Check the published slide, eligible owner, deadline, note and review confirmation."
  end
end
