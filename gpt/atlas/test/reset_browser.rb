abort "Not test" unless Rails.env.test? && ApplicationRecord.connection.current_database == "atlas_test"
ws = Workspace.find_by!(tenant: Tenant.find_by!(name: "Northstar Logistics"), name: "Sandbox")
ApplicationRecord.transaction do
  [ ImportRun, StockCount, Link, Artifact, Event, Entity, Batch ].each { |klass| klass.where(**ws.scope_ids).delete_all }
  ws.update!(watermark: 0)
end
