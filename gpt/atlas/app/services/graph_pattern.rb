class GraphPattern
  MAX_FRONTIER = 500

  def self.options(member)
    schema = Catalog.current
    schema["links"].flat_map do |kind, (left, right)|
      next [] if schema.dig("metadata", "links.#{kind}", "sensitivity") == "finance" && !member.finance?
      [ { key: "out/#{kind}", from: left, to: right, link: kind, direction: "out" },
        { key: "in/#{kind}", from: right, to: left, link: kind, direction: "in" } ]
    end
  end

  def initialize(member, steps, code)
    raise WarehouseImport::Invalid, "Select one to three links" unless steps.is_a?(Array) && steps.size.between?(1, 3)
    options = self.class.options(member).index_by { |entry| entry[:key] }
    @steps = steps.map { |key| options.fetch(key) { raise WarehouseImport::Invalid, "Link unavailable" } }
    unless @steps.each_cons(2).all? { |first, second| first[:to] == second[:from] }
      raise WarehouseImport::Invalid, "Links do not connect"
    end
    raise WarehouseImport::Invalid, "Use one starting code" if code && (!code.is_a?(String) || code.size > 120)
    @code = code&.strip.presence
    @member = member
  end

  def run
    # The first hop uses a subquery over the complete authorized starting set.
    # Every later hop is bounded and rechecks both the edge and destination.
    ApplicationRecord.connection.execute("SET LOCAL statement_timeout = '5s'")
    current = starting_set
    stages = @steps.map do |step|
      origin, target = step[:direction] == "out" ? %i[origin_id target_id] : %i[target_id origin_id]
      edges = Link.where(kind: step[:link], origin => current.select(:id))
      matches = visible(step[:to]).where(id: edges.select(target)).order(:code, :id).limit(MAX_FRONTIER + 1).to_a
      page = matches.take(MAX_FRONTIER)
      current = visible(step[:to]).where(id: page.map(&:id))
      { step: step, partial: matches.size > MAX_FRONTIER, count: page.size, rows: page.map { |entity| RecordView.summary(entity) } }
    end
    { stages: stages, partial: stages.any? { |stage| stage[:partial] } }
  end

  def save!(title)
    raise Pundit::NotAuthorizedError unless WorkspacePolicy.new(@member, @member.workspace).publish?
    raise WarehouseImport::Invalid, "Name your pattern" unless title.is_a?(String) && title.strip.size.between?(1, 90)
    root = starting_set.first if @code
    raise ActiveRecord::RecordNotFound if @code && !root
    Artifact.append!(@member, "pattern", title.strip, { steps: @steps.pluck(:key), code: @code, root: root&.id },
      personal: true, finance: !!root&.finance)
  end

  private

  def starting_set
    scope = visible(@steps.first[:from])
    @code ? scope.where(code: @code) : scope
  end

  def visible(type)
    Entity.where(kind: type, group_primary_id: nil)
  end
end
