class ShellController < ApplicationController
  def index
    ViteRuby.instance.manifest.refresh
  end

  def ready
    db = ApplicationRecord.connection
    healthy = db.select_value("SELECT postgis_version()").present? && !db.pool.migration_context.needs_migration?
    head healthy ? :ok : :service_unavailable
  rescue ActiveRecord::ActiveRecordError
    head :service_unavailable
  end
end
