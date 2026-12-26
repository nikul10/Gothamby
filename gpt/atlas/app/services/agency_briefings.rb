# A briefing pins one immutable decision. Notes and revision feedback
# are editor-only, even if the corresponding slide has been published.
class AgencyBriefings
  KIND = "agency_briefing"
  COMMENT = "briefing_comment"
  STAGE = "briefing_stage"
  LAYOUTS = %w[statement comparison stress].freeze

  def initialize(member)
    @member = member
    @workspace = member.workspace
    @policy = WorkspacePolicy.new(member, @workspace)
    raise Pundit::NotAuthorizedError unless @policy.read? && AgencyRegister::KINDS.key?(@workspace.portal)
    @scope = Artifact.where(workspace_id: member.workspace_id)
    @decks = @scope.where(kind: KIND)
    @published = @decks.where("body->>'state' = 'Published'")
    @visible = @policy.publish? ? @decks : @published
  end

  def list
    @visible.heads.order(created_at: :desc, id: :asc).limit(50).map { |row| summary(row) }
  end

  def library(input)
    page = input.fetch(:page, "1")
    group = input.fetch(:group, "current")
    query = input.fetch(:q, "")
    invalid unless page.is_a?(String) && page.match?(/\A[1-9]\d{0,5}\z/)
    invalid unless query.is_a?(String) && query.length <= 100 && !query.include?("\u0000")
    rows = case group
    when "current" then @visible.heads
    when "published" then @published.heads
    when "drafts" then @visible.heads.where("body->>'state' = 'Draft'")
    when "history" then @visible
    else invalid
    end
    if query.present?
      # Match public slide fields only. A note must never affect result counts.
      rows = rows.where(<<~SQL, term: "%#{ApplicationRecord.sanitize_sql_like(query.strip)}%")
        title ILIKE :term OR EXISTS (
          SELECT FROM jsonb_array_elements(body->'slides') slide
          WHERE slide->>'heading' ILIKE :term OR slide->>'content' ILIKE :term
        )
      SQL
    end
    total = rows.count
    number = page.to_i.clamp(1, [ total.ceildiv(12), 1 ].max)
    items = rows.order(created_at: :desc, id: :asc).offset((number - 1) * 12).limit(12)
    { total: total, page: number, items: items.map { |row| summary(row) } }
  end

  def detail(id)
    row = @visible.find(id)
    versions = @visible.where(stream_id: row.stream_id).order(revision: :desc).limit(30)
    data = audience(row)
    data[:slides] = row.body.fetch("slides") if @policy.publish?
    data.merge(watermark: @workspace.watermark, history: versions.map { |r| summary(r) },
      comments: @policy.publish? ? comments(row) : [])
  end

  def draft(input)
    authorize_editor!
    previous = @decks.heads.find(identifier(input[:previous_id])) unless input[:previous_id].nil?
    plan = decision(identifier(input[:plan_id])) unless input[:plan_id].nil?
    slides = input[:slides]
    invalid unless slides.is_a?(Array) && slides.size.between?(1, 12)
    body = slides.map do |slide|
      invalid unless slide.respond_to?(:key?) && LAYOUTS.include?(slide[:layout])
      invalid if slide[:layout] != "statement" && !plan
      if slide[:layout] == "stress" && !plan[:plans].all? { |p| p["stress"] }
        raise WarehouseImport::Invalid, "Recalculate and save the decision to include delay estimates."
      end
      { layout: slide[:layout], heading: text(slide[:heading], 100), content: text(slide[:content], 700, 0),
        notes: text(slide[:notes], 800, 0) }
    end
    Artifact.append!(@member, KIND, text(input[:title], 100), {
      actor: @member.id, state: "Draft", plan_id: plan&.fetch(:id), slides: body
    }, previous: previous)
  end

  def publish(id, input)
    authorize_publisher!
    invalid unless input[:reviewed] == true
    draft = @decks.heads.find(id)
    invalid unless draft.body["state"] == "Draft"
    audience(draft)
    Artifact.append!(@member, KIND, draft.title, draft.body.merge("actor" => @member.id, "state" => "Published"), previous: draft)
  end

  def comment(id, input)
    authorize_editor!
    row = @decks.find(id)
    Artifact.append!(@member, COMMENT, "Slide feedback", {
      briefing: row.id, position: position(row, input), actor: @member.id, note: text(input[:note], 500)
    })
  end

  def export(id)
    raise Pundit::NotAuthorizedError unless @policy.export?
    row = @published.find(id)
    [ row, audience(row) ]
  end

  # A shared position references an exact publication. Viewers never
  # receive another revision or author-only data through this endpoint.
  def stage(id)
    row = @published.find(id)
    last = latest_stage(row)
    position = last.body["position"] if last && last.created_at > 15.minutes.ago
    { position: position, watermark: @workspace.watermark }
  end

  def broadcast(id, input)
    authorize_publisher!
    row = @published.find(id)
    invalid unless input.key?(:position)
    index = position(row, input) unless input[:position].nil?
    Artifact.append!(@member, STAGE, "Presentation position", {
      briefing: row.id, position: index, actor: @member.id
    }, previous: latest_stage(row))
  end

  private

  def latest_stage(row)
    @scope.where(kind: STAGE).where("body->>'briefing' = ?", row.id).order(revision: :desc).first
  end

  def position(row, input)
    index = input[:position]
    invalid unless index.is_a?(Integer) && index.between?(1, row.body.fetch("slides").length)
    index
  end

  def comments(row)
    @scope.where(kind: COMMENT).where("body->>'briefing' = ?", row.id)
      .order(created_at: :desc).limit(50).map { |c| c.body.merge(id: c.id, created_at: c.created_at) }
  end

  def summary(row)
    row.slice(:id, :stream_id, :revision, :title, :created_at).merge(state: row.body["state"],
      count: row.body.fetch("slides").size, actor: row.body.fetch("actor"))
  end

  def audience(row)
    id = row.body["plan_id"]
    summary(row).merge(slides: row.body.fetch("slides").map { |s| s.except("notes") },
      source: id && decision(id))
  end

  def decision(id)
    row = @scope.where(kind: AgencyReadiness::KIND).find(id)
    snapshot = row.body.fetch("snapshot")
    { id: row.id, at: snapshot.fetch("at"), choice: row.body.fetch("choice"),
      total: snapshot.dig("counts", "total"), offline: snapshot["roster"].nil?, plans: snapshot.fetch("plans") }
  end

  def authorize_editor!
    raise Pundit::NotAuthorizedError unless @policy.publish?
  end

  def authorize_publisher!
    raise Pundit::NotAuthorizedError unless @member.role == "publisher"
  end

  def identifier(value)
    invalid unless value.is_a?(String) && AgencyHandovers::UUID.match?(value)
    value
  end

  def text(value, max, min = 1)
    invalid unless value.is_a?(String) && !value.include?("\u0000") && value.strip.length.between?(min, max)
    value.strip
  end

  def invalid
    raise WarehouseImport::Invalid, "Check the briefing title, slide content, selected decision and review confirmation."
  end
end
