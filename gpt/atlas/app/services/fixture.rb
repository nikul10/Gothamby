class Fixture
  def self.csv(range = 1..20, remap: false)
    CSV.generate do |csv|
      csv << WarehouseImport::FIELDS.map { |f| remap && f == "stock_cartons" ? "inventory" : f }
      range.each do |i|
        suffix = format("%02d", i)
        csv << [ "W#{suffix}", "Depot #{suffix}", i <= 10 ? "West" : "East", i * 10,
          ("72.#{suffix}" if i <= 18), ("23.#{suffix}" if i <= 18), i == 8 ? "2026-02-30" : "2026-01-01" ]
      end
    end
  end

  def self.link_shipment(workspace)
    scope = workspace.scope_ids
    warehouse = Entity.find_by!(**scope, code: "W01")
    shipment = Entity.create!(**scope, code: "S01", name: "West transfer", kind: "shipment")
    Link.create!(**scope, origin_id: warehouse.id, target_id: shipment.id, kind: "dispatched")
    1.upto(3) do |i|
      invoice = Entity.create!(**scope, code: "I0#{i}", name: "Freight invoice #{i}", kind: "invoice", finance: i == 3)
      Link.create!(**scope, origin_id: shipment.id, target_id: invoice.id, kind: "billed", finance: invoice.finance)
    end
  end
end
