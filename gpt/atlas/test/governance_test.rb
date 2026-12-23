require_relative "test_helper"

class GovernanceTest < ActiveSupport::TestCase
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
