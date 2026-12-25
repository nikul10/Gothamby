require_relative "test_helper"

class OpenapiTest < ActiveSupport::TestCase
  test "T01 T24 every Rails API route has an operation in the published specification" do
    api = YAML.safe_load_file(Rails.root.join("docs/openapi.yaml"))
    operations = api.fetch("paths").flat_map do |path, methods|
      methods.keys.map { |method| [ method.upcase, path ] }
    end
    prefix = api.fetch("servers").first.fetch("url")
    actual = Rails.application.routes.routes.filter_map do |route|
      path = route.path.spec.to_s.delete_suffix("(.:format)")
      next unless path.start_with?("#{prefix}/")
      [ route.verb, path.delete_prefix(prefix).gsub(/:(\w+)/, '{\1}') ]
    end
    # The Rails optional format suffix also permits the reviewed PDF route.
    actual << [ "GET", "/artifacts/{id}.pdf" ]
    assert_equal actual.sort, operations.sort
  end
end
