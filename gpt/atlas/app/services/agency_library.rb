class AgencyLibrary
  DOCUMENT = "agency_document"
  FORMATS = [ "Text", "PDF", "Image OCR", "PDF with OCR" ].freeze

  def initialize(member)
    @member = member
    @kind = AgencyRegister::KINDS.fetch(member.workspace.portal) { raise Pundit::NotAuthorizedError }
  end

  def save(input)
    raise Pundit::NotAuthorizedError unless WorkspacePolicy.new(@member, @member.workspace).publish?
    title, pages, format = input.values_at(:title, :pages, :format)
    invalid unless title.is_a?(String) && title.strip.size.between?(1, 120) && !title.match?(/[[:cntrl:]]/)
    invalid unless FORMATS.include?(format) && pages.is_a?(Array) && pages.size.between?(1, 12)
    invalid unless pages.all? { |page| page.is_a?(String) && !page.include?("\u0000") }
    invalid unless pages.sum(&:length) <= 60_000 && pages.any?(&:present?) && input[:reviewed] == true
    body = { "pages" => pages, "format" => format }
    if input[:record_id].present?
      invalid unless input[:record_id].is_a?(String)
      item = records.heads.find(input[:record_id])
      body["record_id"] = item.id
    end
    Artifact.append!(@member, DOCUMENT, title.strip, body)
  end

  def source(id)
    row = visible.find(id)
    linked = records.find_by(id: row.body["record_id"]) if row.kind == DOCUMENT && row.body["record_id"]
    data = row.slice(:id, :stream_id, :title, :revision, :created_at, :kind, :body)
    data[:linked] = linked&.slice(:id, :title, :stream_id, :revision)
    data
  end

  def records
    Artifact.where(workspace_id: @member.workspace_id, kind: @kind)
  end

  def visible
    Artifact.where(workspace_id: @member.workspace_id, kind: [ @kind, DOCUMENT ])
  end

  private

  def invalid
    raise WarehouseImport::Invalid, "Review a title and 1–12 pages of plain text, up to 60,000 characters."
  end
end
