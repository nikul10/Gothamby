class ResourcesController < WorkspaceController
  def lookup
    authorize @workspace, :read?
    render json: LocalResearch.new(@member).search(params.require(:term), offline: params[:offline] == true)
  end

  def offline
    authorize @workspace, :export?
    research = LocalResearch.new(@member)
    device = params.require(:device)
    if params[:token].present?
      render json: research.reconcile(params[:token], device)
    else
      render json: { token: research.package(device) }
    end
  end

  def segment
    authorize @workspace, :publish?
    write("media.annotated") do
      item = MediaSample.segment(@member, Entity.find(params.require(:source)), params)
      { id: item.id }
    end
  end

  def media
    authorize @workspace, :read?
    if params[:id]
      authorize @workspace, :export?
      file = MediaSample.derivative(Artifact.where(kind: "clip").find(params[:id]))
    else
      file = MediaSample.original
    end
    raise ActiveRecord::RecordNotFound unless file.file?
    size = file.size
    response.set_header("Accept-Ranges", "bytes")
    range = request.headers["Range"]
    if range
      spans = Rack::Utils.get_byte_ranges(range, size)
      unless spans&.size == 1
        response.set_header("Content-Range", "bytes */#{size}")
        return head :range_not_satisfiable
      end
      span = spans.first
      response.set_header("Content-Range", "bytes #{span.begin}-#{span.end}/#{size}")
    end
    send_data file.binread(span&.size || size, span&.begin || 0), filename: file.basename.to_s,
      type: "video/mp4", disposition: params[:id] ? "attachment" : "inline", status: range ? 206 : 200
  end
end
