require_relative "test_helper"

class AgencyAssessmentsTest < ActiveSupport::TestCase
  def exercise
    @author = member("analyst", "CID")
    @author.within do
      @book = AgencyRegister.new(@author)
      @file = @book.create(title: "Register comparison", note: "Intake")
      @library = AgencyLibrary.new(@author)
      @doc = @library.save(title: "Ledger", reviewed: true, record_id: @file.id, format: "Text", pages: [ "Exercise" ])
      @desk = AgencyAssessments.new(@author, @file.stream_id)
      @row = { id: @doc.id, title: "Spoof", note: "Dates differ", ratings: %w[Conflicts Supports] }
      @input = { record_id: @file.id, reviewed: true, hypotheses: [ "Copy error", "Later edit" ],
        question: "Why do the dates differ?", judgment: "Check both entries", confidence: "Low",
        gap: "Missing second copy", rows: [ @row ] }
      yield
      raise ActiveRecord::Rollback
    end
  end

  test "immutable sources, saved history and assessments excluded from evidence" do
    exercise do
      saved = @desk.save(@input)
      assert_equal "Ledger", saved.body.dig("rows", 0, "title")
      assert_raises(ActiveRecord::RecordNotFound) { @library.source(saved.id) }
      latest = @book.change(@file.id, operation: "Register exhibit", description: "Receipt", seal: "INV-032", note: "Received")
      desk = AgencyAssessments.new(@author, latest.stream_id)
      assert_raises(WarehouseImport::Invalid) { desk.save(@input) }
      next_version = desk.save(@input.merge(record_id: latest.id, rows: [ @row, @row.merge(id: @file.id) ]))
      assert_equal 2, next_version.body["revision"]
      assert_equal [ @doc.id, @file.id ], next_version.body["rows"].pluck("id")
      assert_equal 2, desk.list({})[:total]
      assert_equal @file.id, saved.reload.body["record_id"]
      other = member("analyst", "Police")
      other.within { assert_raises(ActiveRecord::RecordNotFound) { AgencyAssessments.new(other, latest.stream_id) } }
    end
  end

  test "rejects unrelated, repeated, derived or malformed evidence and incomplete review" do
    exercise do
      other = @book.create(title: "Another", note: "Elsewhere")
      report = AgencyReview.new(@author, @file.stream_id).save(record_id: @file.id, reviewed: true, note: "")
      invalid = WarehouseImport::Invalid
      [ { reviewed: false }, { hypotheses: [ "First", " FIRST " ] }, { hypotheses: [ "One" ] },
        { gap: " " }, { judgment: nil }, { confidence: "Certain" }, { rows: [] },
        { rows: [ @row, @row ] }, { rows: [ "broken" ] } ].each do |args|
        assert_raises(invalid) { @desk.save(@input.merge(args)) }
      end
      [ { id: other.id }, { id: report.id }, { ratings: [ "Unclear" ] }, { ratings: %w[Neutral Invalid] },
        { note: "x" * 401 } ].each do |args|
        assert_raises(invalid) { @desk.save(@input.merge(rows: [ @row.merge(args) ])) }
      end
      assert_raises(invalid) { @desk.list(page: "-1") }
      assert_equal 0, @desk.list({})[:total]
    end
  end
end
