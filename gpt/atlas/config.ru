require_relative "config/environment"
WebDatabase.prepare!
run Rails.application
Rails.application.load_server
