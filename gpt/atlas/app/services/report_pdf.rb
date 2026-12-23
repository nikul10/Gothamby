class ReportPdf
  def self.render(report)
    doc = Prawn::Document.new
    doc.text "ATLAS    /    INVENTORY", size: 11, color: "175C75"
    doc.move_down 12
    doc.text report.title.encode("Windows-1252", undef: :replace).encode("UTF-8"), size: 22
    doc.text "Workspace readers | Revision #{report.watermark} | #{report.created_at.utc}"
    doc.move_down 18
    rows = report.body.fetch("rows")
    doc.text "#{rows.size} warehouses     #{rows.sum { |r| r['cartons'] }} cartons"
    rows.each_slice(18).with_index do |page, index|
      doc.start_new_page if index.positive?
      doc.move_down 14
      doc.text "Warehouse         Cartons         Source record and revision", style: :bold
      page.each do |row|
        doc.move_down 8
        doc.text "#{row['code'].to_s.encode('Windows-1252', undef: :replace).encode('UTF-8').truncate(18)}       #{row['cartons']}      #{row['id']} / #{row['revision']}", size: 10
      end
    end
    doc.number_pages "<page> / <total>", at: [ 450, 0 ]
    doc.render
  end
end
