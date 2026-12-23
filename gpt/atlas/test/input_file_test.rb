require_relative "test_helper"

class InputFileTest < ActiveSupport::TestCase
  def input(bytes, format)
    InputFile.new(Base64.strict_encode64(bytes), format)
  end

  test "T11 imports flat JSON and points, retains original bytes, rejects nested values and non-points" do
    row = { warehouse_code: "T11", name: "Test", region: "West", stock_cartons: 12 }
    assert_equal "12", CSV.parse(input([ row ].to_json, "json").csv, headers: true)[0]["stock_cartons"]
    feature = { type: "Feature", properties: row, geometry: { type: "Point", coordinates: [ 72, 23 ] } }
    bytes = { type: "FeatureCollection", features: [ feature ] }.to_json
    file = input(bytes, "geojson")
    member.within do |ws|
      receipt = WarehouseImport.new(ws, file.csv, {}, file: file).publish
      assert_equal bytes, Batch.find(receipt[:id]).original
      assert_equal 72, Entity.find_by!(code: "T11").location.x
      raise ActiveRecord::Rollback
    end
    assert_raises(WarehouseImport::Invalid) { input(bytes.sub("Point", "Polygon"), "geojson").csv }
    assert_raises(WarehouseImport::Invalid) { input('[{"a":[]}]', "json").csv }
  end

  test "T11 XLSX normal values and formula refusal" do
    assert_equal "stock_cartons\n42\n", input(File.binread("test/values.xlsx"), "xlsx").csv
    assert_raises(WarehouseImport::Invalid) { input(File.binread("test/formula.xlsx"), "xlsx").csv }
  end
end
