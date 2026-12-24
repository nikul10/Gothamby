class GovernanceController < WorkspaceController
  def invite
    authorize @workspace, :administer?
    write("invitation.created") do
      invitation = AccessCode.issue!(workspace: @workspace, email: params.require(:email), role: params.require(:role))
      { id: invitation.id }
    end
  end

  def review_retention
    authorize @workspace, :review?
    render json: RetentionReview.new(@member).call(params[:id])
  end

  def retain
    authorize @workspace, :administer?
    write("retention.changed") do
      days = params[:days].to_i
      raise WarehouseImport::Invalid, "Use 1 to 3650 days" unless days.between?(1, 3650)
      @workspace.update!(legal_hold: params[:hold] == true, retain_days: days)
      { id: @workspace.id }
    end
  end

  def operations
    authorize @workspace, :administer?
    source = Rails.root.join("tmp", "restore.json")
    inventory = ApplicationRecord.connection.select_all("SELECT * FROM public.atlas_retention_preview()")
    render json: { inventory: inventory.to_a, hold: @workspace.legal_hold, days: @workspace.retain_days,
      cutoff: @workspace.retain_days.days.ago.to_date, failed: failed_jobs.count,
      restore: source.exist? ? JSON.parse(source.read).slice("completed", "elapsed_seconds") : nil,
      worker: SolidQueue::Process.where(kind: "Worker").maximum(:last_heartbeat_at) }
  end

  def retry_failed
    authorize @workspace, :administer?
    write("operations.retry") do
      failed_jobs.limit(10).each(&:retry)
      { id: @workspace.id }
    end
  end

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

  def failed_jobs
    jobs = SolidQueue::Job.where(class_name: "ReconcileJob").where("arguments::jsonb->'arguments'->>0 = ?", @workspace.id)
    SolidQueue::FailedExecution.where(job_id: jobs.select(:id))
  end

  def proposal
    Catalog.preview(type: params.require(:type), key: params.require(:key),
      data_type: params.require(:data_type), target: params[:target], unit: params[:unit],
      sensitivity: params[:sensitivity], cardinality: params[:cardinality])
  end
end
