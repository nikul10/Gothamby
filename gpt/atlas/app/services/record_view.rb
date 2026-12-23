class RecordView
  def self.summary(entity)
    entity.slice(:id, :code, :kind, :name, :region, :cartons, :inspection, :revision).merge(
      point: entity.location && [ entity.location.x, entity.location.y ]
    )
  end

  def self.evidence(entity)
    return unless entity.batch_id
    batch = Batch.find(entity.batch_id)
    row = CSV.parse(batch.source, headers: true)[entity.ordinal - 2]
    { row: entity.ordinal, cells: row.to_h, digest: batch.source_digest || batch.digest, format: batch.source_format, mapping: batch.mapping,
      warnings: batch.warnings.select { |warning| warning["row"] == entity.ordinal } }
  end

  def self.graph(ids = nil)
    visible = ids ? Entity.where(id: ids).select(:id) : Entity.select(:id)
    Link.where(origin_id: visible, target_id: visible).map { |link| link.slice(:origin_id, :target_id, :kind) }
  end
end
