class LocalResearch
  REGISTRY = { "inventory" => { fields: %w[code name cartons], limit: 25 },
    "training" => { fields: %w[code status], limit: 25 } }.freeze

  # An explicitly injected local selector receives only authorized evidence.
  # It can rank references, never supply answer text or execute commands.
  def initialize(member, selector: nil)
    @member = member
    @selector = selector
  end

  def search(term, offline: false)
    raise WarehouseImport::Invalid, "Use a warehouse code or name" unless term.is_a?(String) && term.strip.size.between?(1, 90)
    query = "%#{ApplicationRecord.sanitize_sql_like(term.strip)}%"
    rows = Entity.where(kind: "warehouse", group_primary_id: nil).where("name ILIKE :q OR code ILIKE :q", q: query)
      .order(:code).limit(25).map do |row|
      { id: row.id, revision: row.revision, answer: "#{row.code} · #{row.name} has #{row.cartons} cartons.",
        source: row.batch_id, row: row.ordinal, recorded: row.updated_at }
    end
    rows = verified_selection(rows) if @selector
    # The fixture adapter is intentionally read-only and has no network route.
    external = offline ? [] : rows.filter_map do |row|
      next unless row[:answer].start_with?("W01 ·") && @member.workspace.tenant.name == "Northstar Logistics"
      { id: row[:id], status: "Simulated inbound delivery", source: "training", as_of: "2026-01-05" }
    end
    { registry: REGISTRY, citations: rows, remote: external, partial: offline,
      warning: offline ? "Training source timed out. Local results only." : nil,
      supported: rows.any?, mode: "Deterministic lookup" }
  end

  def package(device)
    assert_demo!
    raise WarehouseImport::Invalid, "Name your device" unless device.to_s.size.between?(1, 60)
    manifest = { "workspace" => @member.workspace_id, "epoch" => @member.epoch, "owner" => @member.id,
      "watermark" => @member.workspace.watermark, "device" => device, "records" => projection }
    cipher.encrypt_and_sign(manifest, expires_in: 15.minutes, purpose: "training-manifest")
  end

  def reconcile(token, device)
    assert_demo!
    value = cipher.decrypt_and_verify(token, purpose: "training-manifest")
    unless value && value["owner"] == @member.id && value["epoch"] == @member.epoch &&
        value["device"] == device && value["workspace"] == @member.workspace_id
      raise Pundit::NotAuthorizedError
    end
    current = projection.index_by(&:first)
    conflicts = value.fetch("records").count { |row| current[row.first] != row }
    { conflicts: conflicts, watermark: value["watermark"], reviewed: value["records"].size, current: current.size }
  rescue ActiveSupport::MessageEncryptor::InvalidMessage
    raise WarehouseImport::Invalid, "Invalid or expired training package"
  end

  private

  def verified_selection(rows)
    epoch = @member.epoch
    selected = @selector.call(rows.deep_dup)
    raise Pundit::NotAuthorizedError unless @member.reload.permitted? && @member.epoch == epoch
    unless selected.is_a?(Array) && selected.size <= rows.size && selected.uniq.size == selected.size
      raise WarehouseImport::Invalid, "Unsupported selection"
    end
    candidates = rows.index_by { |row| [ row[:id], row[:revision] ] }
    current = Entity.where(id: rows.pluck(:id), group_primary_id: nil).pluck(:id, :revision).to_h
    selected.map do |key|
      row = candidates[key]
      raise Pundit::NotAuthorizedError unless row && current[row[:id]] == row[:revision]
      row
    end
  end

  def assert_demo!
    raise Pundit::NotAuthorizedError unless (Rails.env.development? || Rails.env.test?) && @member.permitted? && @member.can_export?
  end

  def projection
    Entity.where(kind: "warehouse", finance: false, group_primary_id: nil).order(:id).limit(100).pluck(:id, :revision, :cartons)
  end

  def cipher
    ActiveSupport::MessageEncryptor.new(Rails.application.key_generator.generate_key("atlas-demo", 32), cipher: "aes-256-gcm", serializer: JSON)
  end
end
