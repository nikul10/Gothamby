# Every connection has a visible source. Shared field values describe context
# only and are deliberately excluded from the generated report.
class AgencyReview
  PAGE = 12
  GROUPS = %w[all records documents tasks video].freeze
  FORMAT = "ATLAS report"

  def initialize(member, stream)
    @member = member
    @library = AgencyLibrary.new(member)
    @portal = member.workspace.portal
    @history = @library.records.where(stream_id: stream)
    @head = @history.order(revision: :desc).first!
    @body = @head.body
    @docs = @library.visible.where(kind: AgencyLibrary::DOCUMENT)
      .where("body->>'record_id' IN (?)", @history.select("id::text"))
    @inputs = @docs.where("body->>'format' <> ?", FORMAT)
    @reports = @docs.where("body->>'format' = ?", FORMAT)
  end

  def overview
    last_base = @reports.order(created_at: :desc, id: :asc).first&.body&.fetch("record_id")
    {
      reported_revision: last_base && @history.find(last_base).revision,
      record: summary(@head), watermark: @member.workspace.watermark,
      connections: connections, draft: draft, documents: @inputs.count, reports: @reports.count,
      saved: @reports.order(created_at: :desc, id: :asc).limit(8).map do |item|
        summary(item).merge(base: item.body["record_id"])
      end
    }
  end

  def compare(params)
    first, last = params.values_at(:from, :to)
    unless [ first, last ].all? { |value| value.is_a?(String) && value.match?(/\A[1-9]\d{0,8}\z/) } && first.to_i < last.to_i
      raise WarehouseImport::Invalid, "Choose two revisions in chronological order."
    end
    earlier, later = @history.where(revision: [ first, last ]).order(:revision).to_a
    raise ActiveRecord::RecordNotFound unless earlier && later
    before = fields(earlier.body)
    after = fields(later.body)
    changes = (before.keys | after.keys).filter_map do |label|
      { label: label, before: before[label], after: after[label] } unless before[label] == after[label]
    end
    { earlier: summary(earlier), later: summary(later), changes: changes }
  end

  def timeline(params)
    group = params.fetch(:group, "all")
    order = params.fetch(:order, "desc")
    number = params.fetch(:page, "1")
    unless GROUPS.include?(group) && %w[asc desc].include?(order) && number.is_a?(String) && number.match?(/\A[1-9]\d{0,4}\z/)
      raise WarehouseImport::Invalid, "Invalid timeline filter"
    end
    scope = case group
    when "all" then @history.or(@docs)
    when "records" then @history
    when "documents" then @docs
    when "tasks" then @history.where("body->>'action' IN (?)", AgencyFollowUp::OPERATIONS)
    when "video" then @history.where("body->>'action' = 'Video observation'")
    end
    term = params.fetch(:q, "")
    unless term.is_a?(String) && term.size <= 120 && !term.include?("\u0000")
      raise WarehouseImport::Invalid, "Use up to 120 characters."
    end
    if term.present?
      scope = scope.where("concat_ws(chr(10), #{AgencyDiscovery::TEXT}, body->>'by', body->>'format') ILIKE ?",
        "%#{ApplicationRecord.sanitize_sql_like(term.strip)}%")
    end
    direction = order == "asc" ? :asc : :desc
    items = scope.order(created_at: direction, revision: direction, id: direction).limit(PAGE).offset((number.to_i - 1) * PAGE)
    { page: number.to_i, total: scope.count, events: items.map { |row| event(row) } }
  end

  def save(input)
    raise Pundit::NotAuthorizedError unless WorkspacePolicy.new(@member, @member.workspace).publish?
    note = input[:note]
    unless input[:reviewed] == true && input[:record_id] == @head.id && note.is_a?(String) && note.size <= 1200 && !note.include?("\u0000")
      raise WarehouseImport::Invalid, "Review the latest record and use up to 1,200 characters."
    end
    report = draft
    text = report[:text]
    text += "\n\nReviewer note\n#{note.strip}" if note.present?
    Artifact.append!(@member, AgencyLibrary::DOCUMENT, report[:title],
      { "pages" => [ text ], "format" => FORMAT, "record_id" => @head.id, "references" => report[:references] })
  end

  private

  def fields(body)
    data = { "Status" => body["state"], "Desk" => body["desk"], "Service hours" => body["hours"]&.to_s }
    body.fetch("exhibits", []).each do |e|
      data["#{e['seal']} · Exhibit"] = e["description"]
      data["#{e['seal']} · Holder"] = e["holder"]
      data["#{e['seal']} · Offered to"] = e["pending"]
    end
    if (task = body["follow_up"])
      data.merge!("Follow-up" => task["subject"], "Task status" => task["state"], "Owner" => task["owner"], "Due" => task["due"])
    end
    if (media = body["media"])
      data["Observation"] = "#{media['tag']} · #{media['time_ms']} ms · #{media['source']}"
    end
    data.merge("Action" => body["action"], "Recorded by" => body["by"], "Note" => body["note"])
  end

  def summary(row)
    row.slice(:id, :title, :stream_id, :revision, :created_at)
  end

  def event(row)
    doc = row.kind == AgencyLibrary::DOCUMENT
    body = row.body
    summary(row).merge(action: doc ? body["format"] : body["action"], document: doc,
      detail: doc ? row.title : body["note"], state: doc ? "Saved" : body["state"],
      actor: doc ? nil : body["by"], seal: body["last_seal"], task: body["action"].to_s.end_with?("follow-up") ? body.dig("follow_up", "subject") : nil)
  end

  def edge(source, type, label, detail, relation)
    { id: source.id, stream_id: source.stream_id, revision: source.revision,
      type: type, label: label, detail: detail, relation: relation }
  end

  def connections
    list = []
    case @portal
    when "Police"
      list << edge(@head, "Desk", @body["desk"], @body["state"], "Current desk")
      list << edge(@head, "Category", @body["category"], @body["priority"], "Category")
    when "CID"
      list << edge(@head, "File", @body["state"], "#{@body['exhibits'].size} registered exhibits", "File status")
      @body.fetch("exhibits").each do |e|
        list << edge(@head, "Exhibit", e["seal"], e["description"], e["pending"] ? "In transfer" : "Registered")
      end
    when "Defence"
      list << edge(@head, "Family", @body["family"], "Relief equipment", "Equipment family")
      list << edge(@head, "Workshop", @body["state"], @body["hours"] ? "#{@body['hours']} estimated hours" : "Available", "Service status")
    end
    if (task = @body["follow_up"])
      list << edge(@head, "Task", task["subject"], task["due"], task["state"])
    end
    @inputs.order(created_at: :desc, id: :asc).limit(12).each do |doc|
      list << edge(doc, "Document", doc.title, doc.body["format"], "Pinned document")
    end
    @history.where("body->>'action' = 'Video observation'").order(revision: :desc).limit(6).each do |item|
      list << edge(item, "Video", item.body.dig("media", "tag"), item.body["note"], "Observation")
    end
    related.each do |other|
      list << edge(other, "Record", other.title, other.body["state"], relationship(other.body))
    end
    list
  end

  def related
    others = @library.records.heads.where.not(stream_id: @head.stream_id)
    rows = case @portal
    when "Police"
      others.where("body->>'category' = ? OR body->>'desk' = ?", @body["category"], @body["desk"])
    when "Defence"
      others.where("body->>'family' = ?", @body["family"])
    when "CID"
      seals = @body.fetch("exhibits").pluck("seal")
      return [] if seals.empty?
      others.where("EXISTS (SELECT 1 FROM jsonb_array_elements(body->'exhibits') AS ex WHERE ex->>'seal' IN (?))", seals)
    end
    rows.order(created_at: :desc, id: :asc).limit(12)
  end

  def relationship(other)
    case @portal
    when "Police"
      other["category"] == @body["category"] ? "Same category" : "Same desk"
    when "CID"
      "Shared label · #{(@body['exhibits'].pluck('seal') & other['exhibits'].pluck('seal')).first}"
    when "Defence"
      "Same family"
    end
  end

  def draft
    title = { "Police" => "Incident handover", "CID" => "Custody review", "Defence" => "Service brief" }.fetch(@portal)
    facts = case @portal
    when "Police"
      [ "Priority · #{@body['priority']} / #{@body['category']}", "Desk · #{@body['desk']}",
       "Handovers · #{@history.where("body->>'action' = 'Hand over'").count}" ]
    when "CID"
      exhibits = @body.fetch("exhibits")
      [ "Registered exhibits · #{exhibits.length}", "Awaiting receipt · #{exhibits.count { |e| e['pending'] }}",
        "Seal labels · #{exhibits.pluck('seal').join(', ').presence || 'None registered'}" ]
    when "Defence"
      [ "Equipment family · #{@body['family']}", "Current service estimate · #{@body['hours'] ? "#{@body['hours']} hours" : 'No active service'}",
        "Completed services · #{@history.where("body->>'action' = 'Complete service'").count}" ]
    end
    task = @body["follow_up"]
    facts << "Follow-up · #{task['subject']} / #{task['state']} / due #{task['due']}" if task
    events = @history.order(revision: :desc).limit(10).to_a.reverse
    docs = @inputs.order(created_at: :desc, id: :asc).limit(6).to_a
    lines = [ "#{@portal} training workspace · #{@head.stream_id.first(8).upcase} · r#{@head.revision}",
      @head.title, "Status · #{@body['state']}", *facts, "",
      "Recent changes · #{events.size} of #{@head.revision} revisions" ]
    refs = []
    events.each do |row|
      label = "r#{row.revision}"
      refs << { id: row.id, label: label, title: row.body["action"] }
      lines << "[#{label}] #{row.created_at.utc.iso8601} · #{row.body['action']} · #{row.body['by']}"
      lines << row.body["note"]
    end
    lines += [ "", "Linked documents · #{docs.size} of #{@inputs.count}" ]
    docs.each_with_index do |doc, i|
      label = "D#{i + 1}"
      refs << { id: doc.id, label: label, title: doc.title }
      lines << "[#{label}] #{doc.title} · #{doc.body['format']}"
    end
    { title: "#{title} · #{@head.title}".truncate(120), text: lines.join("\n"), references: refs }
  end
end
