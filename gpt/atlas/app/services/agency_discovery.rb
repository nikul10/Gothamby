# All retrieval uses the current membership's RLS-bound transaction. No
# generated SQL, provider calls or commands are accepted from the classifier.
class AgencyDiscovery
  PAGE = 10
  TEXT = <<~SQL.squish.freeze
    concat_ws(chr(10), title, stream_id::text, body->>'note', body->>'action',
      body->>'state', body->>'category', body->>'priority', body->>'desk', body->>'family',
      body#>>'{media,tag}', body#>>'{follow_up,subject}', (SELECT string_agg(page, chr(10)) FROM jsonb_array_elements_text(body->'pages') AS page),
      jsonb_path_query_array(body, '$.exhibits[*].seal')::text,
      jsonb_path_query_array(body, '$.exhibits[*].description')::text)
  SQL
  MODELS = AgencyIntent::EXAMPLES.keys.to_h { |portal| [ portal, AgencyIntent.new(portal) ] }.freeze

  def initialize(member)
    @member = member
    @library = AgencyLibrary.new(member)
    @portal = member.workspace.portal
    @now = Time.current.utc
  end

  def call(input)
    question = input[:question]
    mode = input[:mode]
    page = input.fetch(:page, 1)
    scope = input.fetch(:scope, "all")
    invalid unless %w[ask search].include?(mode) && %w[all records history documents video].include?(scope)
    invalid unless page.is_a?(Integer) && page.between?(1, 10_000)
    invalid unless question.is_a?(String) && question.size <= 200 && !question.include?("\u0000")
    invalid if question.blank? && (mode == "ask" || scope != "documents")
    @page = page
    @terms = []
    return search(question, scope, filters: input) if mode == "search"
    model = MODELS.fetch(@portal)
    age = @portal == "Police" && question.match(/\b(?:over|longer than|more than|at least)\s+(\d{1,4})\s+(hour|day)s?\b/i)
    text = age ? question.sub(age[0], "") : question
    intent = model.predict(text)
    if age && intent == :waiting && age[1].to_i.positive?
      @hours = age[1].to_i * (age[2].downcase == "day" ? 24 : 1)
      @inclusive = age[0].downcase.start_with?("at least")
    elsif age
      intent = nil
    end
    return report(intent) if intent
    words = question.downcase.scan(/[[:alnum:]]+(?:-[[:alnum:]]+)*/).reject { |w| AgencyIntent::STOP.include?(w) || %w[document documents say says mention mentions contain contains when where according].include?(w) }.uniq
    return result(@library.visible.none, "I cannot verify that question. Try a suggested question or search for a specific phrase.", "unsupported") unless words.size.between?(1, 10)
    @question = question.match?(/\b(what|how|when|where|why)\b/i)
    search(words.join(" "), "all", fallback: true)
  end

  private

  def search_date(value)
    return if value.nil? || value == ""
    invalid unless value.is_a?(String) && value.match?(/\A[0-9]{4}-[0-9]{2}-[0-9]{2}\z/)
    date = Date.iso8601(value)
    invalid unless date.year.positive?
    Time.utc(date.year, date.month, date.day)
  rescue Date::Error
    invalid
  end

  def search(question, scope, fallback: false, filters: {})
    rows = case scope
    when "records" then @library.records.heads
    when "documents" then @library.visible.where(kind: AgencyLibrary::DOCUMENT)
    when "history" then @library.records.where.not(id: @library.records.heads.select(:id))
    when "video" then @library.records.where("body->>'action' = 'Video observation'")
    else @library.visible
    end
    first = search_date(filters[:from])
    last = search_date(filters[:through])
    raise WarehouseImport::Invalid, "Start date must be on or before the end date." if first && last && first > last
    rows = rows.where("created_at >= ?", first) if first
    rows = rows.where("created_at < ?", last + 1.day) if last
    match = filters.fetch(:match, "all")
    invalid unless %w[any all].include?(match)
    raise WarehouseImport::Invalid, "Close the quoted phrase." if question.count('"').odd?
    @terms = question.downcase.scan(/"([^"]*)"|([^"\s]+)/).flatten.compact.map(&:strip).uniq
    invalid if @terms.length > 12 || @terms.any?(&:blank?)
    predicates = @terms.map do |term|
      rows.where("#{TEXT} ILIKE ?", "%#{ApplicationRecord.sanitize_sql_like(term)}%")
    end
    rows = predicates.reduce { |combined, clause| match == "any" ? combined.or(clause) : combined.and(clause) } || rows
    response = result(rows, fallback ? "I cannot verify a direct answer. Review these keyword matches." : "Search results", fallback ? "lookup" : "search")
    cite_passage(response, rows) if fallback && @question && @page == 1 && @terms.length >= 2
    response
  end

  # Only quote a complete sentence if it contains every question term.
  # Look inside the returned citations only. No text is interpreted as an instruction.
  def cite_passage(response, rows)
    citations = response[:sources].select { |s| s[:kind] == AgencyLibrary::DOCUMENT }.index_by { |s| s[:id] }
    return if citations.empty?
    candidates = []
    rows.where(id: citations.keys).each do |doc|
      doc.body.fetch("pages").each_with_index do |page, index|
        page.split(/(?<=[.!?])\s+|\n+/).each do |line|
          sentence = line.strip
          next unless sentence.size.between?(4, 320)
          tokens = sentence.downcase.scan(/[[:alnum:]]+(?:-[[:alnum:]]+)*/)
          next unless (@terms - tokens).empty?
          candidates << [ tokens.size, doc.id, index + 1, sentence ]
        end
      end
    end
    return if candidates.empty?
    _, id, page, sentence = candidates.min
    source = citations.fetch(id)
    source.merge!(excerpt: sentence, page: page)
    response[:sources].unshift(response[:sources].delete(source))
    response.merge!(mode: "passage", answer: sentence)
  end

  def report(intent)
    rows = @library.records.heads
    case intent
    when :waiting
      rows = rows.where("body->>'state' = 'New'")
      if @hours
        opened = @library.records.where(revision: 1)
        opened = @inclusive ? opened.where(created_at: ..(@now - @hours.hours)) : opened.where("created_at < ?", @now - @hours.hours)
        rows = rows.where(stream_id: opened.select(:stream_id))
      end
      suffix = @hours ? " for #{@inclusive ? 'at least' : 'over'} #{@hours} hours" : ""
      result(rows, "Reports waiting for first desk assignment#{suffix}")
    when :urgent
      result(rows.where("body->>'state' <> 'Resolved' AND body->>'priority' = 'Urgent'"), "Open urgent reports")
    when :open
      result(rows.where("body->>'state' NOT IN ('Closed','Resolved')"), @portal == "Police" ? "Unresolved reports" : "Open files")
    when :missing
      result(rows.where("body->>'state' = 'Open' AND jsonb_array_length(body->'exhibits') = 0"), "Open files without registered exhibits. Check whether evidence is expected.")
    when :transfers
      result(rows.where("jsonb_path_exists(body, '$.exhibits[*].pending')"), "Files with outstanding transfer offers")
    when :maintenance
      service = rows.where("body->>'state' = 'Service'")
      hours = service.sum(Arel.sql("(body->>'hours')::int"))
      result(service, "Units in service · #{hours} estimated workshop hours")
    when :ready
      result(rows.where("body->>'state' = 'Ready'"), "Equipment marked ready")
    when :mine, :overdue, :soon
      active = rows.where("body#>>'{follow_up,state}' IN ('Assigned','Accepted')")
      if intent == :soon
        result(active.where("(body#>>'{follow_up,due}')::timestamptz BETWEEN ? AND ?", @now, @now + 24.hours), "Active follow-ups due in the next 24 hours")
      elsif intent == :mine
        result(active.where("body#>>'{follow_up,owner}' = ?", @member.id), "Active follow-ups assigned to you")
      else
        result(active.where("(body#>>'{follow_up,due}')::timestamptz < ?", @now), "Overdue active follow-ups")
      end
    when :today
      changes = @library.records.where(created_at: @now.beginning_of_day..@now)
      result(changes, "Today in UTC · #{changes.where(revision: 1).count} new records · #{changes.where.not(revision: 1).count} updates")
    when :video
      result(@library.records.where("body->>'action' = 'Video observation'"), "Recorded video observations")
    else invalid
    end
  end

  def result(rows, answer, mode = "report")
    total = rows.count
    items = rows.order(created_at: :desc, id: :asc).offset((@page - 1) * PAGE).limit(PAGE).to_a
    current = @library.records.heads.where(stream_id: items.map(&:stream_id)).pluck(:id)
    {
      mode: mode, answer: answer, total: total, page: @page, now: @now, watermark: @member.workspace.watermark,
      sources: items.map do |row|
        excerpt, page = excerpt_for(row)
        row.slice(:id, :kind, :stream_id, :title, :revision, :created_at).merge(
          current: current.include?(row.id) || row.kind == AgencyLibrary::DOCUMENT,
          label: row.body["format"] || [ row.body["action"], row.body["state"] ].join(" · "), excerpt: excerpt, page: page
        )
      end
    }
  end

  def excerpt_for(row)
    b = row.body
    lines = b["pages"] || [ [ b["note"], b.dig("follow_up", "subject"), b["desk"], b["priority"], b["family"],
      b["hours"] && "#{b['hours']} h", b.dig("media", "tag"), *Array(b["exhibits"]).map { |e| "#{e['seal']} #{e['description']}" } ].compact.join(" · ") ]
    best = lines.each_index.max_by { |i| @terms.count { |term| lines[i].downcase.include?(term) } }
    text = lines[best].squish
    start = [ (@terms.filter_map { |term| text.downcase.index(term) }.min || 0) - 56, 0 ].max
    [ (start > 0 ? "…" : "") + text[start, 240].to_s + (text.length > start + 240 ? "…" : ""), b["pages"] ? best + 1 : nil ]
  end

  def invalid
    raise WarehouseImport::Invalid, "Use a question up to 200 characters or up to 12 search terms."
  end
end
