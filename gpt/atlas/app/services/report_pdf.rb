class ReportPdf
  FAMILY = "DejaVu Sans"
  FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans"

  def self.render(report)
    new(report).render
  end

  def initialize(report)
    @report = report
    @doc = Prawn::Document.new(page_size: "A4", margin: 40)
    @doc.font_families.update(FAMILY => { normal: "#{FONT}.ttf", bold: "#{FONT}-Bold.ttf" })
    @doc.font(FAMILY)
  end

  def render
    rows = @report.body.fetch("rows")
    generated = Time.current.utc.iso8601
    summary = "#{rows.size} warehouses     #{rows.sum { |r| r['cartons'] }} cartons"
    rows.each_slice(14).with_index do |page, index|
      @doc.start_new_page if index.positive?
      @doc.text "ATLAS    /    INVENTORY", size: 11, color: "175C75", style: :bold
      @doc.move_down 8
      box(@report.title, 0, 515, 42, 16)
      @doc.move_down 44
      @doc.text "Workspace readers · Revision #{@report.watermark} · Generated #{generated}", size: 9
      @doc.text "Source #{@report.id} · Published #{@report.created_at.utc.iso8601}", size: 8
      @doc.move_down 10
      @doc.text summary, size: 12, style: :bold
      @doc.move_down 10
      @doc.text "Warehouse and region                                  Cartons       Source record and revision", size: 9, style: :bold
      page.each do |row|
        @doc.move_down 5
        @doc.stroke_color "D2DEEA"
        @doc.stroke_horizontal_rule
        @doc.move_down 5
        box("#{row['code']} · #{row['name']}", 0, 204, 23, 9)
        box(row["region"].presence || "Unknown region", 0, 204, 10, 8, offset: 23)
        box(row.fetch("cartons"), 212, 45, 23, 10)
        box("#{row.fetch('id')} / v#{row.fetch('revision')}", 264, 249, 24, 8)
        @doc.move_down 33
      end
    end
    @doc.number_pages "<page> / <total>", at: [ 450, 0 ], size: 9
    @doc.render
  end

  private

  # Keep unsupported characters identifiable instead of substituting '?'.
  # Standalone HTML preserves the full original strings.
  def box(value, left, width, height, size, offset: 0)
    text = value.to_s.squish.each_char.map do |char|
      @doc.font.glyph_present?(char) ? char : "[U+#{char.ord.to_s(16).upcase}]"
    end.join
    remaining = @doc.text_box(text, at: [ left, @doc.cursor - offset ], width: width, height: height,
      size: size, overflow: :shrink_to_fit, min_font_size: 6)
    return if remaining.empty?
    raise WarehouseImport::Invalid, "A label exceeds the PDF layout. Download HTML for the complete text."
  end
end
