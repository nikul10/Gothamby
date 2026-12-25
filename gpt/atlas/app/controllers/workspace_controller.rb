class WorkspaceController < ApplicationController
  # Data requests never change the login or workspace. A late poll must not
  # reissue its old cookie after a concurrent workspace switch or sign-out.
  before_action { request.session_options[:skip] = true }
  before_action :authenticate
  around_action :in_workspace

  private

  def in_workspace
    @member.within do |ws|
      @workspace = ws
      response.set_header("X-Access-Epoch", @member.epoch.to_s)
      if ws.portal != "Logistics" && !agency_endpoint?
        raise Pundit::NotAuthorizedError
      elsif request.headers["X-Workspace"] != ws.id
        problem("Workspace changed. Reload this page.", 409)
      elsif request.headers["X-Access-Epoch"].present? && request.headers["X-Access-Epoch"] != @member.epoch.to_s
        problem("Permissions changed. Refresh the workspace.", 409)
      else
        yield
      end
    end
  end

  def agency_endpoint?
    case controller_name
    when "agencies" then true
    when "governance" then %w[access grant invite operations retain retry_failed].include?(action_name)
    when "records" then action_name == "audit"
    else false
    end
  end

  def record_release!(format, artifact)
    raise Pundit::NotAuthorizedError unless Session.where(id: @login.id, expires_at: Time.current..).exists? &&
      WorkspacePolicy.new(@member.reload, @workspace).export?
    Event.create!(**@workspace.scope_ids, actor_id: @member.user_id, action: "export.#{format}",
      resource_id: artifact.id, watermark: @workspace.watermark)
  end

  def write(action)
    key = request.headers["Idempotency-Key"]
    return problem("Missing command key", 428) unless key&.match?(/\A[\w-]{1,100}\z/)
    @workspace.lock!
    original = @member.epoch
    raise Pundit::NotAuthorizedError unless @member.reload.permitted? && @member.epoch == original
    identity = @workspace.scope_ids.merge(actor_id: @member.user_id, command: "#{request.path}:#{key}")
    digest = Digest::SHA256.hexdigest(request.raw_post)
    if (previous = Event.find_by(**identity))
      return problem("Command already used", 409) if previous.fingerprint != digest
      return render json: { id: previous.resource_id, replay: true }
    end
    return problem("Missing revision", 428) unless request.headers["If-Match"]
    # An independent block edit compares its own opaque version against the
    # current draft under this same workspace lock. Other commands are global.
    expected = request.headers["If-Match"]
    if action == "dossier.block_edited"
      return problem("Missing block version", 428) unless expected.match?(/\A"[0-9a-f-]{36}"\z/)
    elsif expected != %("#{@workspace.watermark}")
      return problem("Data changed. Reload and review.", 409)
    end
    result = yield
    changed = result.delete(:changed)
    # A new HTTP command can refer to a batch that was already published.
    return render json: result if action == "batch.published" && result[:added].zero? && result[:corrected].to_i.zero?
    @workspace.increment!(:watermark)
    Event.create!(**identity, action: action, resource_id: result[:id], fingerprint: digest, watermark: @workspace.watermark)
    if %w[batch.published stock.corrected resolution.reviewed resolution.revised].include?(action)
      changed ||= action == "stock.corrected" ? [ result[:id] ] : [ Artifact.find(result[:id]).body.fetch("secondary") ]
      WatchDelivery.capture!(@workspace, @member.user_id, changed)
      raise ActiveJob::EnqueueError unless ReconcileJob.perform_later(@workspace.id)
    end
    if action == "import.queued"
      render json: result.merge(status_url: "/api/v1/runs"), status: :accepted
    else
      render json: result, status: :created
    end
  end
end
