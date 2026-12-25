class AgenciesController < WorkspaceController
  def index
    authorize @workspace, :read?
    render json: AgencyRegister.new(@member).overview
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
