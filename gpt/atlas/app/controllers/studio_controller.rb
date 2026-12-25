class StudioController < WorkspaceController
  TYPES = %w[dossier deck message branch comment watch alert case annotation layout clip hold].freeze

  def assignees
    authorize @workspace, :publish?
    members = Membership.current.where(workspace_id: @workspace.id, role: %w[analyst publisher]).where.not(id: @member.id)
    render json: members.order(:role, :id).map { |m| { id: m.id, label: "#{m.role.capitalize} · #{m.id.first(8)}" } }
  end

  def visuals
    authorize @workspace, :read?
    kind = params[:kind]
    raise ActiveRecord::RecordNotFound unless %w[layout annotation].include?(kind)
    render json: Artifact.where(kind: kind).order(created_at: :desc).limit(100).filter_map { |item| present(item) }
  end

  def index
    authorize @workspace, :read?
    WatchDelivery.new(@member).reconcile if policy(@workspace).import? || policy(@workspace).publish?
    records = Artifact.where(kind: TYPES).heads.order(created_at: :desc).limit(300)
    render json: records.filter_map { |item| present(item) }
  end

  def audience
    authorize @workspace, :publish?
    item = Artifact.where(kind: %w[deck dossier]).heads.find(params[:id])
    render json: Publication.audience(item)
  end

  def versions
    authorize @workspace, :read?
    records = Artifact.where(kind: TYPES, stream_id: params[:id]).order(revision: :desc).limit(50).to_a
    # Even a previously public revision carries the stream title. Require
    # access to today's head as well as each historical revision.
    head = present(records.shift) if records.any?
    return render json: [] unless head
    render json: [ head, *records.filter_map { |item| present(item) } ]
  end

  def create
    authorize @workspace, :publish?
    kind = params.require(:kind)
    write("studio.created") do
      item = case kind
      when "layout" then GraphLayout.save!(@member, title, warehouse, params.require(:positions), params[:expanded] == true, params[:viewport])
      when "case" then CaseReview.new(@member).start(title, warehouse, params[:severity])
      when "watch" then WatchDelivery.new(@member).save(title: title, minimum: params[:minimum], status: "enabled", priority: params[:priority])
      when "message", "annotation"
        record = Entity.find(params.require(:source))
        if kind == "message" && params[:attachment].present?
          attachment = attachment_preview(params[:attachment])
          raise ActiveRecord::RecordNotFound unless attachment
        end
        channel = params[:channel].presence || "Workspace"
        raise WarehouseImport::Invalid, "Unknown channel" unless %w[Workspace Dispatch Stock].include?(channel)
        Artifact.append!(@member, kind, kind == "message" ? channel : record.code,
          { attachment: attachment&.fetch(:id), text: text, source: record.id, source_revision: record.revision, point: record.location && [ record.location.x, record.location.y ] },
          finance: record.finance)
      when "dossier", "deck" then Publication.new(@member).capture(title, text, warehouse, kind)
      else raise WarehouseImport::Invalid, "Unknown artifact type"
      end
      { id: item.id }
    end
  end

  def block
    authorize @workspace, :publish?
    write("dossier.block_edited") do
      item = Artifact.where(kind: "dossier", stream_id: params[:stream]).heads.take!
      changed = Publication.new(@member).revise(item, "edit_block", {
        "block_id" => params[:block_id], "expected" => request.headers.fetch("If-Match")[1..-2], "text" => params.require(:text)
      })
      { id: changed.id }
    end
  rescue ActiveRecord::StaleObjectError
    problem("This block changed. Compare the current text with your draft.", 409)
  end

  def revise
    authorize @workspace, :publish?
    input = params.permit(:layout, :block_kind, :recipient, :comment, :days, :currency, :previous, :deviations, :version, :cost, :name, :assumptions, :option, :method, :rationale, :outcome,
      :text, :region, :scene, :warehouse, :branch, :status, :minimum).to_h
    write("studio.revised") do
      item = Artifact.where(kind: TYPES).heads.find(params[:id])
      op = params.require(:operation)
      result = case item.kind
      when "case" then CaseReview.new(@member).change(item, op, input)
      when "dossier", "deck" then Publication.new(@member).revise(item, op, input)
      when "watch"
        WatchDelivery.new(@member).save(title: item.title, minimum: item.body["minimum"], status: input["status"], previous: item)
      when "alert"
        raise Pundit::NotAuthorizedError unless item.body["epoch"] == @member.epoch && item.private_to == @member.user_id
        if op == "delegate"
          WatchDelivery.new(@member).assign(item, input["recipient"])
        else
          raise WarehouseImport::Invalid, "Invalid state" if item.body["recipient"] || item.body["status"] == "acknowledged" || !%w[assigned acknowledged].include?(input["status"])
          Artifact.append!(@member, "alert", item.title, item.body.merge("status" => input["status"]), previous: item)
        end
      when "message"
        raise Pundit::NotAuthorizedError unless item.author_id == @member.user_id
        Artifact.append!(@member, "message", item.title, item.body.merge("text" => text), previous: item)
      else raise WarehouseImport::Invalid, "Read-only item"
      end
      { id: result.id }
    end
  rescue ActiveRecord::StaleObjectError
    problem("The shared revision changed. Compare the two versions before merging.", 409)
  end

  private

  def present(item)
    body = item.body.except("baseline")
    if body["attachment"]
      body["preview"] = attachment_preview(body["attachment"])
      return unless body["preview"]
    end
    return if %w[deck dossier].include?(item.kind) && !policy(@workspace).publish? && body["state"] != "published"
    if %w[comment branch].include?(item.kind)
      parent = Artifact.where(kind: %w[deck dossier], stream_id: body["stream"]).find_by(id: body["parent"])
      return unless parent && Publication.visible_sources?(parent)
      return unless policy(@workspace).publish? || parent.body["state"] == "published"
    end
    return if item.kind == "alert" && body["epoch"] != @member.epoch
    ids = [ body["source"], *body.fetch("positions", []).pluck("id"), *body.fetch("scenes", []).map { |s| s.dig("record", "id") } ].compact.uniq
    return if ids.any? && Entity.where(id: ids).count != ids.size
    if item.kind == "deck" && policy(@workspace).publish?
      notes = Publication.notes(@member, item).pluck(:body).index_by { |note| note.fetch("scene") }
      body["notes"] = notes.slice(*body.fetch("scenes").pluck("id")).transform_values { |note| note["text"] }
    end
    item.snapshot.merge("body" => body)
  end

  # Resolve the exact approved revision again for every reader, including
  # history. A new draft or a restricted source withdraws the old preview.
  def attachment_preview(id)
    item = Artifact.where(kind: %w[report deck dossier], finance: false).heads.find_by(id: id)
    return unless item
    if item.kind == "report"
      rows = item.body.fetch("rows")
      return unless Entity.where(id: rows.pluck("id"), finance: false).count == rows.size
      summary = "#{rows.size} warehouses · #{rows.sum { |row| row.fetch("cartons") }} cartons"
    else
      return unless item.body["state"] == "published" && Publication.audience(item)[:ready]
      summary = item.body.fetch("text").truncate(180)
    end
    { id: item.id, kind: item.kind, title: item.title, revision: item.revision, summary: summary }
  end

  def text = params.require(:text).to_s.strip.first(8000)
  def title = params.require(:title).to_s.strip.first(90)
  def warehouse = Entity.where(kind: "warehouse", group_primary_id: nil).find(params.require(:source))
end
