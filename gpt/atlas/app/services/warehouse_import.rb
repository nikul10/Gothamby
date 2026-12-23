require "csv"

class WarehouseImport
  class Invalid < StandardError; end
  FIELDS = %w[warehouse_code name region stock_cartons longitude latitude inspection_date].freeze
  REQUIRED = FIELDS.first(4)
  POINT = RGeo::Geographic.spherical_factory(srid: 4326)

  def initialize(workspace, source, mapping = {}, file: nil)
    @file = file
    @scope = workspace.scope_ids
    @source = source.dup.force_encoding("UTF-8").delete_prefix("\uFEFF")
    raise Invalid, "Use a UTF-8 CSV under 25 MiB" unless @source.valid_encoding? && @source.bytesize <= 25.megabytes && !@source.include?("\0")
    table = CSV.parse(@source, headers: true, max_field_size: 32768)
    @headers = table.headers
    raise Invalid, "Check column names and file size" if @headers.any?(&:blank?) || @headers.uniq != @headers || @headers.size > 150 || !table.size.between?(1, 100_000)
    @mapping = FIELDS.index_with { |field| mapping.fetch(field, field) }
    @rows = table
  rescue CSV::MalformedCSVError, ArgumentError
    raise Invalid, "Cannot read CSV. Check quoting and UTF-8 encoding."
  end

  def preview
    { headers: @headers, fields: FIELDS, mapping: @mapping, count: @rows.size, rows: @rows.first(25).map(&:to_h) }
  end

  def publish(reviewer: nil, reason: nil, changed: [])
    if reviewer
      raise Pundit::NotAuthorizedError unless WorkspacePolicy.new(reviewer, reviewer.workspace).review? && reviewer.workspace.scope_ids == @scope
      raise Invalid, "Supply a replacement reason" unless reason.is_a?(String) && reason.strip.size.between?(1, 350)
    end
    mapping_spec
    digest = Digest::SHA256.hexdigest([ @mapping, @source ].to_json)
    digest = Digest::SHA256.hexdigest(digest + @file.bytes) if @file
    previous = Batch.find_by(**@scope, digest: digest)
    return receipt(previous, 0) if previous

    report = validate_rows(replace: reviewer.present?)
    raise Rejected.new(report) if report[:rejects].any?

    Batch.transaction(requires_new: true) do
      batch = Batch.create!(**@scope, digest: digest, source: @source, mapping: @mapping,
        original: @file&.bytes, source_digest: Digest::SHA256.hexdigest(@file&.bytes || @source),
        source_format: @file&.format || "csv")
      scan(reviewer.present?) do |number, action, code, attributes, record|
        case action
        when :corrected
          changed << record.id
          record.correct!(cartons: attributes[:cartons], effective_on: Date.current, actor: reviewer.user,
            reason: "#{reason.strip} · Batch #{batch.id} row #{number}")
        when :added
          changed << Entity.create!(**@scope, **attributes, kind: "warehouse", code: code, batch_id: batch.id, ordinal: number).id
        when :rejected
          raise Invalid, "Row #{number} · Data changed during review"
        end
      end
      batch.update!(status: "published", warnings: report[:warnings])
      receipt(batch, report[:added], report[:corrected])
    end
  end

  class Rejected < Invalid
    attr_reader :report
    def initialize(report)
      @report = report
      first = report[:rejects].first
      super("Row #{first[:row]} · #{first[:message]}")
    end
  end

  def mapping_spec
    raise Invalid, "Map all required columns" unless (REQUIRED.map { |f| @mapping[f] } - @headers).empty? && @mapping.values.uniq.size == FIELDS.size
    { headers: @headers, mapping: @mapping }
  end

  def validate_rows(replace: false)
    mapping_spec
    report = { added: 0, corrected: 0, unchanged: 0, rejects: [] }
    report[:warnings] = scan(replace) do |number, action, _code, message|
      if action == :rejected
        report[:rejects] << { row: number, message: message }
      else
        report[action] += 1
      end
    end
    report
  end

  private

  def scan(replace)
    warnings = []
    seen = Set.new
    codes = @rows.map { |row| row[@mapping["warehouse_code"]]&.strip }.compact
    existing = codes.uniq.each_slice(5000).flat_map { |slice| Entity.where(**@scope, kind: "warehouse", code: slice).to_a }.index_by(&:code)
    @rows.each_with_index do |row, i|
      number = i + 2
      fail_row = ->(message) { raise Invalid, message }
      fail_row.call("Invalid columns or formula") if row.size != @headers.size || row.fields.compact.any? { |v| v.bytesize > 32768 || v.lstrip.match?(/\A[=+@]|\A-(?!\d)/) }
      code, name, region, count, lon, lat, date = FIELDS.map { |key| row[@mapping[key]]&.strip }
      fail_row.call("Missing or duplicate identity") if [ code, name, region ].any?(&:blank?) || !seen.add?(code)
      fail_row.call("Invalid stock") unless count&.match?(/\A\d+\z/) && count.to_i <= 2147483647
      point = nil
      if lon.present? || lat.present?
        x = Float(lon, exception: false)
        y = Float(lat, exception: false)
        fail_row.call("Invalid coordinates") unless x&.between?(-180, 180) && y&.between?(-90, 90)
        point = POINT.point(x, y)
      end
      inspection = nil
      if date.present?
        begin
          inspection = Date.iso8601(date)
        rescue Date::Error
          warnings << { row: number, field: "inspection_date", code: code }
        end
      end
      attributes = { name: name, region: region, cartons: count.to_i, inspection: inspection, location: point }
      if (record = existing[code])
        record.assign_attributes(attributes)
        action = record.changed? ? :corrected : :unchanged
        fail_row.call("Existing warehouse differs. Review a correction first.") if action == :corrected && !(replace && record.changed == [ "cartons" ])
        record.restore_attributes
      else
        fail_row.call("Stock replacement requires an existing code") if replace
        action = :added
      end
      yield number, action, code, attributes, record
    rescue Invalid => e
      yield number, :rejected, nil, e.message
    end
    warnings
  end

  def receipt(batch, added, corrected = 0)
    { id: batch.id, added: added, corrected: corrected, unchanged: @rows.size - added - corrected, warnings: batch.warnings }
  end
end
