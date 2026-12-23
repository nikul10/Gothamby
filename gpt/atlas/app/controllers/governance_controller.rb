class GovernanceController < WorkspaceController
  def access
    authorize @workspace, :administer?
    members = Membership.where(workspace: @workspace).includes(:user).map do |member|
      member.slice(:id, :role, :active, :denied, :finance, :can_export, :expires_at, :epoch)
        .merge(email: member.user.email, effective: member.permitted?, self: member == @member)
    end
    render json: { members: members, watermark: @workspace.watermark }
  end

  def grant
    authorize @workspace, :administer?
    write("policy.changed") do
      target = Membership.where(workspace: @workspace).find(params[:id])
      raise Pundit::NotAuthorizedError if target.user_id == @member.user_id || target.role == "administrator"
      changes = params.require(:grant).permit(:active, :denied, :finance, :can_export, :expires_at).to_h
      raise WarehouseImport::Invalid, "Invalid grant" unless changes.except("expires_at").values.all? { |v| [ true, false ].include?(v) }
      if changes["expires_at"].present?
        changes["expires_at"] = Time.iso8601(changes["expires_at"])
      end
      Membership.connection.execute("SELECT set_config('atlas.manage', 'yes', true)")
      target.update!(**changes, epoch: target.epoch + 1)
      { id: target.id }
    end
  rescue ArgumentError
    problem("Invalid expiry", 422)
  end

  def preview
    authorize @workspace, :review?
    render json: proposal
  end

  def publish
    authorize @workspace, :review?
    write("schema.published") do
      previous = Artifact.where(kind: "schema").order(watermark: :desc).first
      item = Artifact.append!(@member, "schema", "Catalog", proposal.fetch(:schema), previous: previous)
      { id: item.id }
    end
  end

  def history
    authorize @workspace, :read?
    render json: Artifact.where(kind: "schema").order(watermark: :desc).limit(50).map(&:snapshot)
  end

  private

  def proposal
    Catalog.preview(type: params.require(:type), key: params.require(:key),
      data_type: params.require(:data_type), target: params[:target])
  end
end
