class ScopeReadChecks < ActiveRecord::Migration[8.1]
  def up
    # Scalar subqueries let PostgreSQL check the current session once per
    # statement. Tenant, workspace and finance labels still apply to each row.
    space = "(SELECT nullif(current_setting('atlas.workspace',true),'')::uuid)"
    actor = "(SELECT nullif(current_setting('atlas.actor',true),'')::uuid)"
    member = "m.workspace_id = #{space} AND m.user_id = #{actor} AND m.active"
    rule = <<~SQL
      tenant_id = (SELECT nullif(current_setting('atlas.tenant',true),'')::uuid)
      AND workspace_id = #{space}
      AND EXISTS (SELECT FROM memberships m WHERE #{member}
        AND m.role IN ('reader','analyst','publisher','steward'))
      AND (NOT finance OR EXISTS (SELECT FROM memberships m WHERE #{member} AND m.finance))
    SQL
    %w[entities links].each do |table|
      execute "ALTER POLICY permitted ON #{table} USING (#{rule}) WITH CHECK (#{rule})"
      execute <<~SQL
        ALTER POLICY valid_member ON #{table} USING (
          workspace_id = #{space} AND EXISTS (SELECT FROM memberships m WHERE #{member}
            AND NOT m.denied AND (m.expires_at IS NULL OR m.expires_at > statement_timestamp()))
        )
      SQL
    end
  end
end
