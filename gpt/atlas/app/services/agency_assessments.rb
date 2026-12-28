# Assessments are analyst judgments. Keep them separate from source documents
# so the next review can't cite its own conclusions as independent evidence.
class AgencyAssessments
  KIND = "agency_assessment"
  RATINGS = %w[Supports Conflicts Neutral Unclear].freeze
  PAGE = 12

  def initialize(member, stream)
    @member = member
    @policy = WorkspacePolicy.new(member, member.workspace)
    raise Pundit::NotAuthorizedError unless @policy.read?
    @library = AgencyLibrary.new(member)
    @history = @library.records.where(stream_id: stream)
    @head = @history.order(revision: :desc).first!
    @saved = Artifact.where(kind: KIND, workspace_id: member.workspace_id).where("body->>'stream' = ?", @head.stream_id)
  end

  def list(input)
    page = input.fetch(:page, "1")
    invalid unless page.is_a?(String) && page.match?(/\A[1-9]\d{0,5}\z/)
    total = @saved.count
    number = page.to_i.clamp(1, [ 1, total.ceildiv(PAGE) ].max)
    rows = @saved.order(watermark: :desc, id: :desc).limit(PAGE).offset((number - 1) * PAGE)
    { total: total, page: number, items: rows.map { |row| row.slice(:id, :created_at, :body) } }
  end

  def save(input)
    raise Pundit::NotAuthorizedError unless @policy.publish?
    invalid unless input[:record_id] == @head.id && input[:reviewed] == true
    hypotheses = input[:hypotheses]
    invalid unless hypotheses.is_a?(Array) && hypotheses.size.between?(2, 4)
    names = hypotheses.map { |name| text(name, 100) }
    invalid unless names.map(&:downcase).uniq.size == names.size
    invalid unless %w[Low Moderate High].include?(input[:confidence])
    question = text(input[:question], 180)
    body = { question: question, hypotheses: names, confidence: input[:confidence],
      judgment: text(input[:judgment], 1200), gap: text(input[:gap], 600),
      stream: @head.stream_id, record_id: @head.id, revision: @head.revision,
      actor: @member.id, rows: evidence(input[:rows], names.size) }
    Artifact.append!(@member, KIND, question, body)
  end

  private

  def evidence(rows, columns)
    invalid unless rows.is_a?(Array) && rows.size.between?(1, 12)
    ids = rows.map do |row|
      invalid unless row.respond_to?(:key?) && row[:id].is_a?(String) && AgencyHandovers::UUID.match?(row[:id])
      row[:id]
    end
    invalid unless ids.uniq.size == ids.size
    docs = @library.visible.where(kind: AgencyLibrary::DOCUMENT)
      .where("body->>'record_id' IN (?)", @history.select("id::text"))
      .where("body->>'format' <> ?", AgencyReview::FORMAT)
    sources = @history.or(docs).where(id: ids).index_by(&:id)
    rows.map do |row|
      source = sources[row[:id]]
      ratings = row[:ratings]
      invalid unless source && ratings.is_a?(Array) && ratings.size == columns && (ratings - RATINGS).empty?
      document = source.kind == AgencyLibrary::DOCUMENT
      { id: source.id, title: source.title, stream_id: source.stream_id, revision: source.revision,
        action: document ? source.body["format"] : source.body["action"], document: document,
        note: text(row[:note], 400), ratings: ratings }
    end
  end

  def text(value, limit)
    invalid unless value.is_a?(String) && !value.include?("\u0000") && value.strip.size.between?(1, limit)
    value.strip
  end

  def invalid
    raise WarehouseImport::Invalid, "Check the current record, distinct hypotheses, linked citations, ratings and review notes."
  end
end
