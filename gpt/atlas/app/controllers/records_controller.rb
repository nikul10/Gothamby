class RecordsController < WorkspaceController
  def briefing
    authorize @workspace, :read?
    render json: Briefing.new(@member).call
  end

  def catalog
    authorize @workspace, :read?
    render json: Catalog.current
  end

  def index
    authorize @workspace, :read?
    records = Entity.where(group_primary_id: nil).order(:code).limit(1001).to_a
    visible = records.first(1000)
    links = RecordView.graph(visible.map(&:id))
    render json: { objects: visible.map { |e| RecordView.summary(e) }, links: links,
      partial: records.size > 1000, watermark: @workspace.watermark,
      filters: Artifact.where(kind: "filter", author_id: @member.user_id).order(created_at: :desc).limit(50).map { |f| f.slice(:id, :title, :body) },
      reports: report_index }
  end

  def expand
    authorize @workspace, :read?
    ApplicationRecord.connection.execute("SET LOCAL statement_timeout = '5s'")
    origin = Entity.find(params[:id])
    edges = Link.where(origin_id: origin.id, target_id: Entity.select(:id)).order(:target_id).limit(501).to_a
    visible = edges.first(500)
    targets = Entity.where(id: visible.pluck(:target_id))
    render json: { partial: edges.size > 500, links: visible.map { |l| l.slice(:origin_id, :target_id, :kind) },
      objects: targets.map { |row| RecordView.summary(row) } }
  end

  def show
    authorize @workspace, :read?
    record = Entity.find(params[:id])
    history = record.stock_counts.order(revision: :desc).limit(100).map do |count|
      count.slice(:id, :cartons, :reason, :effective_on, :created_at, :revision, :actor_id)
    end
    render json: { object: RecordView.summary(record), history: history, assertions: StockEvidence.visible(record), evidence: RecordView.evidence(record) }
  end

  def fields
    authorize @workspace, :read?
    render json: CatalogField.new(@member, Entity.find(params[:id])).list
  end

  def record_field
    authorize @workspace, :review?
    write("field.recorded") do
      record = Entity.find(params[:id])
      value = CatalogField.new(@member, record).record!(params.require(:key), params.require(:value), params.require(:reason))
      { id: value.id }
    end
  end

  def historical_count
    authorize @workspace, :read?
    record = Entity.where(kind: "warehouse").find(params[:id])
    effective, known = %i[effective known].map do |key|
      input = params.require(key)
      raise ArgumentError unless input.is_a?(String) && input.match?(/\A\d{4}-\d{2}-\d{2}\z/)
      Date.iso8601(input)
    end
    raise ArgumentError if effective > known || known > Time.now.utc.to_date
    cutoff = Time.utc(known.year, known.month, known.day).end_of_day
    render json: { effective: effective, known: known,
      then: record.stock_counts.at(effective: effective, known: cutoff)&.slice(:cartons, :revision, :effective_on, :created_at, :reason),
      now: record.stock_counts.at(effective: effective, known: Time.current)&.slice(:cartons, :revision, :effective_on, :created_at, :reason) }
  rescue ArgumentError
    problem("Use valid dates with the effective date on or before the knowledge date, through today", 422)
  end

  def assertion
    authorize @workspace, :import?
    write("assertion.recorded") do
      row = Entity.where(kind: "warehouse").find(params[:id])
      item = StockEvidence.record(@member, row, params)
      { id: item.id }
    end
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

  def validate_rows
    authorize @workspace, :import?
    authorize @workspace, :review? if params[:replace_stock]
    render json: importer.validate_rows(replace: params[:replace_stock] == true)
  end

  def mappings
    authorize @workspace, :import?
    render json: Artifact.where(kind: "mapping", private_to: @member.user_id).order(created_at: :desc)
      .limit(100).map { |item| item.slice(:id, :title, :revision, :body) }
  end

  def save_mapping
    authorize @workspace, :import?
    write("mapping.saved") do
      name = params.require(:title)
      raise WarehouseImport::Invalid, "Give this mapping a name" unless name.is_a?(String) && name.strip.size.between?(1, 80)
      previous = Artifact.where(kind: "mapping", private_to: @member.user_id, title: name.strip).order(revision: :desc).first
      spec = importer.mapping_spec
      saved = Artifact.append!(@member, "mapping", name.strip, spec, personal: true, previous: previous)
      { id: saved.id, revision: saved.revision }
    end
  end

  def runs
    authorize @workspace, :import?
    render json: { watermark: @workspace.watermark, runs: ImportRun.order(created_at: :desc).limit(10)
      .select(:id, :status, :created_at, :failure, :receipt) }
  end

  def stage
    authorize @workspace, :import?
    write("import.queued") do
      importer.preview
      payload = params.permit(:csv, :file, :format_name, mapping: WarehouseImport::FIELDS).to_h
      run = ImportRun.stage!(@member, payload)
      run.enqueue!(@member)
      { id: run.id }
    end
  end

  def resume
    authorize @workspace, :import?
    operation = params.require(:operation)
    raise WarehouseImport::Invalid, "Unknown operation" unless %w[retry cancel].include?(operation)
    write("import.#{operation}") do
      run = ImportRun.lock.where(status: %w[queued rejected]).find(params[:id])
      if operation == "cancel"
        run.update!(status: "cancelled", payload: {})
      else
        run.update!(status: "queued", failure: nil)
        run.enqueue!(@member)
      end
      { id: run.id }
    end
  end

  def import
    authorize @workspace, :import?
    write("batch.published") do
      changed = []
      receipt = if params[:replace_stock]
        authorize @workspace, :review?
        importer.publish(reviewer: @member, reason: params[:reason], changed: changed)
      else
        importer.publish(changed: changed)
      end
      if @workspace.name == "Sandbox" && !params[:file] && input == Fixture.csv(remap: true) && receipt[:added] == 20
        Fixture.link_shipment(@workspace)
      end
      receipt.merge(changed: changed)
    end
  end

  def collection
    authorize @workspace, :read?
    render json: Artifact.where(kind: "filter").find(params[:id]).slice(:id, :title, :body)
  end

  def save_filter
    authorize @workspace, :publish?
    write("collection.saved") do
      filter = params.require(:filter).permit(:search, :region, :minimum).to_h
      unless filter.values.all? { |v| v.is_a?(String) && v.size <= 128 } && filter["minimum"].to_s.match?(/\A\d{0,10}\z/)
        raise WarehouseImport::Invalid, "Check search, region and minimum stock"
      end
      saved = Artifact.create!(**@workspace.scope_ids, title: params.require(:title).to_s.strip.first(90),
        author_id: @member.user_id, private_to: params[:shared] == true ? nil : @member.user_id, kind: "filter", watermark: @workspace.watermark, body: filter)
      { id: saved.id }
    end
  end

  def publish
    authorize @workspace, :publish?
    write("report.submitted") do
      ids = params.require(:ids)
      raise WarehouseImport::Invalid, "Select up to 1,000 warehouses" unless ids.is_a?(Array) && ids.size.between?(1, 1000)
      rows = Entity.where(kind: "warehouse", group_primary_id: nil, id: ids, finance: false).order(:code).map { |e| RecordView.summary(e) }
      raise ActiveRecord::RecordNotFound unless rows.size == ids.size
      report = Artifact.create!(**@workspace.scope_ids, title: params.require(:title).to_s.strip.first(90),
        author_id: @member.user_id, kind: "report_review", watermark: @workspace.watermark, body: { rows: rows })
      { id: report.id }
    end
  end

  def approve
    authorize @workspace, :publish?
    raise Pundit::NotAuthorizedError unless @member.role == "publisher"
    write("report.published") do
      review = pending_reports.find(params[:id])
      raise Pundit::NotAuthorizedError if review.author_id == @member.user_id
      check_rows!(review)
      report = Artifact.append!(@member, "report", review.title,
        review.body.merge("review_id" => review.id, "captured_at" => review.created_at, "captured_at_revision" => review.watermark))
      { id: report.id }
    end
  end

  def report
    authorize @workspace, :read?
    record = Artifact.where(kind: "report").find_by(id: params[:id]) || pending_reports.find(params[:id])
    ids = check_rows!(record)
    review = record.kind == "report_review"
    if request.format.pdf?
      raise Pundit::NotAuthorizedError if review
      authorize @workspace, :export?
      pdf = ReportPdf.render(record)
      authorize_after_render!(ids)
      record_release!("pdf", record)
      send_data pdf, filename: "atlas-#{record.id}.pdf", type: "application/pdf"
    else
      render json: record.slice(:id, :title, :created_at, :watermark, :body).merge(
        pending: review, approvable: review && @member.role == "publisher" && record.author_id != @member.user_id)
    end
  end

  def export
    authorize @workspace, :export?
    artifact = Artifact.where(kind: %w[report deck dossier], finance: false).heads.find(params[:id])
    unless artifact.kind == "report" || artifact.body["state"] == "published"
      raise Pundit::NotAuthorizedError
    end
    rows = artifact.kind == "report" ? artifact.body.fetch("rows") : [ artifact.body.fetch("snapshot") ]
    scenes = artifact.body.fetch("scenes", [])
    ids = (rows.pluck("id") + scenes.map { |s| s.dig("record", "id") }).uniq
    authorize_after_render!(ids)
    html = render_to_string(template: "exports/publication", layout: false, formats: [ :html ],
      locals: { artifact: artifact, rows: rows, scenes: scenes })
    authorize_after_render!(ids)
    raise Pundit::NotAuthorizedError unless Artifact.where(stream_id: artifact.stream_id).heads.exists?(id: artifact.id)
    record_release!("html", artifact)
    send_data html, filename: "atlas-#{artifact.id}.html", type: "text/html; charset=utf-8", disposition: "attachment"
  end

  def audit
    authorize @workspace, :audit?
    actor = params[:actor].to_s.strip.downcase
    raise ArgumentError if actor.present? && !actor.match?(/\A[0-9a-f]{8}\z/)
    scope = Event.order(created_at: :desc, id: :desc)
    scope = scope.where("left(actor_id::text, 8) = ?", actor) if actor.present?
    scope = scope.where(action: params[:action_name].to_s) if params[:action_name].present?
    scope = scope.where(created_at: Date.iso8601(params[:from]).beginning_of_day..) if params[:from].present?
    scope = scope.where(created_at: ..Date.iso8601(params[:to]).end_of_day) if params[:to].present?
    if params[:before].present?
      anchor = Event.find(params[:before])
      scope = scope.where("(created_at,id) < (?,?)", anchor.created_at, anchor.id)
    end
    page = scope.limit(51).to_a
    rows = page.first(50).map do |e|
      row = e.slice(:id, :action, :watermark, :created_at).merge(actor: e.actor_id.first(8))
      row[:release] = e.resource_id&.first(8) if e.action.start_with?("export.")
      row
    end
    Event.create!(**@workspace.scope_ids, actor_id: @member.user_id, action: "audit.viewed", watermark: @workspace.watermark)
    render json: { rows: rows, more: page.size > 50 }
  rescue ArgumentError, TypeError
    problem("Use a valid actor code and calendar dates", 422)
  end

  private

  def pending_reports
    return Artifact.none unless policy(@workspace).publish?
    scope = Artifact.where(kind: "report_review").where(<<~SQL)
      NOT EXISTS (SELECT 1 FROM artifacts published WHERE published.kind = 'report'
        AND published.body->>'review_id' = artifacts.id::text)
    SQL
    @member.role == "publisher" ? scope : scope.where(author_id: @member.user_id)
  end

  def report_index
    [ pending_reports, Artifact.where(kind: "report") ].flat_map do |scope|
      # An inaccessible dependency also hides the title. Check on the server
      # in one query per list without loading frozen rows into Rails.
      visible = scope.where(<<~SQL)
        NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(artifacts.body->'rows') AS r
          WHERE NOT EXISTS (
            SELECT 1 FROM entities e WHERE e.id = (r->>'id')::uuid AND NOT e.finance
          )
        )
      SQL
      visible.select(:id, :kind, :title, :created_at, :watermark).order(created_at: :desc).limit(50).map do |item|
        item.slice(:id, :title, :created_at, :watermark).merge(pending: item.kind == "report_review")
      end
    end
  end

  def check_rows!(record)
    ids = record.body.fetch("rows").pluck("id")
    raise Pundit::NotAuthorizedError unless Entity.where(id: ids, finance: false).count == ids.size
    ids
  end

  def authorize_after_render!(ids)
    raise Pundit::NotAuthorizedError unless Session.where(id: @login.id, expires_at: Time.current..).exists? &&
      WorkspacePolicy.new(@member.reload, @workspace).export? && Entity.where(id: ids, finance: false).count == ids.size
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
    file = InputFile.new(params[:file], params[:format_name]) if params[:file]
    WarehouseImport.new(@workspace, file ? file.csv : input, mapping, file: file)
  end
end
