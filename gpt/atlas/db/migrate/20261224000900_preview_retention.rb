class PreviewRetention < ActiveRecord::Migration[8.1]
  def up
    # Administrators have no SELECT access to evidence through RLS. This
    # aggregate accepts no inputs and never returns row keys or content.
    execute <<~SQL
      CREATE FUNCTION public.atlas_retention_preview()
      RETURNS TABLE (category text, revisions bigint, overdue bigint, dependencies bigint)
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
        WITH allowed AS (
          SELECT w.id, w.tenant_id, statement_timestamp() - make_interval(days => w.retain_days) AS cutoff
          FROM public.workspaces w JOIN public.memberships m ON m.workspace_id=w.id
          WHERE m.user_id=nullif(current_setting('atlas.actor',true),'')::uuid
            AND w.id=nullif(current_setting('atlas.workspace',true),'')::uuid
            AND w.tenant_id=nullif(current_setting('atlas.tenant',true),'')::uuid
            AND m.active AND NOT m.denied AND m.role='administrator'
            AND (m.expires_at IS NULL OR m.expires_at>statement_timestamp())
        ), inventory AS (
          SELECT CASE
            WHEN a.kind IN ('report','report_review','dossier','deck') THEN 'Publications'
            WHEN a.kind IN ('message','comment','branch','speaker_note') THEN 'Discussion'
            WHEN a.kind IN ('annotation','clip','layout','pattern') THEN 'Visuals and media'
            ELSE 'Other revisions' END AS bucket,
            a.created_at < w.cutoff AS aged,
            jsonb_array_length(coalesce(a.body->'rows','[]'::jsonb)) +
            jsonb_array_length(coalesce(a.body->'scenes','[]'::jsonb)) +
            jsonb_array_length(coalesce(a.body->'positions','[]'::jsonb)) +
            (a.body->>'source' IS NOT NULL)::integer +
            (a.body->>'parent' IS NOT NULL)::integer +
            (a.body->>'attachment' IS NOT NULL)::integer +
            (a.body->>'review_id' IS NOT NULL)::integer +
            (a.body->>'root' IS NOT NULL)::integer AS refs
          FROM public.artifacts a JOIN allowed w ON w.id=a.workspace_id AND w.tenant_id=a.tenant_id
        )
        SELECT bucket, count(*), count(*) FILTER (WHERE aged), sum(refs)
        FROM inventory GROUP BY bucket ORDER BY bucket
      $$;
      REVOKE ALL ON FUNCTION public.atlas_retention_preview() FROM PUBLIC;
      GRANT EXECUTE ON FUNCTION public.atlas_retention_preview() TO atlas_app;
    SQL
  end

  def down
    execute "DROP FUNCTION public.atlas_retention_preview()"
  end
end
