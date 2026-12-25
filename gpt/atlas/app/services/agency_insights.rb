# Derive facts from immutable revisions. A handover or a note must never reset
# the initial wait or change which person actually received an exhibit.
class AgencyInsights
  TRANSFERS = [ "Register exhibit", "Offer transfer", "Accept transfer", "Cancel transfer" ].freeze
  PAGE = 25

  def initialize(member)
    @member = member
  end

  def desk_times
    authorize_portal!("Police")
    # Use the same 500 streams as the register, but include every revision
    # in each calculation (the record drawer only reads the latest 50).
    streams = AgencyRegister.new(@member).current_records.limit(500).select(:stream_id)
    facts = Artifact.where(kind: "incident", stream_id: streams).group(:stream_id).pluck(
      :stream_id,
      Arel.sql("min(created_at) FILTER (WHERE revision = 1)"),
      Arel.sql("min(created_at) FILTER (WHERE body->>'action' = 'Assign')"),
      Arel.sql("count(*) FILTER (WHERE body->>'action' = 'Hand over')"),
      Arel.sql("max(revision)")
    )
    { now: Time.current.utc, times: facts.map do |stream, opened, assigned, moves, revision|
      { stream_id: stream, opened: opened, assigned: assigned, moves: moves, revision: revision }
    end }
  end

  def custody(id, input)
    authorize_portal!("CID")
    head = Artifact.where(kind: "case_file").heads.find(id)
    # The URL uses an index into this immutable version, never a seal or note.
    position = number(input[:position], 0..49)
    exhibits = head.body.fetch("exhibits")
    raise ActiveRecord::RecordNotFound unless position < exhibits.size
    seal = exhibits.fetch(position).fetch("seal")
    before = input[:before].nil? ? head.revision + 1 : number(input[:before], 1..head.revision)
    rows = Artifact.where(kind: "case_file", stream_id: head.stream_id)
      .where("revision < ? AND body->>'last_seal' = ? AND body->>'action' IN (?)", before, seal, TRANSFERS)
      .order(revision: :desc).limit(PAGE + 1)
      .pluck(:revision, :created_at, Arel.sql("body->>'action'"), Arel.sql("body->>'by'"), Arel.sql("body->>'note'"),
        Arel.sql("body->'exhibits'->(?::int)->>'holder'", position), Arel.sql("body->'exhibits'->(?::int)->>'pending'", position))
    {
      seal: seal, more: rows.size > PAGE,
      events: rows.first(PAGE).map do |revision, at, action, actor, note, holder, pending|
        { revision: revision, at: at, action: action, actor: actor, note: note, holder: holder, pending: pending }
      end
    }
  end

  private

  def authorize_portal!(name)
    raise Pundit::NotAuthorizedError unless @member.workspace.portal == name && WorkspacePolicy.new(@member, @member.workspace).read?
  end

  def number(value, range)
    return value.to_i if value.is_a?(String) && value.match?(/\A(?:0|[1-9][0-9]{0,9})\z/) && range.cover?(value.to_i)
    raise WarehouseImport::Invalid, "Invalid exhibit or revision."
  end
end
