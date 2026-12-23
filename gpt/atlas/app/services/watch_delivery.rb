class WatchDelivery
  def initialize(member)
    @member = member
  end

  def save(title:, minimum:, status:, previous: nil)
    raise WarehouseImport::Invalid, "Invalid watch" unless %w[enabled paused retired].include?(status) && minimum.to_s.match?(/\A\d{1,9}\z/) && previous&.body&.fetch("status") != "retired"
    body = { "status" => status, "minimum" => minimum.to_i, "baseline" => matches(minimum.to_i),
      "epoch" => @member.epoch, "through" => @member.workspace.watermark }
    Artifact.append!(@member, "watch", title, body, previous: previous, personal: true)
  end

  # Reconcile against the authoritative state. Duplicate or late jobs only see a
  # committed baseline. This also repairs a missed wakeup on the next inbox read.
  def reconcile
    @member.workspace.lock!
    Artifact.where(kind: "watch").heads.each do |watch|
      body = watch.body
      next unless body["status"] == "enabled" && body["through"] < @member.workspace.watermark
      old = body["baseline"]
      current = matches(body["minimum"])
      if @member.epoch == body["epoch"]
        (current.keys | old.keys).each do |id|
          next if current[id] == old[id]
          record = Entity.find_by(id: id)
          next unless record
          action = !old.key?(id) ? "entered" : current.key?(id) ? "updated" : "exited"
          Artifact.append!(@member, "alert", watch.title, {
            source: id, source_revision: record.revision, trigger: action, status: "unread",
            watch_id: watch.stream_id, epoch: @member.epoch
          }, personal: true, finance: record.finance)
        end
      end
      Artifact.append!(@member, "watch", watch.title, body.merge("baseline" => current,
        "epoch" => @member.epoch, "through" => @member.workspace.watermark), previous: watch)
    end
  end

  private

  def matches(minimum)
    Entity.where(kind: "warehouse", group_primary_id: nil, cartons: minimum..).pluck(:id, :revision).to_h
  end
end
