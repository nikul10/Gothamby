class RetentionReview
  # Use the steward's ordinary RLS context. A missing dependency in this
  # projection is never permission to erase the underlying evidence.
  def initialize(member)
    @member = member
    @workspace = member.workspace
  end

  def call(id)
    raise Pundit::NotAuthorizedError unless WorkspacePolicy.new(@member, @workspace).review?
    source = Entity.where(kind: "warehouse").find(id)
    ApplicationRecord.connection.execute("SET LOCAL statement_timeout = '5s'")
    rows = dependency_counts(source.id)
    Event.create!(**@workspace.scope_ids, action: "retention.reviewed", resource_id: source.id,
      actor_id: @member.user_id, watermark: @workspace.watermark)
    {
      hold: @workspace.legal_hold, eligible_after: source.created_at + @workspace.retain_days.days,
      watermark: @workspace.watermark, counts: source.stock_counts.count,
      links: Link.where(origin_id: source.id, target_id: Entity.select(:id)).or(
        Link.where(target_id: source.id, origin_id: Entity.select(:id))).count,
      shares_batch: source.batch_id.present? && Entity.where(batch_id: source.batch_id).where.not(id: source.id).exists?,
      dependencies: rows.to_h { |row| [ row["kind"], row["revisions"] ] },
      releases: rows.sum { |row| row["releases"] }
    }
  end

  private

  def dependency_counts(id)
    # Direct record references plus downstream citations, replies and
    # attachments. UNION de-duplicates a revision reached by several paths.
    sql = <<~SQL
      WITH RECURSIVE affected(id) AS (
        SELECT a.id FROM artifacts a
        WHERE :id IN (a.body->>'source', a.body->>'primary', a.body->>'secondary', a.body->>'root')
          OR a.body->'rows' @> :row
          OR a.body->'positions' @> :row
          OR a.body->'scenes' @> :scene
          OR a.body->'baseline'->:id IS NOT NULL
        UNION
        SELECT a.id FROM artifacts a JOIN affected d
          ON d.id::text IN (a.body->>'parent', a.body->>'attachment', a.body->>'review_id', a.body->>'restored_from')
      )
      SELECT a.kind, count(DISTINCT a.id) AS revisions, count(e.id) AS releases
      FROM affected d JOIN artifacts a ON a.id=d.id
      LEFT JOIN events e ON e.resource_id=d.id AND e.action IN ('export.html','export.pdf','export.clip')
      GROUP BY a.kind ORDER BY a.kind
    SQL
    query = ApplicationRecord.sanitize_sql_array([ sql, id: id, row: [ { id: id } ].to_json, scene: [ { record: { id: id } } ].to_json ])
    ApplicationRecord.connection.select_all(query)
  end
end
