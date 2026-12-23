require "csv"
require "base64"
require "roo"

class InputFile
  attr_reader :bytes, :format

  def initialize(data, format)
    @format = format.to_s
    invalid unless data.is_a?(String) && data.bytesize <= 35.megabytes
    @bytes = Base64.strict_decode64(data)
    invalid if bytes.empty? || bytes.bytesize > 25.megabytes
  rescue ArgumentError
    invalid
  end

  def csv
    case format
    when "csv" then bytes.dup.force_encoding("UTF-8")
    when "json", "geojson" then from_json
    when "xlsx" then from_xlsx
    else invalid
    end
  rescue JSON::ParserError, KeyError, TypeError, ArgumentError, Zip::Error, Roo::Error
    invalid
  end

  private

  def invalid
    raise WarehouseImport::Invalid, "Invalid or unsafe input. Use a flat JSON array, GeoJSON points, CSV or a values-only XLSX sheet."
  end

  def from_json
    data = JSON.parse(bytes, max_nesting: 12, decimal_class: BigDecimal)
    if format == "geojson"
      invalid unless data.is_a?(Hash) && data["type"] == "FeatureCollection" && data["features"].is_a?(Array)
      data = data["features"].map do |feature|
        invalid unless feature.is_a?(Hash) && feature["properties"].is_a?(Hash) && feature.dig("geometry", "type") == "Point"
        point = feature.dig("geometry", "coordinates")
        invalid unless point.is_a?(Array) && point.size == 2 && point.all?(Numeric)
        feature["properties"].merge("longitude" => point.first, "latitude" => point.last)
      end
    end
    invalid unless data.is_a?(Array) && data.size.between?(1, 100_000)
    headers = []
    data.each do |row|
      invalid unless row.is_a?(Hash) && row.values.none? { |v| v.is_a?(Array) || v.is_a?(Hash) }
      headers |= row.keys
      invalid if headers.size > 150
    end
    CSV.generate do |out|
      out << headers
      data.each { |row| out << row.values_at(*headers).map { |v| v.is_a?(BigDecimal) ? v.to_s("F") : v } }
    end
  end

  def from_xlsx
    invalid unless bytes.start_with?("PK\x03\x04".b)
    Zip::File.open_buffer(StringIO.new(bytes)) do |zip|
      invalid if zip.size > 500 || zip.sum(&:size) > 100.megabytes
      invalid unless zip.find_entry("xl/workbook.xml") && zip.find_entry("xl/_rels/workbook.xml.rels")
      total = 0
      zip.each do |entry|
        next if entry.directory?
        invalid if entry.encrypted? || entry.name.match?(%r{(\.\.|^/|\\|externalLinks|embeddings)}i)
        invalid unless entry.name.end_with?(".xml", ".rels")
        content = entry.get_input_stream.read(100.megabytes - total + 1)
        total += content.bytesize
        invalid if total > 100.megabytes || content.match?(/<!DOCTYPE|<!ENTITY|TargetMode\s*=\s*["']External|<(?:\w+:)?f[\s>\/]/i)
      end
    end
    Tempfile.create([ "atlas", ".xlsx" ]) do |file|
      file.binmode
      file.write(bytes)
      file.flush
      book = Roo::Excelx.new(file.path)
      begin
        invalid unless book.sheets.size == 1
        CSV.generate do |out|
          book.each_row_streaming(pad_cells: true).with_index do |row, i|
            invalid if row.length > 150 || i > 100_000
            out << row.map { |cell| cell&.value }
          end
        end
      ensure
        book.close
      end
    end
  end
end
