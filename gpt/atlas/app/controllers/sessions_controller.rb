class SessionsController < ApplicationController
  # Only the polling route is read-only. Create and switch also render show.
  before_action(only: :show) { request.session_options[:skip] = true }
  before_action :authenticate, except: %i[create recover activate]
  rate_limit to: 15, within: 1.minute, only: %i[create recover activate], with: -> { problem("Please wait before trying again", 429) }

  def recover
    member = User.find_by(email: params[:email].to_s.strip.downcase)&.memberships&.current&.first
    AccessCode.issue!(email: member.user.email, workspace: member.workspace) if member
    render json: { message: "If eligible, a single-use code is available in the private local mail preview." }
  end

  def activate
    AccessCode.redeem!(email: params[:email], token: params[:token], password: params[:password])
    reset_session
    head :no_content
  rescue ActiveRecord::RecordNotFound
    problem("Invalid or expired code", 422)
  end

  def create
    user = User.authenticate_by(email: params[:email].to_s.downcase.strip, password: params[:password].to_s)
    portal = params.fetch(:portal, "Logistics")
    @member = user&.memberships&.current&.includes(workspace: :tenant)&.joins(:workspace)
      &.order(Arel.sql("workspaces.name DESC"))&.detect { |membership| membership.workspace.portal == portal }
    return problem("Check email and password", 401) unless @member
    Session.where(id: session[:login]).delete_all if session[:login]
    reset_session
    session[:login] = Session.create!(user_id: user.id, expires_at: 8.hours.from_now).id
    session[:workspace] = @member.workspace_id
    show
  end

  def show
    spaces = @member.user.memberships.current.includes(workspace: :tenant).map do |membership|
      ws = membership.workspace
      { id: ws.id, name: ws.name, tenant: ws.tenant.name, portal: ws.portal }
    end
    render json: { role: @member.role, epoch: @member.epoch, user_id: @member.user_id, can_export: @member.can_export?, email: @member.user.email, workspace: @member.workspace_id,
      workspaces: spaces, csrf: form_authenticity_token }
  end

  def switch
    @member = @member.user.memberships.current.find_by!(workspace_id: params.require(:workspace))
    session[:workspace] = @member.workspace_id
    show
  end

  def destroy
    @login.destroy!
    reset_session
    head :no_content
  end
end
