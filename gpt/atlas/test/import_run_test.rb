require_relative "test_helper"

class ImportRunTest < ActiveSupport::TestCase
  test "T04 T11 dry run lists every invalid row and never publishes a partial batch" do
    member.within do |ws|
      csv = Fixture.csv(70..71) + "broken\nW72,=bad,West,100,,,\nW70,Depot,West,70,,,\n"
      importer = WarehouseImport.new(ws, csv)
      assert_no_difference [ "Entity.count", "Batch.count", "StockCount.count" ] do
        result = importer.validate_rows
        assert_equal 2, result[:added]
        assert_equal [ 4, 5, 6 ], result[:rejects].pluck(:row)
        error = assert_raises(WarehouseImport::Rejected) { importer.publish }
        assert_equal result, error.report
        refute_includes result.to_json, "=bad"
      end
    end
  end

  test "T11 replace only stock with review, preserve prior evidence and deduplicate retry" do
    reviewer = member("steward")
    reviewer.within do |ws|
      row = Entity.find_by!(code: "W07")
      original = row.batch_id
      service = WarehouseImport.new(ws, Fixture.csv(7..7).sub(",70,", ",71,"))
      assert_raises(Pundit::NotAuthorizedError) { service.publish(reviewer: member, reason: "Check") }
      assert_raises(WarehouseImport::Invalid) { service.publish(reviewer: reviewer, reason: "") }
      updated = service.publish(reviewer: reviewer, reason: "Recount")
      assert_equal 1, updated[:corrected]
      assert_equal 0, service.publish(reviewer: reviewer, reason: "Recount")[:corrected]
      assert_equal 71, row.reload.cartons
      assert_equal original, row.batch_id
      assert_equal "70", RecordView.evidence(row)[:cells]["stock_cartons"]
      assert_includes row.stock_counts.order(:revision).last.reason, updated[:id]
      raise ActiveRecord::Rollback
    end
  end

  test "T04 01 and 09 delayed and repeated jobs publish once and invalid batches roll back" do
    analyst = member
    analyst.within do |ws|
      source = Fixture.csv(55..56)
      run = ImportRun.stage!(analyst, { "csv" => source })
      ImportJob.perform_now(member("analyst", "Sandbox").id, run.id)
      analyst.within do
        assert_equal "queued", run.reload.status
        assert_difference -> { Entity.count }, 2 do
          2.times { ImportJob.perform_now(analyst.id, run.id) }
        end
        assert_equal "published", run.reload.status
        assert_empty run.payload
        invalid = ImportRun.stage!(analyst, { "csv" => Fixture.csv(57..58) + "broken\n" })
        assert_no_difference [ "Entity.count", "Batch.count", "StockCount.count" ] do
          ImportJob.perform_now(analyst.id, invalid.id)
        end
        assert_equal "rejected", invalid.reload.status
        assert_match(/Row 4/, invalid.failure)
        assert_equal 4, invalid.receipt.dig("rejects", 0, "row")
      end
      raise ActiveRecord::Rollback
    end
  end
end
