require_relative "boot"
require "rails"
%w[active_model active_job active_record action_controller action_view rails/test_unit].each { |lib| require "#{lib}/railtie" }
require "action_cable/engine"
Bundler.require(*Rails.groups)

module Atlas
  class Application < Rails::Application
    config.load_defaults 8.1
    config.active_record.schema_format = :sql
    config.active_record.dump_schema_after_migration = false
    config.active_job.queue_adapter = :solid_queue
    config.session_store :cookie_store, key: "_atlas", same_site: :lax, httponly: true
    config.filter_parameters += %i[password token file csv email source evidence title note seal description subject question pages]
    config.log_level = :warn
    config.eager_load = true
    config.public_file_server.enabled = true
    config.action_controller.allow_forgery_protection = true
  end
end
