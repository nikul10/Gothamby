class ApplicationController < ActionController::Base
  include Pundit::Authorization
  protect_from_forgery with: :exception
  before_action do
    response.headers["Cache-Control"] = "no-store"
    ActiveSupport::IsolatedExecutionState[:atlas_metrics] = { request_id: request.request_id, sql: 0 }
  end
  rescue_from Pundit::NotAuthorizedError, with: -> { problem("Access denied", 403) }
  rescue_from ActiveRecord::RecordNotFound, with: -> { problem("Record unavailable", 404) }
  rescue_from ActionController::InvalidAuthenticityToken, with: -> { problem("Refresh and sign in again", 401) }
  rescue_from WarehouseImport::Invalid, ActionController::ParameterMissing, with: ->(e) { problem(e.message.lines.first, 422) }

  private

  def problem(message, status)
    render json: { error: { message: message }, meta: { request_id: request.request_id } }, status: status
  end

  def authenticate
    @login = Session.where(expires_at: Time.current..).find_by(id: session[:login])
    @member = Membership.current.find_by(user_id: @login.user_id, workspace_id: session[:workspace], active: true) if @login
    problem("Please sign in", 401) unless @member
  end

  def pundit_user = @member
end
