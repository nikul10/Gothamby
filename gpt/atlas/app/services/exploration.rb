class Exploration
  def initialize(member, input)
    @member = member
    @input = input
  end

  def call
    scope = Entity.where(kind: "warehouse", group_primary_id: nil)
    region = @input[:region]
    scope = scope.where(region: region) if region.present?
    if @input[:search].present?
      term = ApplicationRecord.sanitize_sql_like(@input[:search].to_s.first(120))
      scope = scope.where("name ILIKE :s OR code ILIKE :s", s: "%#{term}%")
    end
    minimum = Integer(@input[:minimum].presence || 0)
    scope = scope.where(cartons: minimum..)
    period = @input[:period].presence
    if period
      case period
      when "Unknown" then scope = scope.where(inspection: nil)
      when /\A\d{4}-\d{2}\z/
        date = Date.iso8601("#{period}-01")
        scope = scope.where(inspection: date..date.end_of_month)
      when /\A\d{4}-\d{2}-\d{2}\z/ then scope = scope.where(inspection: Date.iso8601(period))
      else raise ArgumentError
      end
    end
    if @input[:bbox].present?
      west, south, east, north = @input[:bbox].to_s.split(",").map { |s| Float(s) }
      raise ArgumentError unless south && north && [ west, east ].all? { |v| v&.between?(-180, 180) } && south.between?(-90, 90) && north.between?(south, 90)
      windows = west <= east ? [ [ west, east ] ] : [ [ west, 180 ], [ -180, east ] ]
      scope = windows.map do |a, b|
        scope.where("ST_Intersects(location, ST_MakeEnvelope(?, ?, ?, ?, 4326)::geography)", a, south, b, north)
      end.reduce(:or)
    end
    mode = @input[:grain] || "region"
    key = { "region" => "region", "month" => "to_char(inspection, 'YYYY-MM')", "day" => "inspection" }.fetch(mode)
    buckets = scope.group(Arel.sql(key)).pluck(Arel.sql(key), Arel.sql("COUNT(*), SUM(cartons), COUNT(location), percentile_cont(0.5) within group(order by cartons)"))
    offset = 0
    direction = { 0 => nil, 1 => :asc, -1 => :desc }.fetch(Integer(@input[:sort] || 0))
    stamp = [ direction, @member.id, @member.epoch, @member.workspace.watermark, region, minimum, mode, period, @input[:search], @input[:bbox] ]
    signer = Rails.application.message_verifier(:inventory)
    if @input[:cursor].present?
      payload = signer.verified(@input[:cursor], purpose: stamp.to_json)
      raise WarehouseImport::Invalid, "Selection expired. Refresh the query." unless payload
      offset = payload
    end
    scope = scope.order(cartons: direction) if direction
    page = scope.order(:code, :id).offset(offset).limit(51).to_a
    cursor = signer.generate(offset + 50, purpose: stamp.to_json, expires_in: 10.minutes) if page.size > 50
    { buckets: buckets.sort_by { |b| b.first.to_s }.map { |label, count, sum, plotted, median| { label: label || "Unknown", count: count, sum: sum, plotted: plotted, median: median } },
      rows: page.first(50).map { |row| RecordView.summary(row) }, next_cursor: cursor,
      shipments: shipment_count(scope.unscope(:order)) }
  rescue ArgumentError, KeyError, TypeError
    raise WarehouseImport::Invalid, "Check grain, stock and bounding box"
  end

  private

  def shipment_count(scope)
    # Test one incoming connection per authorized shipment. A join to its
    # outgoing invoice rows would multiply counts and traverse unrelated links.
    incoming = Link.where(origin_id: scope.select(:id)).where("links.target_id = entities.id")
    Entity.where(kind: "shipment").where(incoming.arel.exists).count
  end
end
