Rails.application.configure do
  # bin/db migrates both databases as owner. Tests run with no schema privileges.
  config.active_record.maintain_test_schema = false
  config.cache_store = :memory_store
  config.consider_all_requests_local = true
  config.action_dispatch.show_exceptions = :rescuable
end
