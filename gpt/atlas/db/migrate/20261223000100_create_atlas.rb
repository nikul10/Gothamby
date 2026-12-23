class CreateAtlas < ActiveRecord::Migration[8.1]
  def up
    create_table :tenants, id: :uuid do |t|
      t.string :name, null: false, index: { unique: true }
    end
    create_table :workspaces, id: :uuid do |t|
      t.references :tenant, type: :uuid, null: false, foreign_key: true
      t.string :name, null: false
      t.bigint :watermark, null: false, default: 0
      t.index [ :tenant_id, :id ], unique: true
      t.index [ :tenant_id, :name ], unique: true
    end
    create_table :users, id: :uuid do |t|
      t.string :email, null: false, index: { unique: true }
      t.string :password_digest, null: false
      t.timestamps
    end
    create_table :sessions, id: :uuid do |t|
      t.references :user, type: :uuid, foreign_key: true, null: false
      t.datetime :expires_at, null: false
      t.timestamps
    end
    create_table :memberships, id: :uuid do |t|
      t.references :user, type: :uuid, foreign_key: true, null: false
      t.references :workspace, type: :uuid, foreign_key: true, null: false
      t.string :role, null: false
      t.boolean :finance, null: false, default: false
      t.boolean :active, null: false, default: true
      t.index [ :workspace_id, :user_id ], unique: true
    end

    scoped :batches do |t|
      t.string :digest, null: false
      t.string :status, null: false, default: "review"
      t.jsonb :mapping, null: false
      t.jsonb :warnings, default: []
      t.text :source, null: false
      t.index [ :workspace_id, :digest ], unique: true
    end
    scoped :entities do |t|
      t.string :kind, null: false
      t.string :code, null: false
      t.string :name, null: false
      t.string :region
      t.integer :cartons
      t.st_point :location, geographic: true, srid: 4326
      t.date :inspection
      t.uuid :batch_id
      t.integer :ordinal
      t.index [ :workspace_id, :kind, :code ], unique: true
      t.index :location, using: :gist
      t.check_constraint "cartons >= 0"
    end
    reference :entities, :batch_id, :batches
    scoped :links do |t|
      t.uuid :origin_id, null: false
      t.uuid :target_id, null: false
      t.string :kind, null: false
      t.index [ :origin_id, :target_id, :kind ], unique: true
    end
    reference :links, :origin_id, :entities
    reference :links, :target_id, :entities
    scoped :artifacts do |t|
      t.string :kind, null: false
      t.string :title, null: false
      t.uuid :author_id, null: false
      t.jsonb :body, null: false
      t.bigint :watermark, null: false
    end
    scoped :events do |t|
      t.uuid :actor_id, null: false
      t.string :action, null: false
      t.uuid :resource_id
      t.string :command
      t.string :fingerprint
      t.bigint :watermark, null: false
      t.index [ :workspace_id, :actor_id, :command ], unique: true
    end
    execute "REVOKE UPDATE, DELETE ON events, artifacts FROM atlas_app"
    execute "REVOKE INSERT, UPDATE, DELETE ON memberships, tenants, users, schema_migrations FROM atlas_app"
    execute "REVOKE INSERT, UPDATE, DELETE ON workspaces FROM atlas_app"
    execute "GRANT UPDATE (watermark) ON workspaces TO atlas_app"
  end

  private

  def scoped(name)
    create_table name, id: :uuid do |t|
      t.uuid :tenant_id, null: false
      t.uuid :workspace_id, null: false
      t.boolean :finance, default: false, null: false
      t.bigint :revision, default: 1, null: false
      t.timestamps
      t.index [ :tenant_id, :workspace_id, :id ], unique: true
      yield t
    end
    add_foreign_key name, :workspaces, column: [ :tenant_id, :workspace_id ], primary_key: [ :tenant_id, :id ]
    rule = <<~SQL
      tenant_id = nullif(current_setting('atlas.tenant',true),'')::uuid AND
      workspace_id = nullif(current_setting('atlas.workspace',true),'')::uuid AND
      EXISTS (SELECT 1 FROM memberships m
        WHERE m.workspace_id = #{name}.workspace_id AND m.active
        AND m.user_id = nullif(current_setting('atlas.actor',true),'')::uuid
        AND (NOT #{name}.finance OR m.finance)
        AND m.role IN (#{name == :events ? "'auditor','analyst','publisher','steward'" : "'reader','analyst','publisher','steward'"}))
    SQL
    execute "ALTER TABLE #{name} ENABLE ROW LEVEL SECURITY"
    execute "ALTER TABLE #{name} FORCE ROW LEVEL SECURITY"
    execute "CREATE POLICY permitted ON #{name} USING (#{rule}) WITH CHECK (#{rule})"
  end

  def reference(table, key, parent)
    add_foreign_key table, parent, column: [ :tenant_id, :workspace_id, key ], primary_key: [ :tenant_id, :workspace_id, :id ]
  end
end
