class Resolution
  def initialize(member)
    @member = member
  end

  def candidates
    return [] unless @member.workspace.tenant.name == "Northstar Logistics"
    aliases = CSV.read(Rails.root.join("config/fixtures/aliases.csv"), headers: true)
    codes = Entity.where(kind: "warehouse", group_primary_id: nil, code: aliases["warehouse_code"]).pluck(:code)
    closed = Artifact.where(kind: "resolution").heads.where(title: %w[Rejected Split]).pluck(:body)
      .map { |body| body.fetch("codes").sort }.to_set
    aliases.select { |r| codes.include?(r["warehouse_code"]) }
      .group_by { |r| r["alias"].delete_prefix("W").to_i }.values
      .flat_map { |rows| rows.combination(2).map { |a, b| [ a.to_h, b.to_h ] } }
      .reject { |pair| closed.include?(pair.pluck("warehouse_code").sort) }
  end

  def decide(primary, secondary, reason, approved)
    raise WarehouseImport::Invalid, "Choose two different warehouses" if primary == secondary
    rows = Entity.where(kind: "warehouse", id: [ primary, secondary ]).order(:id).lock.to_a
    raise ActiveRecord::RecordNotFound unless rows.size == 2
    if rows.any?(&:group_primary_id) || Entity.exists?(group_primary_id: [ primary, secondary ])
      raise WarehouseImport::Invalid, "Split the existing group before another match"
    end
    follower = rows.find { |r| r.id == secondary }
    follower.update!(group_primary_id: primary) if approved
    Artifact.append!(@member, "resolution", approved ? "Approved" : "Rejected",
      { primary: primary, secondary: secondary, reason: reason, notes: [], codes: rows.pluck(:code), revisions: rows.pluck(:revision), rule: "numeric-alias-v1" },
      finance: rows.any?(&:finance))
  end

  def revise(id, note: nil, assignment: nil)
    group = Artifact.where(kind: "resolution").heads.find(id)
    body = group.body.deep_dup
    raise WarehouseImport::Invalid, "Group closed" unless group.title == "Approved"
    follower = Entity.lock.find_by!(id: body["secondary"], group_primary_id: body["primary"])
    Entity.find(body["primary"])
    if note
      body["notes"] << { text: note, author: @member.user_id }
    else
      raise WarehouseImport::Invalid, "Assign edits to a member" unless body.slice("primary", "secondary").value?(assignment)
      body["assigned_to"] = assignment
      follower.update!(group_primary_id: nil)
    end
    Artifact.append!(@member, "resolution", note ? "Approved" : "Split", body, previous: group)
  end
end
