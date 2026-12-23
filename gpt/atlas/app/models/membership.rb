class Membership < ApplicationRecord
  belongs_to :workspace
  belongs_to :user

  scope :current, -> { where(active: true, denied: false).where("memberships.expires_at IS NULL OR memberships.expires_at > ?", Time.current) }

  def permitted?
    active? && !denied? && (!expires_at || expires_at.future?)
  end

  def within
    ApplicationRecord.uncached do
      ApplicationRecord.transaction do
        reload
        raise Pundit::NotAuthorizedError unless permitted?
        # The SQL query cache does not include transaction-local RLS context.
        self.class.connection.exec_query(<<~SQL, "Bind workspace", [ workspace.tenant_id, workspace_id, user_id ])
          SELECT set_config('atlas.tenant', $1, true),
                 set_config('atlas.workspace', $2, true),
                 set_config('atlas.actor', $3, true)
        SQL
        yield workspace
      end
    end
  end
end
