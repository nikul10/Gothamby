class ReconcileJob < ActiveJob::Base
  self.enqueue_after_transaction_commit = false
  retry_on ActiveRecord::Deadlocked, wait: 5.seconds, attempts: 5

  def perform(workspace_id)
    Membership.current.where(workspace_id: workspace_id, role: %w[analyst publisher steward]).find_each do |member|
      member.within { WatchDelivery.new(member).reconcile }
    rescue Pundit::NotAuthorizedError
      next
    end
  end
end
