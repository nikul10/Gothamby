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

  # In the workspace write transaction, keep the stock state at each committed
  # revision. Separate Finance changes so the same RLS policy applies on replay.
  def self.capture!(workspace, actor, ids)
    ids.uniq.each_slice(1000) do |slice|
      rows = Entity.where(kind: "warehouse", id: slice).order(:id)
        .pluck(:id, :cartons, :revision, :group_primary_id, :finance)
      rows.group_by(&:last).each do |finance, group|
        changes = group.map { |id, count, revision, primary, _| [ id, primary ? nil : count, revision ] }
        Artifact.create!(**workspace.scope_ids, title: "Stock", kind: "stock_delta", author_id: actor,
          watermark: workspace.watermark, finance: finance, body: { changes: changes })
      end
    end
  end

  def reconcile
    workspace = @member.workspace
    workspace.lock!
    raise Pundit::NotAuthorizedError unless @member.reload.permitted?
    Artifact.where(kind: "watch").heads.each do |watch|
      body = watch.body
      through = body["through"]
      next unless body["status"] == "enabled" && through < workspace.watermark
      current = matches(body["minimum"])
      if @member.epoch == body["epoch"]
        baseline = body["baseline"].dup
        deltas = Artifact.where(kind: "stock_delta", watermark: (through + 1)..workspace.watermark)
        deltas.order(:watermark, :id).each do |delta|
          delta.body.fetch("changes").each do |id, count, revision|
            next_value = count && count >= body["minimum"] ? revision : nil
            emit(watch, id, baseline[id], next_value, revision, delta.watermark)
            next_value ? baseline[id] = next_value : baseline.delete(id)
          end
        end
        # Repair pre-upgrade baselines or projections rebuilt without events.
        (current.keys | baseline.keys).each do |id|
          emit(watch, id, baseline[id], current[id], nil, workspace.watermark)
        end
      end
      Artifact.append!(@member, "watch", watch.title, body.merge("baseline" => current,
        "epoch" => @member.epoch, "through" => workspace.watermark), previous: watch)
    end
  end

  private

  def emit(watch, id, before, after, revision, watermark)
    return if before == after
    record = Entity.find_by(id: id)
    return unless record
    action = !before ? "entered" : after ? "updated" : "exited"
    Artifact.append!(@member, "alert", watch.title, {
      source: id, source_revision: revision || record.revision, trigger: action, status: "unread",
      watch_id: watch.stream_id, epoch: @member.epoch, source_watermark: watermark
    }, personal: true, finance: record.finance)
  end

  def matches(minimum)
    Entity.where(kind: "warehouse", group_primary_id: nil, cartons: minimum..).pluck(:id, :revision).to_h
  end
end
