require_relative "test_helper"

class ImportRunTest < ActiveSupport::TestCase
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
      end
      raise ActiveRecord::Rollback
    end
  end
end
