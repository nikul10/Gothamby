class Briefing
  def initialize(member)
    @member = member
  end

  def call
    scope = Entity.where(kind: "warehouse", group_primary_id: nil)
    last_batch = Batch.where(status: "published").order(created_at: :desc).first
    groups = scope.group(:region).sum(:cartons)
    pending = []
    { location: "Missing coordinates", inspection: "Inspection date unavailable" }.each do |field, reason|
      scope.where(field => nil).order(:code).limit(100).pluck(:id, :code).each do |id, code|
        pending << { label: reason, code: code, path: "/objects/#{id}", kind: field }
      end
    end
    if @member.role == "steward" && ::Resolution.new(@member).candidates.any?
      pending << { label: "Possible duplicate", code: "Review", path: "/resolve", kind: "identity" }
    end
    if @member.role == "publisher"
      Artifact.where(kind: %w[deck dossier]).heads.where("body->>'state'='in_review'").where.not(author_id: @member.user_id).limit(20).each do |item|
        next unless Publication.audience(item)[:ready]
        pending << { label: item.title, code: "Review", path: "/tools/#{item.kind}", kind: "review" }
      end
    end
    alerts = Artifact.where(kind: "alert").heads.where("body->>'status'='unread' AND body->>'epoch' = ?", @member.epoch.to_s)
    { pending: pending, unread: alerts.count, imported: last_batch&.created_at,
      warehouses: scope.count, mapped: scope.where.not(location: nil).count, cartons: groups.values.sum,
      regions: groups, shipments: Entity.where(kind: "shipment").count, invoices: Entity.where(kind: "invoice").count }
  end
end
