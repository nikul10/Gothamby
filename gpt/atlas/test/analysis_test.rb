require_relative "test_helper"

class AnalysisTest < ActiveSupport::TestCase
  test "T01 T02 T19 command center counts visible data and shows only actionable reviews" do
    %w[reader analyst steward].each do |role|
      viewer = member(role)
      viewer.within do
        brief = Briefing.new(viewer).call
        assert_equal 20, brief[:warehouses]
        assert_equal 2100, brief[:cartons]
        assert_equal 18, brief[:mapped]
        assert_equal role == "analyst" ? 3 : 2, brief[:invoices]
        assert_equal role == "steward" ? 4 : 3, brief[:pending].size
        assert brief[:imported]
      end
    end
  end

  test "04 approved pair, combined note, independent edit and assigned split" do
    reviewer = member("steward")
    reviewer.within do
      a, b = %w[W07 W17].map { |code| Entity.find_by!(code: code) }
      service = Resolution.new(reviewer)
      assert_equal [ "W7", "007" ], service.candidates.first.pluck("alias")
      scope = Entity.where(kind: "warehouse", group_primary_id: nil)
      assert_equal 20, scope.count
      group = service.decide(a.id, b.id, "verified", true)
      assert_equal 19, scope.count
      assert_raises(WarehouseImport::Invalid) { service.decide(a.id, b.id, "again", true) }
      annotated = service.revise(group.id, note: "Combined")
      b.reload.correct!(cartons: 177, actor: reviewer.user, effective_on: Date.current, reason: "count")
      assert_raises(ActiveRecord::RecordNotFound) { service.revise(group.id, assignment: a.id) }
      result = service.revise(annotated.id, assignment: a.id)
      assert_equal 20, scope.count
      assert_equal a.id, result.body.fetch("assigned_to")
      assert_equal 177, b.reload.cartons
      assert_empty service.candidates
      assert_equal "Combined", result.body["notes"].first["text"]
      raise ActiveRecord::Rollback
    end
  end

  test "T05 counts keep independent evidence and hide Finance discrepancies" do
    analyst = member
    analyst.within do
      row = Entity.find_by!(code: "W07")
      StockEvidence.record(analyst, row, kind: "sheet", cartons: 80, locator: "Sheet 1 A8")
      StockEvidence.record(analyst, row, kind: "signed_count", cartons: 76, locator: "Count 123", finance: true)
      assert_equal [ 76, 80 ], StockEvidence.visible(row).map { |a| a["body"]["cartons"] }
      member("reader").within do
        assert_equal [ 80 ], StockEvidence.visible(row).map { |a| a["body"]["cartons"] }
        assert_equal 70, row.reload.cartons
        assert_equal 2100, Entity.where(kind: "warehouse").sum(:cartons)
      end
      raise ActiveRecord::Rollback
    end
  end

  test "T07 T12 pattern traversal checks every link, direction and intermediate, and saves only the query" do
    analyst = member
    steps = %w[out/dispatched out/billed]
    analyst.within do
      query = GraphPattern.new(analyst, steps, "W01")
      assert_equal [ 1, 3 ], query.run[:stages].pluck(:count)
      saved = query.save!("Freight")
      assert_equal steps, saved.body["steps"]
      assert_not_includes saved.body.to_json, "I03"
      assert_equal [ 1, 1 ], GraphPattern.new(analyst, %w[in/billed in/dispatched], nil).run[:stages].pluck(:count)
      assert_raises(WarehouseImport::Invalid) { GraphPattern.new(analyst, %w[out/billed out/dispatched], nil) }
      reader = member("reader")
      reader.within do
        assert_nil Artifact.find_by(id: saved.id)
        result = GraphPattern.new(reader, steps, "W01").run
        assert_equal [ 1, 2 ], result[:stages].pluck(:count)
        assert_not_includes result.to_json, "I03"
        assert_equal [ 0, 0 ], GraphPattern.new(reader, %w[in/billed in/dispatched], "I03").run[:stages].pluck(:count)
      end
      analyst.within do
        Entity.find_by!(code: "S01").update!(finance: true)
        reader.within { assert_equal [ 0, 0 ], GraphPattern.new(reader, steps, "W01").run[:stages].pluck(:count) }
      end
      raise ActiveRecord::Rollback
    end
  end

  test "T06 T07 paging is bound to the sort and graph pages exclude Finance" do
    reader = member("reader")
    reader.within do
      network = RecordView.neighborhood([ Entity.find_by!(code: "W01").id ])
      assert_equal %w[I01 I02 S01], network[:related].pluck("code")
      assert_equal 3, network[:links].size
    end
    analyst = member
    analyst.within do |ws|
      WarehouseImport.new(ws, Fixture.csv(21..73)).publish
      page = Exploration.new(analyst, sort: -1).call
      assert_equal "W73", page[:rows].first["code"]
      assert_equal 50, page[:rows].size
      following = Exploration.new(analyst, sort: -1, cursor: page[:next_cursor]).call
      assert_equal 23, following[:rows].size
      assert_equal "W01", following[:rows].last["code"]
      assert_raises(WarehouseImport::Invalid) { Exploration.new(analyst, sort: 1, cursor: page[:next_cursor]).call }
      raise ActiveRecord::Rollback
    end
  end

  test "02 03 T12 aggregates and spatial filters preserve units and distinct shipments" do
    analyst = member
    analyst.within do
      data = Exploration.new(analyst, {}).call
      assert_equal 1, data[:shipments]
      assert_equal 2100, data[:buckets].sum { |bucket| bucket[:sum] }
      assert_equal 55, data[:buckets].find { |b| b[:label] == "West" }[:median]
      assert_equal 4, Exploration.new(analyst, minimum: 150, bbox: "72,23,73,24").call[:rows].size
      assert_equal [ "W08" ], Exploration.new(analyst, period: "Unknown").call[:rows].pluck("code")
      assert_equal 19, Exploration.new(analyst, period: "2026-01").call[:rows].size
      assert_equal 9, Exploration.new(analyst, period: "2026-01-01", region: "West").call[:rows].size
      assert_raises(WarehouseImport::Invalid) { Exploration.new(analyst, period: "2026-02-30").call }
      assert_equal 1, Exploration.new(analyst, grain: "month").call[:buckets].find { |b| b[:label] == "Unknown" }[:count]
    end
  end
end
