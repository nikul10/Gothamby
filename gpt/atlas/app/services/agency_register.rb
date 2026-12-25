# Separate immutable record streams inside each training tenant. The active
# membership determines which schema and transitions apply to every request.
class AgencyRegister
  KINDS = { "Police" => "incident", "CID" => "case_file", "Defence" => "equipment" }.freeze
  DESKS = [ "Intake", "Community desk", "Property office", "Traffic desk" ].freeze
  CATEGORIES = [ "Public assistance", "Lost property", "Traffic report", "Service request" ].freeze
  FAMILIES = [ "Power", "Medical", "Water", "Transport" ].freeze

  def initialize(member)
    @member = member
    @kind = KINDS.fetch(member.workspace.portal) { raise Pundit::NotAuthorizedError }
  end

  def current_records
    Artifact.where(kind: @kind).heads.order(Arel.sql("CASE WHEN body #>> '{follow_up,state}' IN ('Assigned','Accepted') THEN 0 ELSE 1 END"), created_at: :desc, id: :asc)
  end

  def overview
    rows = current_records.limit(501).to_a
    { items: rows.first(500).map { |item| entry(item) }, partial: rows.size > 500,
      desks: DESKS, families: FAMILIES, categories: CATEGORIES, custodians: custodians.map { |m| { id: m.id, label: label(m) } },
      owners: AgencyFollowUp.candidates(@member).map { |m| { id: m.id, label: label(m) } },
      member: @member.id, watermark: @member.workspace.watermark }
  end

  def history(stream)
    Artifact.where(kind: @kind, stream_id: stream).order(revision: :desc).limit(50).map { |item| entry(item) }
  end

  def calendar_record(id)
    Artifact.where(kind: @kind).heads.find(id)
  end

  def create(input)
    title = text(input, :title, 100)
    body = case @kind
    when "incident"
      { category: choice(input, :category, CATEGORIES), priority: choice(input, :priority, %w[Routine Urgent]),
        desk: "Intake", state: "New" }
    when "case_file"
      { state: "Open", exhibits: [] }
    when "equipment"
      { family: choice(input, :family, FAMILIES), state: "Ready" }
    end
    save(title, body, "Registered", text(input, :note))
  end

  def change(id, input)
    current = Artifact.where(kind: @kind).heads.find_by!(id: id)
    body = current.body.deep_dup
    body.delete("media")
    action = input[:operation]
    if AgencyFollowUp::OPERATIONS.include?(action)
      body.delete("last_seal")
      AgencyFollowUp.new(@member).apply(body, input)
      return save(current.title, body, action, text(input, :note), current)
    end
    if [ "Resolve", "Close file" ].include?(action) && AgencyFollowUp::OPEN.include?(body.dig("follow_up", "state"))
      raise WarehouseImport::Invalid, "Complete or cancel the active follow-up first."
    end
    if action == "Video observation"
      invalid if %w[Closed Resolved].include?(body["state"])
      body.delete("last_seal")
      source = text(input, :source, 64)
      invalid unless source == "training-flight-v1" || source.match?(/\A[a-f0-9]{64}\z/)
      time = input[:time_ms]
      limit = source == "training-flight-v1" ? 30_000 : 14_400_000
      invalid unless time.is_a?(Integer) && time.between?(0, limit)
      body["media"] = { "source" => source, "time_ms" => time, "tag" => choice(input, :tag, [ "Review", "Visibility", "Condition", "Scene change" ]) }
      return save(current.title, body, action, text(input, :note), current)
    end
    case @kind
    when "incident" then incident(body, action, input)
    when "case_file" then case_file(body, action, input)
    when "equipment" then equipment(body, action, input)
    end
    save(current.title, body, action, text(input, :note), current)
  end

  private

  def entry(item)
    item.slice(:id, :title, :stream_id, :revision, :created_at, :body)
  end

  def save(title, body, action, note, previous = nil)
    body = body.stringify_keys.merge("action" => action, "note" => note, "by" => label(@member))
    Artifact.append!(@member, @kind, title, body, previous: previous)
  end

  def incident(body, action, input)
    case action
    when "Assign", "Hand over"
      invalid unless body["state"] == (action == "Assign" ? "New" : "Assigned")
      body["desk"] = choice(input, :desk, DESKS.drop(1) - [ body["desk"] ])
      body["state"] = "Assigned"
    when "Resolve"
      invalid unless body["state"] == "Assigned"
      body["state"] = "Resolved"
    else invalid
    end
  end

  def case_file(body, action, input)
    invalid unless body["state"] == "Open"
    exhibits = body.fetch("exhibits")
    case action
    when "Register exhibit"
      invalid if exhibits.size >= 50
      seal = text(input, :seal, 32).upcase
      invalid unless seal.match?(/\A[A-Z0-9-]+\z/) && exhibits.none? { |e| e["seal"] == seal }
      exhibits << { "seal" => seal, "description" => text(input, :description, 100), "holder" => @member.id }
      body["last_seal"] = seal
    when "Offer transfer", "Accept transfer", "Cancel transfer"
      exhibit = exhibits.find { |e| e["seal"] == input[:seal] }
      invalid unless exhibit
      custody(exhibit, action, input)
      body["last_seal"] = exhibit["seal"]
    when "Close file"
      raise Pundit::NotAuthorizedError unless @member.role == "publisher"
      invalid if exhibits.any? { |e| e["pending"] }
      body["state"] = "Closed"
      body.delete("last_seal")
    else invalid
    end
  end

  def custody(exhibit, action, input)
    if action == "Accept transfer"
      raise Pundit::NotAuthorizedError unless exhibit["pending"] == @member.id
      exhibit["holder"] = exhibit.delete("pending")
    else
      raise Pundit::NotAuthorizedError unless exhibit["holder"] == @member.id
      if action == "Cancel transfer"
        invalid unless exhibit.delete("pending")
      else
        recipient = custodians.find { |m| m.id == input[:recipient] }
        invalid unless recipient && recipient.user_id != @member.user_id && !exhibit["pending"]
        exhibit["pending"] = recipient.id
      end
    end
  end

  def equipment(body, action, input)
    case action
    when "Schedule service"
      invalid unless body["state"] == "Ready"
      hours = input[:hours]
      invalid unless hours.is_a?(Integer) && hours.between?(1, 72)
      body.merge!("state" => "Service", "hours" => hours)
    when "Complete service"
      invalid unless body["state"] == "Service"
      body["state"] = "Ready"
      body.delete("hours")
    else invalid
    end
  end

  def custodians
    return [] unless @kind == "case_file"
    @custodians ||= Membership.current.where(workspace_id: @member.workspace_id, role: %w[analyst publisher]).order(:role, :id).to_a
  end

  def label(member)
    "#{member.role.capitalize} · #{member.id.first(8)}"
  end

  def choice(input, key, allowed)
    value = input[key]
    invalid unless allowed.include?(value)
    value
  end

  def text(input, key, max = 500)
    value = input[key]
    invalid unless value.is_a?(String) && value.strip.length.between?(1, max) && !value.include?("\u0000")
    value.strip
  end

  def invalid
    raise WarehouseImport::Invalid, "Check the selected action, required fields and current record status."
  end
end
