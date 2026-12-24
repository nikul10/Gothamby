require_relative "test_helper"

class ReportPdfTest < ActiveSupport::TestCase
  test "T09 long titles, multiple pages, blank region and multilingual source names" do
    row = { "id" => SecureRandom.uuid, "code" => "W01", "name" => "Северная Δοκιμή Łódź 北", "region" => nil, "cartons" => 10, "revision" => 1 }
    report = Artifact.new(id: SecureRandom.uuid, title: "Résumé " + "A" * 82, body: { rows: [ row ] * 29 }, watermark: 87, created_at: Time.current)
    pdf = ReportPdf.render(report)
    assert pdf.start_with?("%PDF-")
    assert_equal 3, pdf.scan(%r{/Type /Page\b}).length
    report.body["rows"].first["name"] = "A" * 2000
    assert_raises(WarehouseImport::Invalid) { ReportPdf.render(report) }
  end
end
