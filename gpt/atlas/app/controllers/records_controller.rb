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
      reports: Artifact.where(kind: "report").order(created_at: :desc).limit(50).map { |r| r.slice(:id, :title, :created_at, :watermark) } }
  end

  def show
    authorize @workspace, :read?
    record = Entity.find(params[:id])
    render json: { object: RecordView.summary(record), evidence: RecordView.evidence(record) }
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

  def input = params.require(:csv)
  def importer
    mapping = params.fetch(:mapping, {}).permit(*WarehouseImport::FIELDS).to_h
    WarehouseImport.new(@workspace, input, mapping)
  end

  def write(action)
    key = request.headers["Idempotency-Key"]
    return problem("Missing command key", 428) unless key&.match?(/\A[\w-]{1,100}\z/)
    @workspace.lock!
    identity = @workspace.scope_ids.merge(actor_id: @member.user_id, command: "#{action}:#{key}")
    digest = Digest::SHA256.hexdigest(request.raw_post)
    if (previous = Event.find_by(**identity))
      return problem("Command already used", 409) if previous.fingerprint != digest
      return render json: { id: previous.resource_id, replay: true }
    end
    return problem("Missing revision", 428) unless request.headers["If-Match"]
    return problem("Data changed. Reload and review.", 409) unless request.headers["If-Match"] == %("#{@workspace.watermark}")
    result = yield
    @workspace.increment!(:watermark)
    Event.create!(**identity, action: action, resource_id: result[:id], fingerprint: digest, watermark: @workspace.watermark)
    render json: result, status: :created
  end
end
