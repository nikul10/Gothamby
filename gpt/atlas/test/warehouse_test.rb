require_relative "test_helper"

class WarehouseTest < ActiveSupport::TestCase
  test "T02 no context denies data across the same connection" do
    assert_equal "atlas_app", ApplicationRecord.connection.select_value("select current_user")
    assert_equal 0, Entity.count
    member.within { assert_equal 3, Entity.where(kind: "invoice").count }
    member("reader").within do
      assert_equal 2, Entity.where(kind: "invoice").count
      assert_equal 3, RecordView.graph.size
      assert_nil Entity.find_by(code: "I03")
    end
    assert_equal 0, Entity.count
  end

  test "T02 cross-tenant ID and write denied" do
    id = member.within { Entity.find_by!(code: "W01").id }
    other = member("analyst", "Cedar")
    other.within do
      assert_nil Entity.find_by(id: id)
      assert_equal "Cedar Depot", Entity.find_by!(code: "W01").name
    end
    assert_raises(ActiveRecord::StatementInvalid) do
      member.within { Entity.create!(**other.workspace.scope_ids, code: "fake", kind: "warehouse", name: "forbidden") }
    end
  end

  test "T04 scenario 01 replay of same batch does not duplicate facts" do
    member.within do |ws|
      service = WarehouseImport.new(ws, Fixture.csv)
      assert_no_difference([ "Entity.count", "Event.count", "Batch.count" ]) do
        result = service.publish
        assert_equal 0, result[:added]
        assert_equal 20, result[:unchanged]
        assert_equal "W08", result[:warnings].first["code"]
      end
    end
  end

  test "T04 bad coordinates, identities, formulas, duplicate and missing columns roll back" do
    csv = Fixture.csv(1..2)
    [ csv.sub("72.02", "181"), csv.sub("W02", ""), csv.sub("Depot 01", "=SUM(A1)"),
      csv.sub("W02", "W01"), csv.sub("region", "missing") ].each do |input|
      assert_raises(WarehouseImport::Invalid) do
        member.within { |ws| WarehouseImport.new(ws, input).publish }
      end
    end
    member.within { assert_equal 1, Batch.count }
  end

  test "T05 T06 T08 warehouse fixture and field evidence" do
    member.within do
      warehouses = Entity.where(kind: "warehouse")
      assert_equal 20, warehouses.count
      assert_equal 18, warehouses.where.not(location: nil).count
      assert_equal 4, warehouses.where(cartons: 150..).where.not(location: nil).count
      assert_equal 2100, warehouses.sum(:cartons)
      assert_equal 550, warehouses.where(region: "West").sum(:cartons)
      evidence = RecordView.evidence(warehouses.find_by!(code: "W08"))
      assert_equal "2026-02-30", evidence[:cells]["inspection_date"]
      assert_equal 9, evidence[:row]
    end
  end

  test "T05 scenario 05 late correction changes reconstruction but not historical knowledge" do
    member("steward").within do |ws|
      item = travel_to(Time.utc(2026, 1, 5)) do
        Entity.create!(**ws.scope_ids, code: "TEMP", kind: "warehouse", name: "Late correction", cartons: 10)
      end
      travel_to(Time.utc(2026, 1, 9)) do
        item.correct!(cartons: 12, reason: "Signed count", effective_on: "2026-01-05", actor: member("steward").user)
        assert_equal 10, item.stock_counts.at(effective: Date.new(2026, 1, 5), known: Time.utc(2026, 1, 6)).cartons
        assert_equal 12, item.stock_counts.at(effective: Date.new(2026, 1, 5), known: Time.current).cartons
        assert_equal 12, item.reload.cartons
      end
      raise ActiveRecord::Rollback
    end
  end

  test "T02 database refuses reader updates" do
    member("reader").within do
      target = Entity.where(code: "W01")
      assert_equal 10, target.pick(:cartons)
      assert_equal 0, target.update_all(cartons: 9)
      assert_equal 10, target.pick(:cartons)
    end
  end
end
