abort "Local only" unless Rails.env.development? || Rails.env.test?
file = Rails.root.join("tmp", "demo-#{Rails.env}.json")
FileUtils.mkdir_p(file.dirname)
roles = %w[analyst reader publisher steward auditor administrator]
unless file.exist?
  File.write(file, roles.index_with { SecureRandom.urlsafe_base64(18) }.to_json, mode: "wx", perm: 0600)
end
File.chown(Rails.root.stat.uid, Rails.root.stat.gid, file) if Process.uid.zero?
credentials = JSON.parse(file.read)
ApplicationRecord.transaction do
  { "Northstar Logistics" => %w[Showcase Sandbox], "Cedar Test" => [ "Cedar" ] }.each do |name, spaces|
    tenant = Tenant.find_or_create_by!(name: name)
    spaces.each do |space|
      ws = Workspace.find_or_create_by!(tenant: tenant, name: space)
      roles.each do |role|
        user = User.find_or_create_by!(email: "#{role}@example.invalid") { |u| u.password = credentials.fetch(role) }
        Membership.find_or_create_by!(workspace: ws, user: user) do |m|
          m.role = role
          m.can_export = %w[analyst publisher].include?(role)
          m.finance = role == "analyst"
        end
      end
      next if space == "Sandbox" || Entity.exists?(**ws.scope_ids)
      if space == "Cedar"
        Entity.create!(**ws.scope_ids, kind: "warehouse", code: "W01", name: "Cedar Depot", cartons: 5)
      else
        WarehouseImport.new(ws, Fixture.csv).publish
        Fixture.link_shipment(ws)
      end
    end
  end
end

require_relative "agency_demo"
ApplicationRecord.transaction do
  %w[Police CID Defence].each do |name|
    tenant = Tenant.find_or_create_by!(name: "ATLAS #{name} Training")
    ws = Workspace.find_or_create_by!(tenant: tenant, name: name)
    roles.each do |role|
      user = User.find_by!(email: "#{role}@example.invalid")
      Membership.find_or_create_by!(workspace: ws, user: user) { |membership| membership.role = role }
    end
    AgencyDemo.populate(ws)
  end
end
