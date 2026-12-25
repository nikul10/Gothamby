class AgencyReportPdf
  def self.render(report)
    pdf = Prawn::Document.new(page_size: "A4", margin: [ 48, 44, 54, 44 ])
    pdf.font_families.update(ReportPdf::FAMILY => { normal: "#{ReportPdf::FONT}.ttf", bold: "#{ReportPdf::FONT}-Bold.ttf" })
    pdf.font(ReportPdf::FAMILY)
    pdf.text "ATLAS    /    TRAINING REPORT", style: :bold, color: "1A6280", size: 12
    pdf.move_down 12
    pdf.text safe(pdf, report.title), size: 17, style: :bold
    pdf.move_down 8
    pdf.text "Saved #{report.created_at.utc.iso8601}    /    #{report.id}", size: 9
    pdf.move_down 12
    pdf.text safe(pdf, report.body.fetch("pages").first), size: 10, leading: 3
    pdf.move_down 16
    pdf.text "Source revisions", size: 12, style: :bold
    report.body.fetch("references").each do |ref|
      pdf.text "[#{ref.fetch('label')}]    #{ref.fetch('id')}", size: 9
    end
    pdf.number_pages "ATLAS   /   Fictional training material      <page> of <total>", at: [ 0, -14 ], width: 500, size: 9
    pdf.render
  end

  def self.safe(pdf, text)
    text.each_char.map { |c| c == "\n" || pdf.font.glyph_present?(c) ? c : "[U+#{c.ord.to_s(16).upcase}]" }.join
  end
end
