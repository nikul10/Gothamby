class ReviewsController < WorkspaceController
  def patterns
    authorize @workspace, :read?
    options = GraphPattern.options(@member)
    keys = options.pluck(:key)
    patterns = Artifact.where(kind: "pattern", private_to: @member.user_id).order(created_at: :desc).limit(50)
    visible = patterns.filter_map do |entry|
      next unless (entry.body.fetch("steps") - keys).empty?
      next if entry.body["root"] && !Entity.exists?(id: entry.body["root"])
      entry.slice(:id, :title, :body)
    end
    render json: { options: options, patterns: visible }
  end

  def run_pattern
    authorize @workspace, :read?
    render json: GraphPattern.new(@member, params.require(:steps), params[:code]).run
  end

  def save_pattern
    authorize @workspace, :publish?
    write("pattern.saved") do
      item = GraphPattern.new(@member, params.require(:steps), params[:code]).save!(params.require(:title))
      { id: item.id }
    end
  end

  def explore
    authorize @workspace, :read?
    ApplicationRecord.connection.execute("SET LOCAL statement_timeout = '5s'")
    result = Exploration.new(@member, params).call
    result.merge!(RecordView.neighborhood(result[:rows].pluck("id"))) if params[:include_links] == true
    render json: result
  end

  def matches
    authorize @workspace, :review?
    groups = Artifact.where(kind: "resolution").heads.order(created_at: :desc).limit(100)
    render json: { groups: groups.map(&:snapshot), candidates: ::Resolution.new(@member).candidates,
      members: Entity.where(kind: "warehouse").order(:code).limit(1000).map { |r| RecordView.summary(r).merge(group: r.group_primary_id) } }
  end

  def decide
    authorize @workspace, :review?
    write("resolution.reviewed") do
      raise WarehouseImport::Invalid, "Choose approve or reject" unless %w[approve reject].include?(params[:decision])
      item = ::Resolution.new(@member).decide(params.require(:primary), params.require(:secondary),
        params.require(:reason).to_s.first(500), params[:decision] == "approve")
      { id: item.id }
    end
  end

  def revise
    authorize @workspace, :review?
    write("resolution.revised") do
      item = ::Resolution.new(@member).revise(params[:id], note: params[:note].presence&.to_s&.first(500), assignment: params[:assignment])
      { id: item.id }
    end
  end
end
