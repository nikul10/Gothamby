# Deliberately omit paths, bind values, headers and response bodies.
ActiveSupport::Notifications.subscribe("sql.active_record") do
  scope = ActiveSupport::IsolatedExecutionState[:atlas_metrics]
  scope[:sql] += 1 if scope
end
ActiveSupport::Notifications.subscribe("process_action.action_controller") do |event|
  scope = ActiveSupport::IsolatedExecutionState.delete(:atlas_metrics)
  next unless scope
  payload = event.payload
  sample = scope.merge(operation: "#{payload[:controller]}##{payload[:action]}",
    duration_ms: event.duration.round(2), status: payload[:status] || 500)
  Rails.logger.warn(sample.to_json) if sample[:status].to_i >= 400 || sample[:duration_ms] >= 400
end
