class ProvisionPilotAccounts < ActiveRecord::Migration[8.1]
  def up
    create_table :access_codes, id: :uuid do |t|
      t.references :workspace, type: :uuid, null: false, foreign_key: true
      t.string :email, null: false
      t.string :role
      t.string :digest, null: false, index: { unique: true }
      t.datetime :expires_at, null: false
      t.datetime :redeemed_at
      t.timestamps
    end
    add_column :workspaces, :legal_hold, :boolean, default: false, null: false
    add_column :workspaces, :retain_days, :integer, default: 365, null: false
    add_index :entities, [ :workspace_id, :code, :id ]
    add_index :links, [ :workspace_id, :origin_id ]
    execute <<~SQL
      GRANT UPDATE (legal_hold, retain_days) ON workspaces TO atlas_app;
      ALTER TABLE access_codes ENABLE ROW LEVEL SECURITY;
      ALTER TABLE access_codes FORCE ROW LEVEL SECURITY;
      CREATE POLICY provision ON access_codes FOR INSERT WITH CHECK (
        (role IS NULL AND EXISTS (SELECT FROM users u JOIN memberships m ON m.user_id=u.id
          WHERE m.workspace_id=access_codes.workspace_id AND u.email=access_codes.email AND m.active))
        OR (role IN ('reader','analyst','steward','publisher','auditor') AND EXISTS (
          SELECT FROM memberships m WHERE m.workspace_id=access_codes.workspace_id AND m.active AND NOT m.denied
          AND m.role='administrator' AND m.user_id=nullif(current_setting('atlas.actor',true),'')::uuid))
      );
      CREATE POLICY redeem ON access_codes FOR SELECT USING (digest=current_setting('atlas.code',true));
      CREATE POLICY consume ON access_codes FOR UPDATE USING (digest=current_setting('atlas.code',true)
        AND redeemed_at IS NULL AND expires_at > statement_timestamp())
        WITH CHECK (redeemed_at IS NOT NULL);
      REVOKE DELETE,UPDATE ON access_codes FROM atlas_app;
      GRANT UPDATE (redeemed_at, updated_at) ON access_codes TO atlas_app;
      GRANT INSERT ON users, memberships TO atlas_app;
      GRANT UPDATE (password_digest,updated_at) ON users TO atlas_app;
      CREATE POLICY enroll ON memberships FOR INSERT WITH CHECK (
        EXISTS(SELECT FROM access_codes c JOIN users u ON u.email=c.email
          WHERE c.workspace_id=memberships.workspace_id AND c.role=memberships.role
          AND c.expires_at>statement_timestamp() AND c.redeemed_at IS NULL AND u.id=memberships.user_id)
        AND NOT finance AND NOT can_export
      );
    SQL
  end
end
