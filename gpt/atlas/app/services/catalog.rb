class Catalog
  TYPES = %w[text integer date decimal boolean geometry].freeze
  ORIGINAL = {
    "warehouse" => WarehouseImport::FIELDS.zip(%w[text text text integer decimal decimal date]).to_h,
    "shipment" => { "code" => "text" }, "invoice" => { "code" => "text" }
  }.freeze

  def self.current
    record = Artifact.where(kind: "schema").order(watermark: :desc).first
    record&.body || { "types" => ORIGINAL, "links" => { "dispatched" => %w[warehouse shipment], "billed" => %w[shipment invoice] } }
  end

  def self.preview(type:, key:, data_type:, target: nil, unit: nil, sensitivity: nil, cardinality: nil)
    schema = current.deep_dup
    [ type, key ].each do |token|
      raise WarehouseImport::Invalid, "Use lowercase stable keys" unless token.is_a?(String) && token.match?(/\A[a-z][a-z0-9_]{0,47}\z/)
    end
    sensitivity = sensitivity.presence || "workspace"
    raise WarehouseImport::Invalid, "Invalid sensitivity" unless %w[workspace finance].include?(sensitivity)
    metadata = { "sensitivity" => sensitivity }
    fields = schema["types"][type] ||= {}
    if data_type == "retire"
      path = "types.#{type}.#{key}"
      raise WarehouseImport::Invalid, "Only custom properties can be retired" unless fields.key?(key) && !ORIGINAL.fetch(type, {}).key?(key)
      schema["metadata"] ||= {}
      spec = schema["metadata"][path] ||= {}
      raise WarehouseImport::Invalid, "Already retired" if spec["retired"]
      spec["retired"] = true
      affected = Artifact.where(kind: "field", title: key).where("body->>'object_type' = ?", type).heads.count
      return { schema: schema, affected: affected, addition: "Retire #{path} · visible values and history retained, new edits blocked" }
    end
    if data_type == "link"
      raise WarehouseImport::Invalid, "Unknown destination" unless schema["types"].key?(target)
      raise WarehouseImport::Invalid, "Link key already exists" if schema["links"].key?(key)
      metadata["cardinality"] = cardinality.presence || "many_to_many"
      raise WarehouseImport::Invalid, "Invalid cardinality" unless %w[one_to_one one_to_many many_to_one many_to_many].include?(metadata["cardinality"])
      schema["links"][key] = [ type, target ]
    else
      raise WarehouseImport::Invalid, "Unsupported data type" unless TYPES.include?(data_type)
      raise WarehouseImport::Invalid, "Create a new key for a type change" if fields.key?(key)
      if unit.present?
        raise WarehouseImport::Invalid, "Use a numeric type and a short unit" unless %w[integer decimal].include?(data_type) && unit.is_a?(String) && unit.match?(/\A[[:alnum:] %_.\/-]{1,32}\z/)
        metadata["unit"] = unit.strip
      end
      fields[key] = data_type
    end
    path = data_type == "link" ? "links.#{key}" : "types.#{type}.#{key}"
    schema["metadata"] ||= {}
    schema["metadata"][path] = metadata
    summary = [ path, data_type == "link" ? "#{type} → #{target}" : data_type, *metadata.values ].join(" · ")
    { schema: schema, addition: summary, affected: Entity.where(kind: type).count, existing_values: "unknown" }
  end
end
