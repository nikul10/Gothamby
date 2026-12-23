class GraphLayout
  def self.save!(member, title, root, positions, expanded, viewport = nil)
    raise WarehouseImport::Invalid, "Invalid layout" unless positions.is_a?(Array) && positions.size.between?(1, 100)
    if viewport
      raise WarehouseImport::Invalid, "Invalid viewport" unless viewport.respond_to?(:permit)
      viewport = viewport.permit(:zoom, :x, :y).to_h
      unless %w[x y zoom].all? { |axis| viewport[axis].is_a?(Numeric) && viewport[axis].abs < 500_000 } && viewport["zoom"].between?(0.2, 2)
        raise WarehouseImport::Invalid, "Invalid viewport bounds"
      end
    end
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
    Artifact.append!(member, "layout", title, { source: root.id, positions: points, expanded: expanded, viewport: viewport },
      personal: true, finance: records.exists?(finance: true) || Link.where(origin_id: ids, target_id: ids).exists?(finance: true))
  end
end
