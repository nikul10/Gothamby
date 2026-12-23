class RecordView
  def self.summary(entity)
    entity.slice(:id, :code, :kind, :name, :region, :cartons, :inspection, :revision).merge(
      point: entity.location && [ entity.location.x, entity.location.y ]
    )
  end

  def self.evidence(entity)
    return unless entity.batch_id
    batch = Batch.select(:source, :digest, :source_digest, :source_format, :mapping, :warnings).find(entity.batch_id)
    source = CSV.new(batch.source, headers: true)
    row = nil
    (entity.ordinal - 1).times { row = source.shift }
    { row: entity.ordinal, cells: row.to_h, digest: batch.source_digest || batch.digest, format: batch.source_format, mapping: batch.mapping,
      warnings: batch.warnings.select { |warning| warning["row"] == entity.ordinal } }
  end

  def self.neighborhood(roots)
    ids = roots.dup
    edges = []
    2.times do
      break if roots.empty?
      links = Link.where(origin_id: roots, target_id: Entity.select(:id)).order(:origin_id, :target_id).limit(501 - edges.size)
      edges.concat(links.to_a)
      roots = links.map(&:target_id).uniq - ids
      ids.concat(roots)
      break if edges.size > 500
    end
    visible = edges.first(500)
    { truncated: edges.size > 500, links: visible.map { |e| e.slice(:origin_id, :target_id, :kind) },
      related: Entity.where(id: visible.map(&:target_id).uniq).order(:code).map { |e| summary(e) } }
  end

  def self.graph(ids = nil)
    visible = ids ? Entity.where(id: ids).select(:id) : Entity.select(:id)
    Link.where(origin_id: visible, target_id: visible).map { |link| link.slice(:origin_id, :target_id, :kind) }
  end
end
