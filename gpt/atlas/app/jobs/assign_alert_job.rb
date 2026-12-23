class AssignAlertJob < ActiveJob::Base
  self.enqueue_after_transaction_commit = false
  retry_on ActiveRecord::Deadlocked, wait: 5.seconds, attempts: 5

  # Always rebuild the handoff under each membership. A recipient gets a
  # reference, never the creator's private watch name or its filter.
  def perform(sender_id, assignment_id)
    sender = Membership.current.find_by(id: sender_id)
    return unless sender
    sender.within do |workspace|
      workspace.lock!
      next unless WorkspacePolicy.new(sender.reload, workspace).publish?
      alert = Artifact.where(kind: "alert", private_to: sender.user_id).heads.find_by(id: assignment_id)
      next unless alert && alert.body["epoch"] == sender.epoch && alert.body["status"] == "assigned"
      recipient = Membership.current.find_by(workspace_id: workspace.id, id: alert.body["recipient"])
      next unless recipient && recipient.id != sender.id && recipient.epoch == alert.body["recipient_epoch"]
      next unless WorkspacePolicy.new(recipient, workspace).publish? && Entity.exists?(id: alert.body["source"])
      recipient.within do
        source = Entity.find_by(id: alert.body["source"])
        next unless source && (!alert.finance || recipient.finance?)
        next if Artifact.where(kind: "alert", private_to: recipient.user_id).exists?([ "body->>'assignment' = ?", assignment_id ])
        body = alert.body.slice("source", "source_revision", "source_watermark", "trigger", "priority")
        Artifact.append!(recipient, "alert", "Assigned stock review", body.merge(
          "assignment" => assignment_id, "epoch" => recipient.epoch, "status" => "unread"
        ), personal: true, finance: alert.finance || source.finance)
      end
    end
  rescue Pundit::NotAuthorizedError
    nil
  end
end
