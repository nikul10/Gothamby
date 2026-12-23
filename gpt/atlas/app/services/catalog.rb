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

  def self.preview(type:, key:, data_type:, target: nil)
    schema = current.deep_dup
    [ type, key ].each do |token|
      raise WarehouseImport::Invalid, "Use lowercase stable keys" unless token.is_a?(String) && token.match?(/\A[a-z][a-z0-9_]{0,47}\z/)
    end
    fields = schema["types"][type] ||= {}
    if data_type == "link"
      raise WarehouseImport::Invalid, "Unknown destination" unless schema["types"].key?(target)
      raise WarehouseImport::Invalid, "Link key already exists" if schema["links"].key?(key)
      schema["links"][key] = [ type, target ]
    else
      raise WarehouseImport::Invalid, "Unsupported data type" unless TYPES.include?(data_type)
      raise WarehouseImport::Invalid, "Create a new key for a type change" if fields.key?(key)
      fields[key] = data_type
    end
    { schema: schema, affected: Entity.where(kind: type).count, existing_values: "unknown" }
  end
end
