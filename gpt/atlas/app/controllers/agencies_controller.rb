class AgenciesController < WorkspaceController
  def discover
    authorize @workspace, :read?
    render json: AgencyDiscovery.new(@member).call(params)
  end

  def source
    authorize @workspace, :read?
    render json: AgencyLibrary.new(@member).source(params[:id])
  end

  def document
    authorize @workspace, :publish?
    write("agency.document_added") { { id: AgencyLibrary.new(@member).save(params).id } }
  end

  def index
    authorize @workspace, :read?
    render json: AgencyRegister.new(@member).overview
  end

  def desk_times
    authorize @workspace, :read?
    render json: AgencyInsights.new(@member).desk_times
  end

  def custody
    authorize @workspace, :read?
    render json: AgencyInsights.new(@member).custody(params[:id], params)
  end

  def briefing
    authorize @workspace, :read?
    render json: ShiftBrief.new(@member).call(params)
  end

  def reminder
    authorize @workspace, :export?
    @workspace.lock!
    item = AgencyRegister.new(@member).calendar_record(params[:id])
    data = AgencyFollowUp.new(@member).calendar(item)
    record_release!("calendar", item)
    send_data data, filename: "atlas-follow-up.ics", type: "text/calendar; charset=utf-8", disposition: "attachment"
  end

  def history
    authorize @workspace, :read?
    render json: AgencyRegister.new(@member).history(params[:id])
  end

  def create
    authorize @workspace, :publish?
    write("agency.registered") { { id: AgencyRegister.new(@member).create(params).id } }
  end

  def update_record
    authorize @workspace, :publish?
    write("agency.revised") { { id: AgencyRegister.new(@member).change(params[:id], params).id } }
  end
end
