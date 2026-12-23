class ImportJob < ActiveJob::Base
  self.enqueue_after_transaction_commit = false
  retry_on ActiveRecord::Deadlocked, wait: 5.seconds, attempts: 5

  def perform(member_id, run_id)
    member = Membership.current.find_by(id: member_id)
    return unless member
    member.within do |ws|
      ws.lock!
      next unless WorkspacePolicy.new(member.reload, ws).import?
      run = ImportRun.lock.find_by(id: run_id, status: "queued")
      next unless run && run.epoch == member.epoch
      begin
        ImportRun.transaction(requires_new: true) { run.process!(ws) }
      rescue WarehouseImport::Rejected => e
        run.reload.update!(status: "rejected", failure: e.message.first(200), receipt: { rejects: e.report[:rejects] })
      rescue WarehouseImport::Invalid => e
        run.reload.update!(status: "rejected", failure: e.message.first(200))
      end
    end
  end
end
