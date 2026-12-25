class Workspace < ApplicationRecord
  belongs_to :tenant
  has_many :memberships

  # Demo identifiers are fixed by db/seeds.rb. Membership and row
  # policies, independent of the interface, enforce tenant boundaries.
  def portal
    return name if %w[Police CID Defence].include?(name) && tenant.name == "ATLAS #{name} Training"
    "Logistics"
  end

  def scope_ids
    { tenant_id: tenant_id, workspace_id: id }
  end
end
