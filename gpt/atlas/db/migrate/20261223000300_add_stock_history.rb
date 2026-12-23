class AddStockHistory < ActiveRecord::Migration[8.1]
  def up
    create_table :stock_counts, id: :uuid do |t|
      t.uuid :tenant_id, null: false
      t.uuid :workspace_id, null: false
      t.uuid :entity_id, null: false
      t.uuid :actor_id
      t.bigint :revision, null: false
      t.date :effective_on, null: false
      t.integer :cartons, null: false
      t.text :reason, null: false
      t.timestamps
      t.check_constraint "cartons >= 0 AND revision > 0"
      t.index [ :entity_id, :revision ], unique: true
      t.index [ :entity_id, :effective_on, :created_at ]
    end
    add_foreign_key :stock_counts, :entities, column: [ :tenant_id, :workspace_id, :entity_id ], primary_key: [ :tenant_id, :workspace_id, :id ]
    add_foreign_key :stock_counts, :users, column: :actor_id
    execute <<~SQL
      INSERT INTO stock_counts (tenant_id, workspace_id, entity_id, revision, effective_on, cartons, reason, created_at, updated_at)
        SELECT tenant_id, workspace_id, id, revision, created_at::date, cartons, 'Initial count', created_at, created_at
        FROM entities WHERE kind='warehouse' AND cartons IS NOT NULL;
      ALTER TABLE stock_counts ENABLE ROW LEVEL SECURITY;
      ALTER TABLE stock_counts FORCE ROW LEVEL SECURITY;
      CREATE POLICY visible_source ON stock_counts USING (
        EXISTS (SELECT 1 FROM entities WHERE entities.id = stock_counts.entity_id)
      ) WITH CHECK (
        EXISTS (SELECT 1 FROM entities WHERE entities.id = stock_counts.entity_id)
        AND EXISTS (SELECT 1 FROM memberships m WHERE m.workspace_id = stock_counts.workspace_id AND m.active
          AND m.user_id = nullif(current_setting('atlas.actor',true),'')::uuid AND m.role IN ('analyst','steward'))
      );
      REVOKE DELETE, UPDATE ON stock_counts FROM atlas_app;
      REVOKE DELETE ON entities, batches, links FROM atlas_app;
    SQL
    %w[entities links batches artifacts events].each do |table|
      %w[INSERT UPDATE].each do |operation|
        predicate = <<~SQL
          EXISTS (SELECT 1 FROM memberships m
            WHERE m.workspace_id = #{table}.workspace_id AND m.active
            AND m.user_id = nullif(current_setting('atlas.actor',true),'')::uuid
            AND m.role IN ('analyst','steward','publisher'))
        SQL
        using = operation == "UPDATE" ? "USING (#{predicate})" : ""
        execute "CREATE POLICY writer_#{operation.downcase} ON #{table} AS RESTRICTIVE FOR #{operation} #{using} WITH CHECK (#{predicate})"
      end
    end
  end
end
