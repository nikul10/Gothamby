class GraphLayout
  def self.save!(member, title, root, positions, expanded)
    raise WarehouseImport::Invalid, "Invalid layout" unless positions.is_a?(Array) && positions.size.between?(1, 100)
    points = positions.map do |point|
      raise WarehouseImport::Invalid, "Invalid node" unless point.respond_to?(:permit)
      fields = point.permit(:id, :x, :y).to_h
      unless %w[x y].all? { |axis| fields[axis].is_a?(Numeric) && fields[axis].abs < 100_000 }
        raise WarehouseImport::Invalid, "Invalid node location"
      end
      fields
    end
    ids = points.pluck("id")
    first = Link.where(origin_id: root.id).pluck(:target_id) & Entity.where(kind: "shipment").pluck(:id)
    allowed = [ root.id, *first ]
    allowed.concat(Link.where(origin_id: first).pluck(:target_id)) if expanded
    records = Entity.where(id: ids)
    raise ActiveRecord::RecordNotFound unless ids.include?(root.id) && (ids - allowed).empty? && records.count == ids.size
    Artifact.append!(member, "layout", title, { source: root.id, positions: points, expanded: expanded },
      personal: true, finance: records.exists?(finance: true) || Link.where(origin_id: ids, target_id: ids).exists?(finance: true))
  end
end
