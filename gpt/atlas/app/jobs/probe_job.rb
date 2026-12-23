class ProbeJob < ActiveJob::Base
  def perform
    ApplicationRecord.connection.select_value("SELECT postgis_version()")
    Rails.root.join("tmp", "probe-#{job_id}").write("ok")
  end
end
