class RecordsController < ApplicationController
  before_action :authenticate
  around_action :in_workspace

  def catalog
    authorize @workspace, :read?
    render json: { types: %w[warehouse shipment invoice], fields: WarehouseImport::FIELDS }
  end

  def index
    authorize @workspace, :read?
    records = Entity.order(:code).limit(1001).to_a
    visible = records.first(1000)
    ids = visible.map(&:id).to_set
    links = RecordView.graph.select { |l| ids.include?(l["origin_id"]) && ids.include?(l["target_id"]) }
    render json: { objects: visible.map { |e| RecordView.summary(e) }, links: links,
      partial: records.size > 1000, watermark: @workspace.watermark,
      filters: Artifact.where(kind: "filter", author_id: @member.user_id).order(created_at: :desc).limit(50).map { |f| f.slice(:id, :title, :body) },
      reports: Artifact.where(kind: "report").order(created_at: :desc).limit(50).map { |r| r.slice(:id, :title, :created_at, :watermark) } }
  end

  def show
    authorize @workspace, :read?
    record = Entity.find(params[:id])
    history = record.stock_counts.order(revision: :desc).limit(100).map do |count|
      count.slice(:id, :cartons, :reason, :effective_on, :created_at, :revision, :actor_id)
    end
    render json: { object: RecordView.summary(record), history: history, evidence: RecordView.evidence(record) }
  end

  def correct
    authorize @workspace, :review?
    write("stock.corrected") do
      record = Entity.where(kind: "warehouse").find(params[:id])
      record.correct!(cartons: params.require(:cartons), reason: params.require(:reason),
        effective_on: params.require(:effective_on), actor: @member.user)
      { id: record.id, revision: record.revision }
    end
  rescue ActiveRecord::RecordInvalid
    problem("Use a nonnegative whole count, a valid date through today and a reason", 422)
  end

  def fixture
    authorize @workspace, :import?
    render json: { csv: params[:extra] ? Fixture.csv(21..21) : Fixture.csv(remap: true) }
  end

  def preview
    authorize @workspace, :import?
    render json: importer.preview
  end

  def import
    authorize @workspace, :import?
    write("batch.published") do
      receipt = importer.publish
      if @workspace.name == "Sandbox" && input == Fixture.csv(remap: true) && receipt[:added] == 20
        Fixture.link_shipment(@workspace)
      end
      receipt
    end
  end

  def save_filter
    authorize @workspace, :publish?
    write("collection.saved") do
      filter = params.require(:filter).permit(:search, :region, :minimum).to_h
      unless filter.values.all? { |v| v.is_a?(String) && v.size <= 128 } && filter["minimum"].to_s.match?(/\A\d{0,10}\z/)
        raise WarehouseImport::Invalid, "Check search, region and minimum stock"
      end
      saved = Artifact.create!(**@workspace.scope_ids, title: params.require(:title).to_s.strip.first(90),
        author_id: @member.user_id, kind: "filter", watermark: @workspace.watermark, body: filter)
      { id: saved.id }
    end
  end

  def publish
    authorize @workspace, :publish?
    write("report.published") do
      ids = params.require(:ids)
      raise WarehouseImport::Invalid, "Select up to 1,000 warehouses" unless ids.is_a?(Array) && ids.size.between?(1, 1000)
      rows = Entity.where(kind: "warehouse", id: ids).order(:code).map { |e| RecordView.summary(e) }
      raise ActiveRecord::RecordNotFound unless rows.size == ids.size
      report = Artifact.create!(**@workspace.scope_ids, title: params.require(:title).to_s.strip.first(90),
        author_id: @member.user_id, kind: "report", watermark: @workspace.watermark, body: { rows: rows })
      { id: report.id }
    end
  end

  def report
    authorize @workspace, :read?
    record = Artifact.where(kind: "report").find(params[:id])
    ids = record.body.fetch("rows").pluck("id")
    raise Pundit::NotAuthorizedError unless Entity.where(id: ids).count == ids.size
    if request.format.pdf?
      authorize @workspace, :publish?
      send_data ReportPdf.render(record), filename: "atlas-#{record.id}.pdf", type: "application/pdf"
    else
      render json: record.slice(:id, :title, :created_at, :watermark, :body)
    end
  end

  def audit
    authorize @workspace, :audit?
    render json: Event.order(created_at: :desc).limit(100).map { |e| e.slice(:id, :action, :watermark, :created_at) }
  end

  private

  def in_workspace
    @member.within do |ws|
      @workspace = ws
      if request.headers["X-Workspace"] != ws.id
        problem("Workspace changed. Reload this page.", 409)
      else
        yield
      end
    end
  end

  def input
    source = params.require(:csv)
    raise WarehouseImport::Invalid, "Expected CSV text" unless source.is_a?(String)
    source
  end

  def importer
    columns = params.fetch(:mapping, {})
    raise WarehouseImport::Invalid, "Expected field mapping" unless columns.is_a?(ActionController::Parameters)
    mapping = columns.permit(*WarehouseImport::FIELDS).to_h
    WarehouseImport.new(@workspace, input, mapping)
  end

  def write(action)
    key = request.headers["Idempotency-Key"]
    return problem("Missing command key", 428) unless key&.match?(/\A[\w-]{1,100}\z/)
    @workspace.lock!
    identity = @workspace.scope_ids.merge(actor_id: @member.user_id, command: "#{request.path}:#{key}")
    digest = Digest::SHA256.hexdigest(request.raw_post)
    if (previous = Event.find_by(**identity))
      return problem("Command already used", 409) if previous.fingerprint != digest
      return render json: { id: previous.resource_id, replay: true }
    end
    return problem("Missing revision", 428) unless request.headers["If-Match"]
    return problem("Data changed. Reload and review.", 409) unless request.headers["If-Match"] == %("#{@workspace.watermark}")
    result = yield
    # A new HTTP command can refer to a batch that was already published.
    return render json: result if action == "batch.published" && result[:added].zero?
    @workspace.increment!(:watermark)
    Event.create!(**identity, action: action, resource_id: result[:id], fingerprint: digest, watermark: @workspace.watermark)
    render json: result, status: :created
  end
end
