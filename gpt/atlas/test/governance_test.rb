require_relative "test_helper"

class GovernanceTest < ActiveSupport::TestCase
  test "T19 retention is an aggregate for the current administrator only" do
    query = "SELECT * FROM public.atlas_retention_preview()"
    counts = -> { ApplicationRecord.connection.select_all(query).to_a }
    analyst = member
    administrator = member("administrator")
    baseline = administrator.within { counts.call }
    analyst.within do
      assert_empty counts.call
      report = Artifact.append!(analyst, "report", "Confidential name", { rows: [ RecordView.summary(Entity.find_by!(code: "W01")) ] })
      member("administrator", "Sandbox").within do
        assert_empty Artifact.where(id: report.id)
      end
      administrator.within do
        refute Artifact.exists?(id: report.id)
        inventory = counts.call
        assert_not_includes inventory.to_json, report.id
        assert_not_includes inventory.to_json, report.title
        prior = baseline.find { |row| row["category"] == "Publications" } || {}
        result = inventory.find { |row| row["category"] == "Publications" }
        assert_equal prior["revisions"].to_i + 1, result["revisions"]
        assert_equal prior["dependencies"].to_i + 1, result["dependencies"]
      end
      raise ActiveRecord::Rollback
    end
  end

  test "T03 T05 property revisions keep units, source and precision after retirement" do
    steward = member("steward")
    steward.within do |ws|
      row = Entity.find_by!(code: "W01")
      preview = Catalog.preview(type: "warehouse", key: "capacity", data_type: "decimal", unit: "kg")
      first = Artifact.append!(steward, "schema", "Catalog", preview[:schema])
      ws.increment!(:watermark)
      field = CatalogField.new(steward, row)
      assert_empty field.list.first[:history]
      assert_raises(WarehouseImport::Invalid) { field.record!("capacity", "NaN", "Manifest") }
      assert_raises(ActiveRecord::RecordNotFound) { field.record!("stock_cartons", "80", "Wrong field") }
      field.record!("capacity", "9007199254740993.12345", "Initial manifest")
      field.record!("capacity", "995.25", "Revised manifest")
      assert_equal [ "995.25", "9007199254740993.12345" ], field.list.first[:history].map { |r| r.dig("body", "value") }
      assert_equal "kg", field.list.first[:unit]
      retired = Catalog.preview(type: "warehouse", key: "capacity", data_type: "retire")
      assert_equal 1, retired[:affected]
      Artifact.append!(steward, "schema", "Catalog", retired[:schema], previous: first)
      current = CatalogField.new(steward, row)
      assert current.list.first[:retired]
      assert_equal 2, current.list.first[:history].size
      assert_raises(WarehouseImport::Invalid) { current.record!("capacity", "997.1", "Retry") }
      assert_raises(WarehouseImport::Invalid) { Catalog.preview(type: "warehouse", key: "stock_cartons", data_type: "retire") }
      raise ActiveRecord::Rollback
    end
  end

  test "T03 T19 protected custom property values are absent without Finance" do
    steward = member("steward")
    steward.within do
      definition = Catalog.preview(type: "warehouse", key: "budget", data_type: "decimal", sensitivity: "finance")
      Artifact.append!(steward, "schema", "Catalog", definition[:schema])
      site = Entity.find_by!(code: "W01")
      assert_empty CatalogField.new(steward, site).list
      assert_raises(ActiveRecord::RecordNotFound) { CatalogField.new(steward, site).record!("budget", "100", "Quote") }
      reader = member("reader")
      reader.within do
        assert_empty CatalogField.new(reader, site).list
        assert_raises(Pundit::NotAuthorizedError) { CatalogField.new(reader, site).record!("budget", "100", "Quote") }
      end
      raise ActiveRecord::Rollback
    end
  end

  test "T03 published additions preserve past schema and reject incompatible changes" do
    steward = member("steward")
    steward.within do
      proposal = Catalog.preview(type: "warehouse", key: "capacity", data_type: "integer", unit: "cartons")
      assert_includes proposal[:addition], "cartons"
      link = Catalog.preview(type: "warehouse", key: "sent", data_type: "link", target: "shipment", cardinality: "one_to_many")
      assert_equal "one_to_many", link.dig(:schema, "metadata", "links.sent", "cardinality")
      assert_raises(WarehouseImport::Invalid) { Catalog.preview(type: "warehouse", key: "note", data_type: "text", unit: "kg") }
      assert_equal 20, proposal[:affected]
      assert_nil Catalog.current["types"]["warehouse"]["capacity"]
      Artifact.append!(steward, "schema", "Catalog", proposal[:schema])
      assert_equal "integer", Catalog.current.dig("types", "warehouse", "capacity")
      assert_raises(WarehouseImport::Invalid) { Catalog.preview(type: "warehouse", key: "capacity", data_type: "date") }
      raise ActiveRecord::Rollback
    end
  end

  test "T02 admin can revoke but cannot inspect entity data, restored grants leave unrelated workspaces untouched" do
    admin = member("administrator")
    reader = member("reader")
    assert_equal 23, reader.within { Entity.count }
    begin
      admin.within do
        assert_equal 0, Entity.count
        Membership.connection.execute("SELECT set_config('atlas.manage', 'yes', true)")
        reader.update!(denied: true)
      end
      assert_raises(Pundit::NotAuthorizedError) { reader.within { Entity.count } }
      assert_equal 1, member("reader", "Cedar").within { Entity.count }
    ensure
      admin.within do
        Membership.connection.execute("SELECT set_config('atlas.manage', 'yes', true)")
        reader.reload.update!(denied: false)
      end
    end
  end
end
