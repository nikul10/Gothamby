class LimitAccountWrites < ActiveRecord::Migration[8.1]
  def up
    execute <<~SQL
      ALTER TABLE users ENABLE ROW LEVEL SECURITY;
      ALTER TABLE users FORCE ROW LEVEL SECURITY;
      CREATE POLICY sign_in ON users FOR SELECT USING (true);
      CREATE POLICY invitation ON users FOR INSERT WITH CHECK (
        EXISTS(SELECT FROM access_codes c WHERE c.email=users.email AND c.role IS NOT NULL
          AND c.expires_at>statement_timestamp() AND c.redeemed_at IS NULL)
      );
      CREATE POLICY recovery ON users FOR UPDATE USING (
        EXISTS(SELECT FROM access_codes c WHERE c.email=users.email AND c.role IS NULL
          AND c.expires_at>statement_timestamp() AND c.redeemed_at IS NULL)
      );
    SQL
  end
end
