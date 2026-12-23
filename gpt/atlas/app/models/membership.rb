class Membership < ApplicationRecord
  belongs_to :workspace
  belongs_to :user

  def within
    ApplicationRecord.transaction do
      reload
      raise Pundit::NotAuthorizedError unless active?
      db = self.class.connection
      { tenant: workspace.tenant_id, workspace: workspace_id, actor: user_id }.each do |key, value|
        db.execute("SELECT set_config('atlas.#{key}', #{db.quote(value)}, true)")
      end
      ApplicationRecord.uncached { yield workspace }
    end
  end
end
