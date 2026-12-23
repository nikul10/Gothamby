ENV["RAILS_ENV"] = "test"
require_relative "../config/environment"
require "rails/test_help"
abort "Run bin/db before testing" if ApplicationRecord.connection_pool.migration_context.needs_migration?

class ActiveSupport::TestCase
  self.use_transactional_tests = false
  def member(role = "analyst", space = "Showcase")
    Membership.joins(:workspace).where(role: role, workspaces: { name: space }).first!
  end
end
