class Workspace < ApplicationRecord
  belongs_to :tenant

  def scope_ids
    { tenant_id: tenant_id, workspace_id: id }
  end
end
