class CatalogField
  def initialize(member, entity)
    @member = member
    @entity = entity
    @schema = Artifact.where(kind: "schema").order(watermark: :desc).first
  end

  def list
    return [] unless @schema
    values = history.order(revision: :desc).group_by(&:title)
    definitions.filter_map do |key, type|
      spec = specification(key)
      next unless permitted?(spec)
      entries = values.fetch(key, []).first(10)
      { key: key, type: type, unit: spec["unit"], retired: spec["retired"], sensitivity: spec["sensitivity"],
        history: entries.map { |entry| entry.slice(:revision, :created_at, :body) } }
    end
  end

  def record!(key, raw, reason)
    raise Pundit::NotAuthorizedError unless WorkspacePolicy.new(@member, @member.workspace).review?
    type = definitions.fetch(key) { raise ActiveRecord::RecordNotFound }
    spec = specification(key)
    raise ActiveRecord::RecordNotFound unless permitted?(spec)
    raise WarehouseImport::Invalid, "This field is retired" if spec["retired"]
    raise WarehouseImport::Invalid, "Give a source or correction reason" unless reason.is_a?(String) && reason.strip.size.between?(1, 300)
    previous = history.where(title: key).order(revision: :desc).first
    payload = { source: @entity.id, object_type: @entity.kind, schema: @schema.id, schema_revision: @schema.revision,
      type: type, unit: spec["unit"], value: parse(type, raw), reason: reason.strip }
    Artifact.append!(@member, "field", key, payload, previous: previous,
      finance: @entity.finance || spec["sensitivity"] == "finance")
  end

  private

  def definitions
    return {} unless @schema
    @schema.body.fetch("types").fetch(@entity.kind, {}).except(*Catalog::ORIGINAL.fetch(@entity.kind, {}).keys)
  end

  def specification(key)
    @schema.body.dig("metadata", "types.#{@entity.kind}.#{key}") || {}
  end

  def permitted?(spec)
    spec["sensitivity"] != "finance" || @member.finance?
  end

  def history
    Artifact.where(kind: "field").where("body->>'source' = ?", @entity.id)
  end

  # Store exact decimal strings to avoid losing precision in a browser.
  def parse(type, raw)
    raise ArgumentError unless raw.is_a?(String) && raw.strip.size.between?(1, 1000)
    value = raw.strip
    case type
    when "text" then value
    when "boolean" then { "true" => true, "false" => false }.fetch(value)
    when "integer"
      raise ArgumentError unless value.match?(/\A-?\d{1,15}\z/)
      Integer(value, 10)
    when "date"
      raise ArgumentError unless value.match?(/\A\d{4}-\d{2}-\d{2}\z/)
      Date.iso8601(value).iso8601
    when "decimal"
      raise ArgumentError unless value.match?(/\A-?\d{1,20}(?:\.\d{1,12})?\z/)
      value
    when "geometry"
      coordinates = value.split(",", -1).map { |part| Float(part.strip) }
      raise ArgumentError unless coordinates.length == 2 && coordinates.first.between?(-180, 180) && coordinates.last.between?(-90, 90)
      coordinates
    else raise ArgumentError
    end
  rescue ArgumentError, KeyError
    raise WarehouseImport::Invalid, "Check the #{type} value against the field definition"
  end
end
