class StockEvidence
  def self.record(member, entity, attributes)
    raise Pundit::NotAuthorizedError unless WorkspacePolicy.new(member, member.workspace).import?
    restricted = attributes[:finance] == true
    raise Pundit::NotAuthorizedError if restricted && !member.finance?
    count = attributes[:cartons].to_s
    locator = attributes[:locator].to_s.strip
    kind = attributes[:kind]
    unless %w[sheet signed_count].include?(kind) && count.match?(/\A\d{1,9}\z/) && locator.size.between?(1, 160)
      raise WarehouseImport::Invalid, "Use a whole count and a source locator"
    end
    Artifact.append!(member, "assertion", kind, {
      source: entity.id, locator: locator, cartons: count.to_i, unit: "carton", revision: entity.revision
    }, finance: entity.finance || restricted)
  end

  def self.visible(entity)
    Artifact.where(kind: "assertion").where("body->>'source' = ?", entity.id)
      .order(created_at: :desc).limit(100).map(&:snapshot)
  end
end
