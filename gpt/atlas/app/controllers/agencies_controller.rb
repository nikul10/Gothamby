class AgenciesController < WorkspaceController
  def relief_preview
    authorize @workspace, :read?
    render json: ReliefExercise.new(@member).preview(params)
  end

  def relief_history
    authorize @workspace, :read?
    render json: ReliefExercise.new(@member).history
  end

  def relief_exercise
    authorize @workspace, :read?
    render json: ReliefExercise.new(@member).read(params[:id])
  end

  def save_relief
    authorize @workspace, :publish?
    write("agency.relief_saved") { { id: ReliefExercise.new(@member).save(params).id } }
  end

  def action_metrics
    authorize @workspace, :publish?
    render json: AfterActionReview.new(@member).report(params)
  end

  def action_reports
    authorize @workspace, :publish?
    render json: AfterActionReview.new(@member).history
  end

  def save_action_report
    authorize @workspace, :publish?
    write("agency.after_action_saved") { { id: AfterActionReview.new(@member).save(params).id } }
  end

  def briefing_actions
    authorize @workspace, :publish?
    render json: BriefingActions.new(@member).list(params)
  end

  def briefing_action
    authorize @workspace, :publish?
    render json: BriefingActions.new(@member).detail(params[:id])
  end

  def assign_action
    authorize @workspace, :publish?
    write("agency.action_assigned") { { id: BriefingActions.new(@member).create(params).id } }
  end

  def change_action
    authorize @workspace, :publish?
    write("agency.action_changed") { { id: BriefingActions.new(@member).change(params[:id], params).id } }
  end

  def briefings
    authorize @workspace, :read?
    render json: AgencyBriefings.new(@member).list
  end

  def briefing_library
    authorize @workspace, :read?
    render json: AgencyBriefings.new(@member).library(params)
  end

  def show_briefing
    authorize @workspace, :read?
    render json: AgencyBriefings.new(@member).detail(params[:id])
  end

  def save_briefing
    authorize @workspace, :publish?
    write("agency.briefing_saved") { { id: AgencyBriefings.new(@member).draft(params).id } }
  end

  def publish_briefing
    authorize @workspace, :publish?
    write("agency.briefing_published") { { id: AgencyBriefings.new(@member).publish(params[:id], params).id } }
  end

  def comment_briefing
    authorize @workspace, :publish?
    write("agency.briefing_commented") { { id: AgencyBriefings.new(@member).comment(params[:id], params).id } }
  end

  def briefing_stage
    authorize @workspace, :read?
    render json: AgencyBriefings.new(@member).stage(params[:id])
  end

  def broadcast_briefing
    authorize @workspace, :publish?
    write("agency.briefing_shared") { { id: AgencyBriefings.new(@member).broadcast(params[:id], params).id } }
  end

  def download_briefing
    authorize @workspace, :export?
    @workspace.lock!
    row, deck = AgencyBriefings.new(@member).export(params[:id])
    html = render_to_string(template: "agencies/briefing", formats: [ :html ], layout: false, locals: { deck: deck })
    record_release!("agency_briefing", row)
    send_data html, filename: "atlas-training-briefing.html", type: "text/html", disposition: "attachment"
  end

  def readiness
    authorize @workspace, :read?
    render json: AgencyReadiness.new(@member).compare(params)
  end

  def plans
    authorize @workspace, :read?
    render json: AgencyReadiness.new(@member).history
  end

  def save_plan
    authorize @workspace, :publish?
    write("agency.plan_saved") { { id: AgencyReadiness.new(@member).save(params).id } }
  end

  def handovers
    authorize @workspace, :read?
    render json: AgencyHandovers.new(@member).list(params)
  end

  def handover
    authorize @workspace, :read?
    render json: AgencyHandovers.new(@member).detail(params[:id])
  end

  def send_handover
    authorize @workspace, :publish?
    write("agency.handover_sent") { { id: AgencyHandovers.new(@member).submit(params).id } }
  end

  def respond_handover
    authorize @workspace, :publish?
    write("agency.handover_responded") { { id: AgencyHandovers.new(@member).respond(params[:id], params).id } }
  end

  def alerts
    authorize @workspace, :read?
    render json: AgencyAlerts.new(@member).inbox(params)
  end

  def alert_history
    authorize @workspace, :read?
    render json: AgencyAlerts.new(@member).history(params[:stream])
  end

  def update_alert
    authorize @workspace, :publish?
    write("agency.alert_updated") { { id: AgencyAlerts.new(@member).update(params[:id], params).id } }
  end

  def review
    authorize @workspace, :read?
    render json: AgencyReview.new(@member, params[:stream]).overview
  end

  def assessments
    authorize @workspace, :read?
    render json: AgencyAssessments.new(@member, params[:stream]).list(params)
  end

  def save_assessment
    authorize @workspace, :publish?
    write("agency.assessment_saved") { { id: AgencyAssessments.new(@member, params[:stream]).save(params).id } }
  end

  def compare
    authorize @workspace, :read?
    render json: AgencyReview.new(@member, params[:stream]).compare(params)
  end

  def timeline
    authorize @workspace, :read?
    render json: AgencyReview.new(@member, params[:stream]).timeline(params)
  end

  def save_report
    authorize @workspace, :publish?
    write("agency.report_saved") { { id: AgencyReview.new(@member, params[:stream]).save(params).id } }
  end

  def report_pdf
    authorize @workspace, :export?
    @workspace.lock!
    report = AgencyLibrary.new(@member).visible.where(kind: AgencyLibrary::DOCUMENT)
      .where("body->>'format' = ?", AgencyReview::FORMAT).find(params[:id])
    data = AgencyReportPdf.render(report)
    record_release!("agency_pdf", report)
    send_data data, filename: "atlas-training-report.pdf", type: "application/pdf", disposition: "attachment"
  end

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
