# Fictional shelter water exercise. Uses only the current workspace's Water
# equipment. Scenario assumptions never change the service register.
class ReliefExercise
  KIND = "relief_exercise"
  LIMITS = {
    people: 1..100_000, litres: 1..100, capacity: 1..10_000_000, stock: 0..10_000_000,
    output: 0..10_000, bays: 0..6, outage: 0..72, delivery: 0..10_000_000,
    arrival: 1..72, delay: 0..72, hours: [ 24, 48, 72 ]
  }.freeze

  STRESS = { step: [ 2, 4, 6, 12 ], backup: 0..72, buffer: 0..10_000_000 }.freeze

  def initialize(member)
    @member = member
    @workspace = member.workspace
    @policy = WorkspacePolicy.new(member, @workspace)
    raise Pundit::NotAuthorizedError unless @workspace.portal == "Defence" && @policy.read?
    @saved = Artifact.where(workspace_id: @workspace.id, kind: KIND)
  end

  def preview(input)
    # Older clients and saved exercise snapshots have no stress settings.
    limits = STRESS.keys.any? { |key| input.key?(key) } ? LIMITS.merge(STRESS) : LIMITS
    settings = limits.to_h do |key, range|
      value = input[key]
      invalid unless value.is_a?(Integer) && range.include?(value)
      [ key, value ]
    end
    invalid if settings[:stock] + settings.fetch(:buffer, 0) > settings[:capacity]
    at = Time.current.utc.beginning_of_hour.iso8601
    snapshot = simulate(settings, at)
    if @policy.publish?
      token = verifier.generate([ settings, at, @workspace.watermark ], purpose: purpose, expires_in: 10.minutes)
    end
    { snapshot: snapshot, token: token }
  end

  def save(input)
    raise Pundit::NotAuthorizedError unless @policy.publish?
    note = input[:note]
    invalid unless input[:reviewed] == true && note.is_a?(String) && note.strip.length.between?(1, 800) && !note.include?("\u0000")
    token = input[:token]
    invalid unless token.is_a?(String) && token.bytesize.between?(1, 4096)
    settings, at, watermark = verifier.verified(token, purpose: purpose)
    unless settings && watermark == @workspace.watermark
      raise WarehouseImport::Invalid, "Exercise expired or changed. Run the comparison again."
    end
    snapshot = simulate(settings.symbolize_keys, at)
    Artifact.append!(@member, KIND, "Shelter water · #{at}", { snapshot: snapshot, note: note.strip, actor: @member.id })
  end

  def history
    @saved.order(watermark: :desc).limit(20).pluck(:id, :created_at, Arel.sql("body->>'actor'")).map do |id, time, actor|
      { id: id, created_at: time, actor: actor }
    end
  end

  def read(id)
    @saved.find(id).body
  end

  private

  def simulate(settings, at)
    equipment = water_units(settings[:bays])
    returns = equipment.filter_map { |item| item[:finish] }.tally
    snapshot = { settings: settings, at: at, watermark: @workspace.watermark, equipment: equipment,
      baseline: forecast(settings, returns, 0, 0),
      disruption: forecast(settings, returns, settings[:outage], settings[:delay]) }
    snapshot[:stress] = stress_test(settings, returns) if settings[:step]
    snapshot
  end

  def stress_test(s, returns)
    # Collapse equivalent timings outside the horizon, including delivery-free runs.
    outages = axis(s[:outage], s[:step], s[:hours])
    last_delay = s[:delivery].zero? ? 0 : [ 0, s[:hours] - s[:arrival] ].max
    delays = axis(s[:delay], s[:step], last_delay)
    buffered = s.merge(stock: s[:stock] + s[:buffer])
    outages.product(delays).map do |outage, delay|
      { outage: outage, delay: delay,
        original: summary(forecast(s, returns, outage, delay)),
        contingency: summary(forecast(buffered, returns, outage, delay, backup: s[:backup])) }
    end
  end

  def axis(center, step, limit)
    (-2..2).map { |i| ([ center, limit ].min + step * i).clamp(0, limit) }.uniq
  end

  def summary(result)
    gaps = result[:points].each_index.select { |i| result[:points][i][:missing].positive? }
    result.except(:points).merge(gaps: gaps)
  end

  def water_units(bays)
    # Filter after choosing heads, so an old Service revision never reappears.
    rows = AgencyRegister.new(@member).current_records.where(workspace_id: @workspace.id)
      .where("body->>'family' = 'Water'").limit(501).to_a
    if rows.size > 500
      raise WarehouseImport::Invalid, "This exercise supports up to 500 water units. No partial estimate was made."
    end
    ends = Array.new(bays, 0)
    rows.sort_by { |r| [ r.body.fetch("hours", 0), r.stream_id ] }.map do |r|
      ready = r.body.fetch("state") == "Ready"
      duration = ready ? 0 : r.body.fetch("hours")
      finish = 0 if ready
      if !ready && bays.positive?
        bay = ends.index(ends.min)
        finish = ends[bay] += duration
      end
      { id: r.id, title: r.title, revision: r.revision, hours: duration, finish: finish }
    end
  end

  # Work in 24ths of a litre to avoid accumulating rounding error. Deliveries
  # enter storage first. Production serves demand directly, then refills storage.
  def forecast(s, returns, outage, delay, backup: 0)
    capacity = s[:capacity] * 24
    stock = s[:stock] * 24
    demand = s[:people] * s[:litres]
    lost = unmet = 0
    ready = 0
    points = Array.new(s[:hours]) do |h|
      ready += returns.fetch(h, 0)
      delivery = h == s[:arrival] + delay ? s[:delivery] * 24 : 0
      stored = [ stock + delivery, capacity ].min
      lost += stock + delivery - stored
      production = h >= backup && h < outage ? 0 : ready * s[:output]
      balance = stored + production * 24 - demand
      missing = [ -balance, 0 ].max
      unmet += missing
      lost += [ balance - capacity, 0 ].max
      stock = balance.clamp(0, capacity)
      { stock: litres(stock), missing: litres(missing), production: production, ready: ready, delivered: delivery / 24 }
    end
    { points: points, unmet: litres(unmet), overflow: litres(lost), shortage_hours: points.count { |p| p[:missing].positive? } }
  end

  def litres(value)
    (value / 24.0).round(2)
  end

  def verifier
    Rails.application.message_verifier(:relief_exercise)
  end

  def purpose
    [ "shelter-v1", @workspace.id, @member.id, @member.epoch ].join("/")
  end

  def invalid
    raise WarehouseImport::Invalid, "Check exercise inputs, tank capacity and the review confirmation."
  end
end
