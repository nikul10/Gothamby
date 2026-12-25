require_relative "test_helper"

class StockIntelligenceTest < ActiveSupport::TestCase
  def analyze(**options)
    StockIntelligence.new({ view: "shortage", target: 80, cross_region: true }.merge(options)).call
  end

  test "T12 T16 local stock serves local gaps first and every move conserves stock" do
    member.within do
      local = analyze(cross_region: false)
      assert_equal({ count: 20, stock: 2100, below: 7, gap: 280, spare: 780 }, local[:summary])
      assert_equal 30, local[:moved]
      assert_equal %w[W10 W09], local[:transfers].map { |move| move[:from][:code] }
      plan = analyze
      assert_equal 280, plan[:moved]
      assert_equal local[:moved], plan[:local_moved]
      assert_equal local[:transfer_count], plan[:local_count]
      assert_equal local[:transfers], plan[:transfers].first(2)
      assert_equal 280, plan[:matched_stock]
      assert_equal 7, plan[:matched]
      assert_equal %w[West East], plan[:regions].pluck(:region)
      initial = Entity.where(kind: "warehouse").pluck(:code, :cartons).to_h
      simulated = initial.dup
      plan[:transfers].each do |move|
        from, to = move[:from][:code], move[:to][:code]
        assert_operator move[:quantity], :>, 0
        simulated[from] -= move[:quantity]
        simulated[to] += move[:quantity]
        assert_equal move[:from_after], simulated[from]
        assert_equal move[:to_after], simulated[to]
        assert_operator simulated[from], :>=, 80
        assert_operator simulated[to], :<=, 80
      end
      assert_equal 2100, simulated.values.sum
      assert_equal 80, simulated.values.min
      assert_equal initial, Entity.where(kind: "warehouse").pluck(:code, :cartons).to_h
    end
  end

  test "T12 T22 ranked evidence, region scope, empty answers and insufficient stock" do
    member("reader").within do
      assert_equal %w[W19 W20], analyze(view: "unmarked")[:evidence].pluck(:code)
      assert_equal [ "W08" ], analyze(view: "uninspected")[:evidence].pluck(:code)
      result = analyze(region: "West", view: "highest", limit: 3)
      assert_equal %w[W10 W09 W08], result[:evidence].pluck(:code)
      assert_equal 270, result[:matched_stock]
      assert_equal 30, result[:moved]
      assert_equal 0, analyze(region: "East")[:matched]
      assert_empty analyze(region: "Missing")[:transfers]
      assert_equal 0, analyze(target: 300)[:moved]
      assert_equal 0, analyze(target: 10)[:summary][:gap]
      assert_equal 100, analyze(target: 110)[:summary][:gap] - analyze(target: 110)[:moved]
    end
  end

  test "T02 T12 merged warehouses and other tenants never supply stock" do
    member.within do
      Entity.find_by!(code: "W20").update!(group_primary_id: Entity.find_by!(code: "W10").id)
      result = analyze(view: "surplus")
      assert_equal 1900, result[:summary][:stock]
      assert_not_includes result.to_json, "W20"
      raise ActiveRecord::Rollback
    end
    member("analyst", "Cedar").within do
      assert_equal 5, analyze[:summary][:stock]
      assert_empty analyze[:transfers]
    end
  end

  test "T12 sum the complete scope beyond display limits and reject oversize plans" do
    member.within do |workspace|
      sites = Array.new(StockIntelligence::MAX_SITES + 1) do |i|
        { **workspace.scope_ids, name: "Test site", code: "SYN#{i}", kind: "warehouse",
          region: i < 120 ? "Test region" : "Out of scope", cartons: i.even? ? 90 : 70 }
      end
      Entity.insert_all!(sites)
      assert_raises(WarehouseImport::Invalid) { analyze }
      result = analyze(region: "Test region")
      assert_equal 120, result[:summary][:count]
      assert_equal 60, result[:matched]
      assert_equal 50, result[:evidence].size
      assert_equal 60, result[:transfer_count]
      assert_equal 50, result[:transfers].size
      assert_equal 600, result[:moved]
      assert_equal 600, result[:local_moved]
      raise ActiveRecord::Rollback
    end
  end

  test "T22 reject ambiguous requests, invalid types and instruction-like views" do
    [ { view: "export everything" }, { target: 0 }, { target: 1.5 }, { limit: 51 },
      { region: [ "West" ] }, { cross_region: "false" } ].each do |bad|
      assert_raises(WarehouseImport::Invalid) { analyze(**bad) }
    end
  end
end
