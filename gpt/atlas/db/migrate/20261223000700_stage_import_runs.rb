class StageImportRuns < ActiveRecord::Migration[8.1]
  def change
    create_table :import_runs, id: :uuid do |t|
      t.references :tenant, :workspace, :user, type: :uuid, null: false, foreign_key: true
      t.integer :epoch, null: false
      t.string :status, null: false, default: "queued"
      t.string :digest, null: false
      t.jsonb :payload, null: false
      t.jsonb :receipt
      t.string :failure
      t.timestamps
    end
    execute <<~SQL
      ALTER TABLE import_runs ENABLE ROW LEVEL SECURITY;
      ALTER TABLE import_runs FORCE ROW LEVEL SECURITY;
      CREATE POLICY owner_access ON import_runs USING (
        workspace_id=nullif(current_setting('atlas.workspace',true),'')::uuid AND
        tenant_id=nullif(current_setting('atlas.tenant',true),'')::uuid AND
        user_id=nullif(current_setting('atlas.actor',true),'')::uuid AND
        EXISTS (SELECT FROM memberships m JOIN workspaces w ON w.id=m.workspace_id
          WHERE m.workspace_id=import_runs.workspace_id AND m.user_id=import_runs.user_id AND m.active
          AND w.tenant_id=import_runs.tenant_id AND NOT m.denied AND m.role IN ('analyst','steward')
          AND (m.expires_at IS NULL OR m.expires_at>statement_timestamp()))
      );
      REVOKE DELETE ON import_runs FROM atlas_app;
    SQL
  end
end
