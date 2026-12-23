class ImportRun < ApplicationRecord
  def self.stage!(member, payload)
    create!(**member.workspace.scope_ids, user_id: member.user_id, epoch: member.epoch,
      payload: payload, digest: fingerprint(payload))
  end

  def self.fingerprint(data)
    Digest::SHA256.hexdigest(data.merge("mapping" => data.fetch("mapping", {}).sort).sort.to_json)
  end

  def enqueue!(member)
    raise Pundit::NotAuthorizedError unless epoch == member.epoch
    job = ImportJob.perform_later(member.id, id)
    raise ActiveJob::EnqueueError unless job
  end

  def process!(workspace)
    raise WarehouseImport::Invalid, "Staged checksum mismatch" unless self.class.fingerprint(payload) == digest
    source = InputFile.new(payload["file"], payload["format_name"]) if payload["file"]
    csv = source ? source.csv : payload.fetch("csv")
    changed = []
    result = WarehouseImport.new(workspace, csv, payload.fetch("mapping", {}), file: source).publish(changed: changed)
    if workspace.name == "Sandbox" && !source && csv == Fixture.csv(remap: true) && result[:added] == 20
      Fixture.link_shipment(workspace)
    end
    update!(status: "published", receipt: result, payload: {})
    return if result[:added].zero?
    workspace.increment!(:watermark)
    Event.create!(**workspace.scope_ids, actor_id: user_id, action: "batch.published", resource_id: result[:id],
      command: "run:#{id}", fingerprint: digest, watermark: workspace.watermark)
    WatchDelivery.capture!(workspace, user_id, changed)
    raise ActiveJob::EnqueueError unless ReconcileJob.perform_later(workspace.id)
  end
end
