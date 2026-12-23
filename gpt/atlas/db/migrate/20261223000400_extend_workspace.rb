class ExtendWorkspace < ActiveRecord::Migration[8.1]
  def up
    add_column :artifacts, :stream_id, :uuid, null: false, default: -> { "gen_random_uuid()" }
    add_column :artifacts, :private_to, :uuid
    add_index :artifacts, [ :workspace_id, :stream_id, :revision ], unique: true
    add_index :artifacts, [ :workspace_id, :kind, :created_at ]
    add_column :memberships, :epoch, :bigint, default: 1, null: false
    add_column :memberships, :can_export, :boolean, default: false, null: false
    add_column :memberships, :expires_at, :datetime
    add_column :memberships, :denied, :boolean, default: false, null: false
    add_column :batches, :source_format, :string, default: "csv", null: false
    add_column :batches, :original, :binary
    add_column :batches, :source_digest, :string
    add_column :entities, :group_primary_id, :uuid
    add_foreign_key :entities, :entities, column: [ :tenant_id, :workspace_id, :group_primary_id ], primary_key: [ :tenant_id, :workspace_id, :id ]
    add_index :entities, :group_primary_id
    add_index :events, [ :workspace_id, :watermark ]
    execute <<~SQL
      UPDATE memberships SET can_export = true WHERE role IN ('publisher','analyst');
      UPDATE artifacts SET private_to = author_id WHERE kind = 'filter';
      CREATE POLICY personal ON artifacts AS RESTRICTIVE USING
        (private_to IS NULL OR private_to = nullif(current_setting('atlas.actor',true),'')::uuid);
      CREATE POLICY admin_log ON events FOR ALL USING (
        workspace_id = nullif(current_setting('atlas.workspace',true),'')::uuid AND
        tenant_id = nullif(current_setting('atlas.tenant',true),'')::uuid AND
        EXISTS (SELECT FROM memberships m WHERE m.workspace_id = events.workspace_id
          AND m.user_id = nullif(current_setting('atlas.actor',true),'')::uuid
          AND m.active AND m.role = 'administrator' AND events.actor_id = m.user_id)
      );
      ALTER POLICY writer_insert ON events WITH CHECK (actor_id = nullif(current_setting('atlas.actor',true),'')::uuid);
      GRANT UPDATE (active, finance, denied, epoch, expires_at, can_export) ON memberships TO atlas_app;
      ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
      CREATE POLICY authentication ON memberships FOR SELECT USING (true);
      CREATE POLICY admin_edit ON memberships FOR UPDATE USING (
        workspace_id = nullif(current_setting('atlas.workspace',true),'')::uuid AND
        user_id <> nullif(current_setting('atlas.actor',true),'')::uuid AND
        current_setting('atlas.manage',true) = 'yes'
      );
    SQL
    %w[entities links batches artifacts events].each do |table|
      execute <<~SQL
        CREATE POLICY valid_member ON #{table} AS RESTRICTIVE USING (
          EXISTS (SELECT FROM memberships m WHERE m.workspace_id = #{table}.workspace_id
            AND m.user_id = nullif(current_setting('atlas.actor',true),'')::uuid AND m.active
            AND NOT m.denied AND (m.expires_at IS NULL OR m.expires_at > statement_timestamp()))
        )
      SQL
    end
  end
end
