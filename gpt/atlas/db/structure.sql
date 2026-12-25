--
-- PostgreSQL database dump
--


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: btree_gist; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;


--
-- Name: EXTENSION btree_gist; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION btree_gist IS 'support for indexing common datatypes in GiST';


--
-- Name: pg_trgm; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;


--
-- Name: EXTENSION pg_trgm; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION pg_trgm IS 'text similarity measurement and index searching based on trigrams';


--
-- Name: postgis; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA public;


--
-- Name: EXTENSION postgis; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION postgis IS 'PostGIS geometry and geography spatial types and functions';


--
-- Name: atlas_retention_preview(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.atlas_retention_preview() RETURNS TABLE(category text, revisions bigint, overdue bigint, dependencies bigint)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog'
    AS $$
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


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: access_codes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.access_codes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    email character varying NOT NULL,
    role character varying,
    digest character varying NOT NULL,
    expires_at timestamp(6) without time zone NOT NULL,
    redeemed_at timestamp(6) without time zone,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL
);

ALTER TABLE ONLY public.access_codes FORCE ROW LEVEL SECURITY;


--
-- Name: ar_internal_metadata; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ar_internal_metadata (
    key character varying NOT NULL,
    value character varying,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL
);


--
-- Name: artifacts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.artifacts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    workspace_id uuid NOT NULL,
    finance boolean DEFAULT false NOT NULL,
    revision bigint DEFAULT 1 NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL,
    kind character varying NOT NULL,
    title character varying NOT NULL,
    author_id uuid NOT NULL,
    body jsonb NOT NULL,
    watermark bigint NOT NULL,
    stream_id uuid DEFAULT gen_random_uuid() NOT NULL,
    private_to uuid
);

ALTER TABLE ONLY public.artifacts FORCE ROW LEVEL SECURITY;


--
-- Name: batches; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.batches (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    workspace_id uuid NOT NULL,
    finance boolean DEFAULT false NOT NULL,
    revision bigint DEFAULT 1 NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL,
    digest character varying NOT NULL,
    status character varying DEFAULT 'review'::character varying NOT NULL,
    mapping jsonb NOT NULL,
    warnings jsonb DEFAULT '[]'::jsonb,
    source text NOT NULL,
    source_format character varying DEFAULT 'csv'::character varying NOT NULL,
    original bytea,
    source_digest character varying
);

ALTER TABLE ONLY public.batches FORCE ROW LEVEL SECURITY;


--
-- Name: entities; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.entities (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    workspace_id uuid NOT NULL,
    finance boolean DEFAULT false NOT NULL,
    revision bigint DEFAULT 1 NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL,
    kind character varying NOT NULL,
    code character varying NOT NULL,
    name character varying NOT NULL,
    region character varying,
    cartons integer,
    location public.geography(Point,4326),
    inspection date,
    batch_id uuid,
    ordinal integer,
    group_primary_id uuid,
    CONSTRAINT chk_rails_5d80535087 CHECK ((cartons >= 0))
);

ALTER TABLE ONLY public.entities FORCE ROW LEVEL SECURITY;


--
-- Name: events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    workspace_id uuid NOT NULL,
    finance boolean DEFAULT false NOT NULL,
    revision bigint DEFAULT 1 NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL,
    actor_id uuid NOT NULL,
    action character varying NOT NULL,
    resource_id uuid,
    command character varying,
    fingerprint character varying,
    watermark bigint NOT NULL
);

ALTER TABLE ONLY public.events FORCE ROW LEVEL SECURITY;


--
-- Name: import_runs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.import_runs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    workspace_id uuid NOT NULL,
    user_id uuid NOT NULL,
    epoch integer NOT NULL,
    status character varying DEFAULT 'queued'::character varying NOT NULL,
    digest character varying NOT NULL,
    payload jsonb NOT NULL,
    receipt jsonb,
    failure character varying,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL
);

ALTER TABLE ONLY public.import_runs FORCE ROW LEVEL SECURITY;


--
-- Name: links; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.links (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    workspace_id uuid NOT NULL,
    finance boolean DEFAULT false NOT NULL,
    revision bigint DEFAULT 1 NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL,
    origin_id uuid NOT NULL,
    target_id uuid NOT NULL,
    kind character varying NOT NULL
);

ALTER TABLE ONLY public.links FORCE ROW LEVEL SECURITY;


--
-- Name: memberships; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.memberships (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    workspace_id uuid NOT NULL,
    role character varying NOT NULL,
    finance boolean DEFAULT false NOT NULL,
    active boolean DEFAULT true NOT NULL,
    epoch bigint DEFAULT 1 NOT NULL,
    can_export boolean DEFAULT false NOT NULL,
    expires_at timestamp(6) without time zone,
    denied boolean DEFAULT false NOT NULL
);


--
-- Name: schema_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schema_migrations (
    version character varying NOT NULL
);


--
-- Name: sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    expires_at timestamp(6) without time zone NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL
);


--
-- Name: solid_cable_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.solid_cable_messages (
    id bigint NOT NULL,
    channel bytea NOT NULL,
    payload bytea NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    channel_hash bigint NOT NULL
);


--
-- Name: solid_cable_messages_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.solid_cable_messages_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: solid_cable_messages_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.solid_cable_messages_id_seq OWNED BY public.solid_cable_messages.id;


--
-- Name: solid_queue_batch_executions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.solid_queue_batch_executions (
    id bigint NOT NULL,
    job_id bigint NOT NULL,
    batch_id bigint NOT NULL,
    created_at timestamp(6) without time zone NOT NULL
);


--
-- Name: solid_queue_batch_executions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.solid_queue_batch_executions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: solid_queue_batch_executions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.solid_queue_batch_executions_id_seq OWNED BY public.solid_queue_batch_executions.id;


--
-- Name: solid_queue_batches; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.solid_queue_batches (
    id bigint NOT NULL,
    active_job_batch_id character varying,
    description character varying,
    on_finish text,
    on_success text,
    on_failure text,
    metadata text,
    total_jobs integer DEFAULT 0 NOT NULL,
    completed_jobs integer DEFAULT 0 NOT NULL,
    failed_jobs integer DEFAULT 0 NOT NULL,
    enqueued_at timestamp(6) without time zone,
    finished_at timestamp(6) without time zone,
    failed_at timestamp(6) without time zone,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL
);


--
-- Name: solid_queue_batches_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.solid_queue_batches_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: solid_queue_batches_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.solid_queue_batches_id_seq OWNED BY public.solid_queue_batches.id;


--
-- Name: solid_queue_blocked_executions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.solid_queue_blocked_executions (
    id bigint NOT NULL,
    job_id bigint NOT NULL,
    queue_name character varying NOT NULL,
    priority integer DEFAULT 0 NOT NULL,
    concurrency_key character varying NOT NULL,
    expires_at timestamp(6) without time zone NOT NULL,
    created_at timestamp(6) without time zone NOT NULL
);


--
-- Name: solid_queue_blocked_executions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.solid_queue_blocked_executions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: solid_queue_blocked_executions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.solid_queue_blocked_executions_id_seq OWNED BY public.solid_queue_blocked_executions.id;


--
-- Name: solid_queue_claimed_executions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.solid_queue_claimed_executions (
    id bigint NOT NULL,
    job_id bigint NOT NULL,
    process_id bigint,
    created_at timestamp(6) without time zone NOT NULL
);


--
-- Name: solid_queue_claimed_executions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.solid_queue_claimed_executions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: solid_queue_claimed_executions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.solid_queue_claimed_executions_id_seq OWNED BY public.solid_queue_claimed_executions.id;


--
-- Name: solid_queue_failed_executions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.solid_queue_failed_executions (
    id bigint NOT NULL,
    job_id bigint NOT NULL,
    error text,
    created_at timestamp(6) without time zone NOT NULL
);


--
-- Name: solid_queue_failed_executions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.solid_queue_failed_executions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: solid_queue_failed_executions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.solid_queue_failed_executions_id_seq OWNED BY public.solid_queue_failed_executions.id;


--
-- Name: solid_queue_jobs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.solid_queue_jobs (
    id bigint NOT NULL,
    queue_name character varying NOT NULL,
    class_name character varying NOT NULL,
    arguments text,
    priority integer DEFAULT 0 NOT NULL,
    active_job_id character varying,
    scheduled_at timestamp(6) without time zone,
    finished_at timestamp(6) without time zone,
    concurrency_key character varying,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL,
    batch_id bigint
);


--
-- Name: solid_queue_jobs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.solid_queue_jobs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: solid_queue_jobs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.solid_queue_jobs_id_seq OWNED BY public.solid_queue_jobs.id;


--
-- Name: solid_queue_pauses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.solid_queue_pauses (
    id bigint NOT NULL,
    queue_name character varying NOT NULL,
    created_at timestamp(6) without time zone NOT NULL
);


--
-- Name: solid_queue_pauses_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.solid_queue_pauses_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: solid_queue_pauses_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.solid_queue_pauses_id_seq OWNED BY public.solid_queue_pauses.id;


--
-- Name: solid_queue_processes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.solid_queue_processes (
    id bigint NOT NULL,
    kind character varying NOT NULL,
    last_heartbeat_at timestamp(6) without time zone NOT NULL,
    supervisor_id bigint,
    pid integer NOT NULL,
    hostname character varying,
    metadata text,
    created_at timestamp(6) without time zone NOT NULL,
    name character varying NOT NULL
);


--
-- Name: solid_queue_processes_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.solid_queue_processes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: solid_queue_processes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.solid_queue_processes_id_seq OWNED BY public.solid_queue_processes.id;


--
-- Name: solid_queue_ready_executions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.solid_queue_ready_executions (
    id bigint NOT NULL,
    job_id bigint NOT NULL,
    queue_name character varying NOT NULL,
    priority integer DEFAULT 0 NOT NULL,
    created_at timestamp(6) without time zone NOT NULL
);


--
-- Name: solid_queue_ready_executions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.solid_queue_ready_executions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: solid_queue_ready_executions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.solid_queue_ready_executions_id_seq OWNED BY public.solid_queue_ready_executions.id;


--
-- Name: solid_queue_recurring_executions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.solid_queue_recurring_executions (
    id bigint NOT NULL,
    job_id bigint NOT NULL,
    task_key character varying NOT NULL,
    run_at timestamp(6) without time zone NOT NULL,
    created_at timestamp(6) without time zone NOT NULL
);


--
-- Name: solid_queue_recurring_executions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.solid_queue_recurring_executions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: solid_queue_recurring_executions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.solid_queue_recurring_executions_id_seq OWNED BY public.solid_queue_recurring_executions.id;


--
-- Name: solid_queue_recurring_tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.solid_queue_recurring_tasks (
    id bigint NOT NULL,
    key character varying NOT NULL,
    schedule character varying NOT NULL,
    command character varying(2048),
    class_name character varying,
    arguments text,
    queue_name character varying,
    priority integer DEFAULT 0,
    static boolean DEFAULT true NOT NULL,
    description text,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL
);


--
-- Name: solid_queue_recurring_tasks_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.solid_queue_recurring_tasks_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: solid_queue_recurring_tasks_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.solid_queue_recurring_tasks_id_seq OWNED BY public.solid_queue_recurring_tasks.id;


--
-- Name: solid_queue_scheduled_executions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.solid_queue_scheduled_executions (
    id bigint NOT NULL,
    job_id bigint NOT NULL,
    queue_name character varying NOT NULL,
    priority integer DEFAULT 0 NOT NULL,
    scheduled_at timestamp(6) without time zone NOT NULL,
    created_at timestamp(6) without time zone NOT NULL
);


--
-- Name: solid_queue_scheduled_executions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.solid_queue_scheduled_executions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: solid_queue_scheduled_executions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.solid_queue_scheduled_executions_id_seq OWNED BY public.solid_queue_scheduled_executions.id;


--
-- Name: solid_queue_semaphores; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.solid_queue_semaphores (
    id bigint NOT NULL,
    key character varying NOT NULL,
    value integer DEFAULT 1 NOT NULL,
    expires_at timestamp(6) without time zone NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL
);


--
-- Name: solid_queue_semaphores_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.solid_queue_semaphores_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: solid_queue_semaphores_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.solid_queue_semaphores_id_seq OWNED BY public.solid_queue_semaphores.id;


--
-- Name: stock_counts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stock_counts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    workspace_id uuid NOT NULL,
    entity_id uuid NOT NULL,
    actor_id uuid,
    revision bigint NOT NULL,
    effective_on date NOT NULL,
    cartons integer NOT NULL,
    reason text NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL,
    CONSTRAINT chk_rails_34f075eb48 CHECK (((cartons >= 0) AND (revision > 0)))
);

ALTER TABLE ONLY public.stock_counts FORCE ROW LEVEL SECURITY;


--
-- Name: tenants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tenants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying NOT NULL
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email character varying NOT NULL,
    password_digest character varying NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    updated_at timestamp(6) without time zone NOT NULL
);

ALTER TABLE ONLY public.users FORCE ROW LEVEL SECURITY;


--
-- Name: workspaces; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workspaces (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    name character varying NOT NULL,
    watermark bigint DEFAULT 0 NOT NULL,
    legal_hold boolean DEFAULT false NOT NULL,
    retain_days integer DEFAULT 365 NOT NULL
);


--
-- Name: solid_cable_messages id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_cable_messages ALTER COLUMN id SET DEFAULT nextval('public.solid_cable_messages_id_seq'::regclass);


--
-- Name: solid_queue_batch_executions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_batch_executions ALTER COLUMN id SET DEFAULT nextval('public.solid_queue_batch_executions_id_seq'::regclass);


--
-- Name: solid_queue_batches id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_batches ALTER COLUMN id SET DEFAULT nextval('public.solid_queue_batches_id_seq'::regclass);


--
-- Name: solid_queue_blocked_executions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_blocked_executions ALTER COLUMN id SET DEFAULT nextval('public.solid_queue_blocked_executions_id_seq'::regclass);


--
-- Name: solid_queue_claimed_executions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_claimed_executions ALTER COLUMN id SET DEFAULT nextval('public.solid_queue_claimed_executions_id_seq'::regclass);


--
-- Name: solid_queue_failed_executions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_failed_executions ALTER COLUMN id SET DEFAULT nextval('public.solid_queue_failed_executions_id_seq'::regclass);


--
-- Name: solid_queue_jobs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_jobs ALTER COLUMN id SET DEFAULT nextval('public.solid_queue_jobs_id_seq'::regclass);


--
-- Name: solid_queue_pauses id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_pauses ALTER COLUMN id SET DEFAULT nextval('public.solid_queue_pauses_id_seq'::regclass);


--
-- Name: solid_queue_processes id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_processes ALTER COLUMN id SET DEFAULT nextval('public.solid_queue_processes_id_seq'::regclass);


--
-- Name: solid_queue_ready_executions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_ready_executions ALTER COLUMN id SET DEFAULT nextval('public.solid_queue_ready_executions_id_seq'::regclass);


--
-- Name: solid_queue_recurring_executions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_recurring_executions ALTER COLUMN id SET DEFAULT nextval('public.solid_queue_recurring_executions_id_seq'::regclass);


--
-- Name: solid_queue_recurring_tasks id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_recurring_tasks ALTER COLUMN id SET DEFAULT nextval('public.solid_queue_recurring_tasks_id_seq'::regclass);


--
-- Name: solid_queue_scheduled_executions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_scheduled_executions ALTER COLUMN id SET DEFAULT nextval('public.solid_queue_scheduled_executions_id_seq'::regclass);


--
-- Name: solid_queue_semaphores id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_semaphores ALTER COLUMN id SET DEFAULT nextval('public.solid_queue_semaphores_id_seq'::regclass);


--
-- Name: access_codes access_codes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.access_codes
    ADD CONSTRAINT access_codes_pkey PRIMARY KEY (id);


--
-- Name: ar_internal_metadata ar_internal_metadata_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ar_internal_metadata
    ADD CONSTRAINT ar_internal_metadata_pkey PRIMARY KEY (key);


--
-- Name: artifacts artifacts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.artifacts
    ADD CONSTRAINT artifacts_pkey PRIMARY KEY (id);


--
-- Name: batches batches_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.batches
    ADD CONSTRAINT batches_pkey PRIMARY KEY (id);


--
-- Name: entities entities_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entities
    ADD CONSTRAINT entities_pkey PRIMARY KEY (id);


--
-- Name: events events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_pkey PRIMARY KEY (id);


--
-- Name: import_runs import_runs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.import_runs
    ADD CONSTRAINT import_runs_pkey PRIMARY KEY (id);


--
-- Name: links links_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.links
    ADD CONSTRAINT links_pkey PRIMARY KEY (id);


--
-- Name: memberships memberships_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_pkey PRIMARY KEY (id);


--
-- Name: schema_migrations schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (version);


--
-- Name: sessions sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (id);


--
-- Name: solid_cable_messages solid_cable_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_cable_messages
    ADD CONSTRAINT solid_cable_messages_pkey PRIMARY KEY (id);


--
-- Name: solid_queue_batch_executions solid_queue_batch_executions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_batch_executions
    ADD CONSTRAINT solid_queue_batch_executions_pkey PRIMARY KEY (id);


--
-- Name: solid_queue_batches solid_queue_batches_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_batches
    ADD CONSTRAINT solid_queue_batches_pkey PRIMARY KEY (id);


--
-- Name: solid_queue_blocked_executions solid_queue_blocked_executions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_blocked_executions
    ADD CONSTRAINT solid_queue_blocked_executions_pkey PRIMARY KEY (id);


--
-- Name: solid_queue_claimed_executions solid_queue_claimed_executions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_claimed_executions
    ADD CONSTRAINT solid_queue_claimed_executions_pkey PRIMARY KEY (id);


--
-- Name: solid_queue_failed_executions solid_queue_failed_executions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_failed_executions
    ADD CONSTRAINT solid_queue_failed_executions_pkey PRIMARY KEY (id);


--
-- Name: solid_queue_jobs solid_queue_jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_jobs
    ADD CONSTRAINT solid_queue_jobs_pkey PRIMARY KEY (id);


--
-- Name: solid_queue_pauses solid_queue_pauses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_pauses
    ADD CONSTRAINT solid_queue_pauses_pkey PRIMARY KEY (id);


--
-- Name: solid_queue_processes solid_queue_processes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_processes
    ADD CONSTRAINT solid_queue_processes_pkey PRIMARY KEY (id);


--
-- Name: solid_queue_ready_executions solid_queue_ready_executions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_ready_executions
    ADD CONSTRAINT solid_queue_ready_executions_pkey PRIMARY KEY (id);


--
-- Name: solid_queue_recurring_executions solid_queue_recurring_executions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_recurring_executions
    ADD CONSTRAINT solid_queue_recurring_executions_pkey PRIMARY KEY (id);


--
-- Name: solid_queue_recurring_tasks solid_queue_recurring_tasks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_recurring_tasks
    ADD CONSTRAINT solid_queue_recurring_tasks_pkey PRIMARY KEY (id);


--
-- Name: solid_queue_scheduled_executions solid_queue_scheduled_executions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_scheduled_executions
    ADD CONSTRAINT solid_queue_scheduled_executions_pkey PRIMARY KEY (id);


--
-- Name: solid_queue_semaphores solid_queue_semaphores_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_semaphores
    ADD CONSTRAINT solid_queue_semaphores_pkey PRIMARY KEY (id);


--
-- Name: stock_counts stock_counts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_counts
    ADD CONSTRAINT stock_counts_pkey PRIMARY KEY (id);


--
-- Name: tenants tenants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenants
    ADD CONSTRAINT tenants_pkey PRIMARY KEY (id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: workspaces workspaces_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspaces
    ADD CONSTRAINT workspaces_pkey PRIMARY KEY (id);


--
-- Name: idx_on_entity_id_effective_on_created_at_3acd0967dd; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_on_entity_id_effective_on_created_at_3acd0967dd ON public.stock_counts USING btree (entity_id, effective_on, created_at);


--
-- Name: index_access_codes_on_digest; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_access_codes_on_digest ON public.access_codes USING btree (digest);


--
-- Name: index_access_codes_on_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_access_codes_on_workspace_id ON public.access_codes USING btree (workspace_id);


--
-- Name: index_artifacts_on_tenant_id_and_workspace_id_and_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_artifacts_on_tenant_id_and_workspace_id_and_id ON public.artifacts USING btree (tenant_id, workspace_id, id);


--
-- Name: index_artifacts_on_workspace_id_and_kind_and_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_artifacts_on_workspace_id_and_kind_and_created_at ON public.artifacts USING btree (workspace_id, kind, created_at);


--
-- Name: index_artifacts_on_workspace_id_and_stream_id_and_revision; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_artifacts_on_workspace_id_and_stream_id_and_revision ON public.artifacts USING btree (workspace_id, stream_id, revision);


--
-- Name: index_batches_on_tenant_id_and_workspace_id_and_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_batches_on_tenant_id_and_workspace_id_and_id ON public.batches USING btree (tenant_id, workspace_id, id);


--
-- Name: index_batches_on_workspace_id_and_digest; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_batches_on_workspace_id_and_digest ON public.batches USING btree (workspace_id, digest);


--
-- Name: index_entities_on_group_primary_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_entities_on_group_primary_id ON public.entities USING btree (group_primary_id);


--
-- Name: index_entities_on_location; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_entities_on_location ON public.entities USING gist (location);


--
-- Name: index_entities_on_tenant_id_and_workspace_id_and_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_entities_on_tenant_id_and_workspace_id_and_id ON public.entities USING btree (tenant_id, workspace_id, id);


--
-- Name: index_entities_on_workspace_id_and_code_and_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_entities_on_workspace_id_and_code_and_id ON public.entities USING btree (workspace_id, code, id);


--
-- Name: index_entities_on_workspace_id_and_kind_and_code; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_entities_on_workspace_id_and_kind_and_code ON public.entities USING btree (workspace_id, kind, code);


--
-- Name: index_events_on_tenant_id_and_workspace_id_and_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_events_on_tenant_id_and_workspace_id_and_id ON public.events USING btree (tenant_id, workspace_id, id);


--
-- Name: index_events_on_workspace_id_and_actor_id_and_command; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_events_on_workspace_id_and_actor_id_and_command ON public.events USING btree (workspace_id, actor_id, command);


--
-- Name: index_events_on_workspace_id_and_watermark; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_events_on_workspace_id_and_watermark ON public.events USING btree (workspace_id, watermark);


--
-- Name: index_import_runs_on_tenant_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_import_runs_on_tenant_id ON public.import_runs USING btree (tenant_id);


--
-- Name: index_import_runs_on_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_import_runs_on_user_id ON public.import_runs USING btree (user_id);


--
-- Name: index_import_runs_on_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_import_runs_on_workspace_id ON public.import_runs USING btree (workspace_id);


--
-- Name: index_links_on_origin_id_and_target_id_and_kind; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_links_on_origin_id_and_target_id_and_kind ON public.links USING btree (origin_id, target_id, kind);


--
-- Name: index_links_on_tenant_id_and_workspace_id_and_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_links_on_tenant_id_and_workspace_id_and_id ON public.links USING btree (tenant_id, workspace_id, id);


--
-- Name: index_links_on_workspace_id_and_origin_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_links_on_workspace_id_and_origin_id ON public.links USING btree (workspace_id, origin_id);


--
-- Name: index_memberships_on_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_memberships_on_user_id ON public.memberships USING btree (user_id);


--
-- Name: index_memberships_on_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_memberships_on_workspace_id ON public.memberships USING btree (workspace_id);


--
-- Name: index_memberships_on_workspace_id_and_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_memberships_on_workspace_id_and_user_id ON public.memberships USING btree (workspace_id, user_id);


--
-- Name: index_sessions_on_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_sessions_on_user_id ON public.sessions USING btree (user_id);


--
-- Name: index_solid_cable_messages_on_channel_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_cable_messages_on_channel_hash ON public.solid_cable_messages USING btree (channel_hash);


--
-- Name: index_solid_cable_messages_on_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_cable_messages_on_created_at ON public.solid_cable_messages USING btree (created_at);


--
-- Name: index_solid_queue_batch_executions_on_batch_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_batch_executions_on_batch_id ON public.solid_queue_batch_executions USING btree (batch_id);


--
-- Name: index_solid_queue_batch_executions_on_job_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_solid_queue_batch_executions_on_job_id ON public.solid_queue_batch_executions USING btree (job_id);


--
-- Name: index_solid_queue_batches_on_active_job_batch_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_solid_queue_batches_on_active_job_batch_id ON public.solid_queue_batches USING btree (active_job_batch_id);


--
-- Name: index_solid_queue_batches_on_finished_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_batches_on_finished_at ON public.solid_queue_batches USING btree (finished_at);


--
-- Name: index_solid_queue_blocked_executions_for_maintenance; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_blocked_executions_for_maintenance ON public.solid_queue_blocked_executions USING btree (expires_at, concurrency_key);


--
-- Name: index_solid_queue_blocked_executions_for_release; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_blocked_executions_for_release ON public.solid_queue_blocked_executions USING btree (concurrency_key, priority, job_id);


--
-- Name: index_solid_queue_blocked_executions_on_job_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_solid_queue_blocked_executions_on_job_id ON public.solid_queue_blocked_executions USING btree (job_id);


--
-- Name: index_solid_queue_claimed_executions_on_job_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_solid_queue_claimed_executions_on_job_id ON public.solid_queue_claimed_executions USING btree (job_id);


--
-- Name: index_solid_queue_claimed_executions_on_process_id_and_job_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_claimed_executions_on_process_id_and_job_id ON public.solid_queue_claimed_executions USING btree (process_id, job_id);


--
-- Name: index_solid_queue_dispatch_all; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_dispatch_all ON public.solid_queue_scheduled_executions USING btree (scheduled_at, priority, job_id);


--
-- Name: index_solid_queue_failed_executions_on_job_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_solid_queue_failed_executions_on_job_id ON public.solid_queue_failed_executions USING btree (job_id);


--
-- Name: index_solid_queue_jobs_for_alerting; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_jobs_for_alerting ON public.solid_queue_jobs USING btree (scheduled_at, finished_at);


--
-- Name: index_solid_queue_jobs_for_filtering; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_jobs_for_filtering ON public.solid_queue_jobs USING btree (queue_name, finished_at);


--
-- Name: index_solid_queue_jobs_on_active_job_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_jobs_on_active_job_id ON public.solid_queue_jobs USING btree (active_job_id);


--
-- Name: index_solid_queue_jobs_on_batch_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_jobs_on_batch_id ON public.solid_queue_jobs USING btree (batch_id);


--
-- Name: index_solid_queue_jobs_on_class_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_jobs_on_class_name ON public.solid_queue_jobs USING btree (class_name);


--
-- Name: index_solid_queue_jobs_on_finished_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_jobs_on_finished_at ON public.solid_queue_jobs USING btree (finished_at);


--
-- Name: index_solid_queue_pauses_on_queue_name; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_solid_queue_pauses_on_queue_name ON public.solid_queue_pauses USING btree (queue_name);


--
-- Name: index_solid_queue_poll_all; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_poll_all ON public.solid_queue_ready_executions USING btree (priority, job_id);


--
-- Name: index_solid_queue_poll_by_queue; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_poll_by_queue ON public.solid_queue_ready_executions USING btree (queue_name, priority, job_id);


--
-- Name: index_solid_queue_processes_on_last_heartbeat_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_processes_on_last_heartbeat_at ON public.solid_queue_processes USING btree (last_heartbeat_at);


--
-- Name: index_solid_queue_processes_on_name_and_supervisor_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_solid_queue_processes_on_name_and_supervisor_id ON public.solid_queue_processes USING btree (name, supervisor_id);


--
-- Name: index_solid_queue_processes_on_supervisor_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_processes_on_supervisor_id ON public.solid_queue_processes USING btree (supervisor_id);


--
-- Name: index_solid_queue_ready_executions_on_job_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_solid_queue_ready_executions_on_job_id ON public.solid_queue_ready_executions USING btree (job_id);


--
-- Name: index_solid_queue_recurring_executions_on_job_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_solid_queue_recurring_executions_on_job_id ON public.solid_queue_recurring_executions USING btree (job_id);


--
-- Name: index_solid_queue_recurring_executions_on_task_key_and_run_at; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_solid_queue_recurring_executions_on_task_key_and_run_at ON public.solid_queue_recurring_executions USING btree (task_key, run_at);


--
-- Name: index_solid_queue_recurring_tasks_on_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_solid_queue_recurring_tasks_on_key ON public.solid_queue_recurring_tasks USING btree (key);


--
-- Name: index_solid_queue_recurring_tasks_on_static; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_recurring_tasks_on_static ON public.solid_queue_recurring_tasks USING btree (static);


--
-- Name: index_solid_queue_scheduled_executions_on_job_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_solid_queue_scheduled_executions_on_job_id ON public.solid_queue_scheduled_executions USING btree (job_id);


--
-- Name: index_solid_queue_semaphores_on_expires_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_semaphores_on_expires_at ON public.solid_queue_semaphores USING btree (expires_at);


--
-- Name: index_solid_queue_semaphores_on_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_solid_queue_semaphores_on_key ON public.solid_queue_semaphores USING btree (key);


--
-- Name: index_solid_queue_semaphores_on_key_and_value; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_solid_queue_semaphores_on_key_and_value ON public.solid_queue_semaphores USING btree (key, value);


--
-- Name: index_stock_counts_on_entity_id_and_revision; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_stock_counts_on_entity_id_and_revision ON public.stock_counts USING btree (entity_id, revision);


--
-- Name: index_tenants_on_name; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_tenants_on_name ON public.tenants USING btree (name);


--
-- Name: index_users_on_email; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_users_on_email ON public.users USING btree (email);


--
-- Name: index_workspaces_on_tenant_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX index_workspaces_on_tenant_id ON public.workspaces USING btree (tenant_id);


--
-- Name: index_workspaces_on_tenant_id_and_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_workspaces_on_tenant_id_and_id ON public.workspaces USING btree (tenant_id, id);


--
-- Name: index_workspaces_on_tenant_id_and_name; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX index_workspaces_on_tenant_id_and_name ON public.workspaces USING btree (tenant_id, name);


--
-- Name: links fk_rails_0fadfc2af0; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.links
    ADD CONSTRAINT fk_rails_0fadfc2af0 FOREIGN KEY (tenant_id, workspace_id, target_id) REFERENCES public.entities(tenant_id, workspace_id, id);


--
-- Name: links fk_rails_193a7e24d4; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.links
    ADD CONSTRAINT fk_rails_193a7e24d4 FOREIGN KEY (tenant_id, workspace_id, origin_id) REFERENCES public.entities(tenant_id, workspace_id, id);


--
-- Name: import_runs fk_rails_1feb860865; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.import_runs
    ADD CONSTRAINT fk_rails_1feb860865 FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: solid_queue_recurring_executions fk_rails_318a5533ed; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_recurring_executions
    ADD CONSTRAINT fk_rails_318a5533ed FOREIGN KEY (job_id) REFERENCES public.solid_queue_jobs(id) ON DELETE CASCADE;


--
-- Name: solid_queue_failed_executions fk_rails_39bbc7a631; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_failed_executions
    ADD CONSTRAINT fk_rails_39bbc7a631 FOREIGN KEY (job_id) REFERENCES public.solid_queue_jobs(id) ON DELETE CASCADE;


--
-- Name: solid_queue_blocked_executions fk_rails_4cd34e2228; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_blocked_executions
    ADD CONSTRAINT fk_rails_4cd34e2228 FOREIGN KEY (job_id) REFERENCES public.solid_queue_jobs(id) ON DELETE CASCADE;


--
-- Name: entities fk_rails_5e9691125c; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entities
    ADD CONSTRAINT fk_rails_5e9691125c FOREIGN KEY (tenant_id, workspace_id) REFERENCES public.workspaces(tenant_id, id);


--
-- Name: events fk_rails_5ebef4fa8a; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT fk_rails_5ebef4fa8a FOREIGN KEY (tenant_id, workspace_id) REFERENCES public.workspaces(tenant_id, id);


--
-- Name: batches fk_rails_5fdc3fe748; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.batches
    ADD CONSTRAINT fk_rails_5fdc3fe748 FOREIGN KEY (tenant_id, workspace_id) REFERENCES public.workspaces(tenant_id, id);


--
-- Name: import_runs fk_rails_6577568d3e; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.import_runs
    ADD CONSTRAINT fk_rails_6577568d3e FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id);


--
-- Name: sessions fk_rails_758836b4f0; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT fk_rails_758836b4f0 FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: entities fk_rails_7786186299; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entities
    ADD CONSTRAINT fk_rails_7786186299 FOREIGN KEY (tenant_id, workspace_id, batch_id) REFERENCES public.batches(tenant_id, workspace_id, id);


--
-- Name: solid_queue_batch_executions fk_rails_7c5e073422; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_batch_executions
    ADD CONSTRAINT fk_rails_7c5e073422 FOREIGN KEY (batch_id) REFERENCES public.solid_queue_batches(id) ON DELETE CASCADE;


--
-- Name: import_runs fk_rails_8125fa0177; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.import_runs
    ADD CONSTRAINT fk_rails_8125fa0177 FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: solid_queue_ready_executions fk_rails_81fcbd66af; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_ready_executions
    ADD CONSTRAINT fk_rails_81fcbd66af FOREIGN KEY (job_id) REFERENCES public.solid_queue_jobs(id) ON DELETE CASCADE;


--
-- Name: access_codes fk_rails_966f388753; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.access_codes
    ADD CONSTRAINT fk_rails_966f388753 FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id);


--
-- Name: stock_counts fk_rails_98f1d1374a; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_counts
    ADD CONSTRAINT fk_rails_98f1d1374a FOREIGN KEY (tenant_id, workspace_id, entity_id) REFERENCES public.entities(tenant_id, workspace_id, id);


--
-- Name: memberships fk_rails_99326fb65d; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT fk_rails_99326fb65d FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: solid_queue_claimed_executions fk_rails_9cfe4d4944; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_claimed_executions
    ADD CONSTRAINT fk_rails_9cfe4d4944 FOREIGN KEY (job_id) REFERENCES public.solid_queue_jobs(id) ON DELETE CASCADE;


--
-- Name: workspaces fk_rails_a247db2303; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspaces
    ADD CONSTRAINT fk_rails_a247db2303 FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: links fk_rails_aa61414638; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.links
    ADD CONSTRAINT fk_rails_aa61414638 FOREIGN KEY (tenant_id, workspace_id) REFERENCES public.workspaces(tenant_id, id);


--
-- Name: stock_counts fk_rails_b03fa5719f; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_counts
    ADD CONSTRAINT fk_rails_b03fa5719f FOREIGN KEY (actor_id) REFERENCES public.users(id);


--
-- Name: entities fk_rails_bad1ecfceb; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entities
    ADD CONSTRAINT fk_rails_bad1ecfceb FOREIGN KEY (tenant_id, workspace_id, group_primary_id) REFERENCES public.entities(tenant_id, workspace_id, id);


--
-- Name: solid_queue_batch_executions fk_rails_bc9f981155; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_batch_executions
    ADD CONSTRAINT fk_rails_bc9f981155 FOREIGN KEY (job_id) REFERENCES public.solid_queue_jobs(id) ON DELETE CASCADE;


--
-- Name: solid_queue_scheduled_executions fk_rails_c4316f352d; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solid_queue_scheduled_executions
    ADD CONSTRAINT fk_rails_c4316f352d FOREIGN KEY (job_id) REFERENCES public.solid_queue_jobs(id) ON DELETE CASCADE;


--
-- Name: artifacts fk_rails_caca75665b; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.artifacts
    ADD CONSTRAINT fk_rails_caca75665b FOREIGN KEY (tenant_id, workspace_id) REFERENCES public.workspaces(tenant_id, id);


--
-- Name: memberships fk_rails_e7b442f67c; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT fk_rails_e7b442f67c FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id);


--
-- Name: access_codes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.access_codes ENABLE ROW LEVEL SECURITY;

--
-- Name: memberships admin_edit; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY admin_edit ON public.memberships FOR UPDATE USING (((workspace_id = (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid) AND (user_id <> (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND (current_setting('atlas.manage'::text, true) = 'yes'::text)));


--
-- Name: events admin_log; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY admin_log ON public.events USING (((workspace_id = (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid) AND (tenant_id = (NULLIF(current_setting('atlas.tenant'::text, true), ''::text))::uuid) AND (EXISTS ( SELECT
   FROM public.memberships m
  WHERE ((m.workspace_id = events.workspace_id) AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND m.active AND ((m.role)::text = 'administrator'::text) AND (events.actor_id = m.user_id))))));


--
-- Name: artifacts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.artifacts ENABLE ROW LEVEL SECURITY;

--
-- Name: memberships authentication; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY authentication ON public.memberships FOR SELECT USING (true);


--
-- Name: batches; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.batches ENABLE ROW LEVEL SECURITY;

--
-- Name: access_codes consume; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY consume ON public.access_codes FOR UPDATE USING ((((digest)::text = current_setting('atlas.code'::text, true)) AND (redeemed_at IS NULL) AND (expires_at > statement_timestamp()))) WITH CHECK ((redeemed_at IS NOT NULL));


--
-- Name: memberships enroll; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY enroll ON public.memberships FOR INSERT WITH CHECK (((EXISTS ( SELECT
   FROM (public.access_codes c
     JOIN public.users u ON (((u.email)::text = (c.email)::text)))
  WHERE ((c.workspace_id = memberships.workspace_id) AND ((c.role)::text = (memberships.role)::text) AND (c.expires_at > statement_timestamp()) AND (c.redeemed_at IS NULL) AND (u.id = memberships.user_id)))) AND (NOT finance) AND (NOT can_export)));


--
-- Name: entities; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.entities ENABLE ROW LEVEL SECURITY;

--
-- Name: events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

--
-- Name: import_runs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.import_runs ENABLE ROW LEVEL SECURITY;

--
-- Name: users invitation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY invitation ON public.users FOR INSERT WITH CHECK ((EXISTS ( SELECT
   FROM public.access_codes c
  WHERE (((c.email)::text = (users.email)::text) AND (c.role IS NOT NULL) AND (c.expires_at > statement_timestamp()) AND (c.redeemed_at IS NULL)))));


--
-- Name: links; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.links ENABLE ROW LEVEL SECURITY;

--
-- Name: memberships; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;

--
-- Name: import_runs owner_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY owner_access ON public.import_runs USING (((workspace_id = (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid) AND (tenant_id = (NULLIF(current_setting('atlas.tenant'::text, true), ''::text))::uuid) AND (user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND (EXISTS ( SELECT
   FROM (public.memberships m
     JOIN public.workspaces w ON ((w.id = m.workspace_id)))
  WHERE ((m.workspace_id = import_runs.workspace_id) AND (m.user_id = import_runs.user_id) AND m.active AND (w.tenant_id = import_runs.tenant_id) AND (NOT m.denied) AND ((m.role)::text = ANY ((ARRAY['analyst'::character varying, 'steward'::character varying])::text[])) AND ((m.expires_at IS NULL) OR (m.expires_at > statement_timestamp())))))));


--
-- Name: artifacts permitted; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY permitted ON public.artifacts USING (((tenant_id = (NULLIF(current_setting('atlas.tenant'::text, true), ''::text))::uuid) AND (workspace_id = (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid) AND (EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = artifacts.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((NOT artifacts.finance) OR m.finance) AND ((m.role)::text = ANY ((ARRAY['reader'::character varying, 'analyst'::character varying, 'publisher'::character varying, 'steward'::character varying])::text[]))))))) WITH CHECK (((tenant_id = (NULLIF(current_setting('atlas.tenant'::text, true), ''::text))::uuid) AND (workspace_id = (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid) AND (EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = artifacts.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((NOT artifacts.finance) OR m.finance) AND ((m.role)::text = ANY ((ARRAY['reader'::character varying, 'analyst'::character varying, 'publisher'::character varying, 'steward'::character varying])::text[])))))));


--
-- Name: batches permitted; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY permitted ON public.batches USING (((tenant_id = (NULLIF(current_setting('atlas.tenant'::text, true), ''::text))::uuid) AND (workspace_id = (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid) AND (EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = batches.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((NOT batches.finance) OR m.finance) AND ((m.role)::text = ANY ((ARRAY['reader'::character varying, 'analyst'::character varying, 'publisher'::character varying, 'steward'::character varying])::text[]))))))) WITH CHECK (((tenant_id = (NULLIF(current_setting('atlas.tenant'::text, true), ''::text))::uuid) AND (workspace_id = (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid) AND (EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = batches.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((NOT batches.finance) OR m.finance) AND ((m.role)::text = ANY ((ARRAY['reader'::character varying, 'analyst'::character varying, 'publisher'::character varying, 'steward'::character varying])::text[])))))));


--
-- Name: entities permitted; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY permitted ON public.entities USING (((tenant_id = ( SELECT (NULLIF(current_setting('atlas.tenant'::text, true), ''::text))::uuid AS "nullif")) AND (workspace_id = ( SELECT (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid AS "nullif")) AND (EXISTS ( SELECT
   FROM public.memberships m
  WHERE ((m.workspace_id = ( SELECT (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid AS "nullif")) AND (m.user_id = ( SELECT (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid AS "nullif")) AND m.active AND ((m.role)::text = ANY ((ARRAY['reader'::character varying, 'analyst'::character varying, 'publisher'::character varying, 'steward'::character varying])::text[]))))) AND ((NOT finance) OR (EXISTS ( SELECT
   FROM public.memberships m
  WHERE ((m.workspace_id = ( SELECT (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid AS "nullif")) AND (m.user_id = ( SELECT (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid AS "nullif")) AND m.active AND m.finance)))))) WITH CHECK (((tenant_id = ( SELECT (NULLIF(current_setting('atlas.tenant'::text, true), ''::text))::uuid AS "nullif")) AND (workspace_id = ( SELECT (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid AS "nullif")) AND (EXISTS ( SELECT
   FROM public.memberships m
  WHERE ((m.workspace_id = ( SELECT (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid AS "nullif")) AND (m.user_id = ( SELECT (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid AS "nullif")) AND m.active AND ((m.role)::text = ANY ((ARRAY['reader'::character varying, 'analyst'::character varying, 'publisher'::character varying, 'steward'::character varying])::text[]))))) AND ((NOT finance) OR (EXISTS ( SELECT
   FROM public.memberships m
  WHERE ((m.workspace_id = ( SELECT (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid AS "nullif")) AND (m.user_id = ( SELECT (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid AS "nullif")) AND m.active AND m.finance))))));


--
-- Name: events permitted; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY permitted ON public.events USING (((tenant_id = (NULLIF(current_setting('atlas.tenant'::text, true), ''::text))::uuid) AND (workspace_id = (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid) AND (EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = events.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((NOT events.finance) OR m.finance) AND ((m.role)::text = ANY ((ARRAY['auditor'::character varying, 'analyst'::character varying, 'publisher'::character varying, 'steward'::character varying])::text[]))))))) WITH CHECK (((tenant_id = (NULLIF(current_setting('atlas.tenant'::text, true), ''::text))::uuid) AND (workspace_id = (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid) AND (EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = events.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((NOT events.finance) OR m.finance) AND ((m.role)::text = ANY ((ARRAY['auditor'::character varying, 'analyst'::character varying, 'publisher'::character varying, 'steward'::character varying])::text[])))))));


--
-- Name: links permitted; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY permitted ON public.links USING (((tenant_id = ( SELECT (NULLIF(current_setting('atlas.tenant'::text, true), ''::text))::uuid AS "nullif")) AND (workspace_id = ( SELECT (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid AS "nullif")) AND (EXISTS ( SELECT
   FROM public.memberships m
  WHERE ((m.workspace_id = ( SELECT (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid AS "nullif")) AND (m.user_id = ( SELECT (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid AS "nullif")) AND m.active AND ((m.role)::text = ANY ((ARRAY['reader'::character varying, 'analyst'::character varying, 'publisher'::character varying, 'steward'::character varying])::text[]))))) AND ((NOT finance) OR (EXISTS ( SELECT
   FROM public.memberships m
  WHERE ((m.workspace_id = ( SELECT (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid AS "nullif")) AND (m.user_id = ( SELECT (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid AS "nullif")) AND m.active AND m.finance)))))) WITH CHECK (((tenant_id = ( SELECT (NULLIF(current_setting('atlas.tenant'::text, true), ''::text))::uuid AS "nullif")) AND (workspace_id = ( SELECT (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid AS "nullif")) AND (EXISTS ( SELECT
   FROM public.memberships m
  WHERE ((m.workspace_id = ( SELECT (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid AS "nullif")) AND (m.user_id = ( SELECT (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid AS "nullif")) AND m.active AND ((m.role)::text = ANY ((ARRAY['reader'::character varying, 'analyst'::character varying, 'publisher'::character varying, 'steward'::character varying])::text[]))))) AND ((NOT finance) OR (EXISTS ( SELECT
   FROM public.memberships m
  WHERE ((m.workspace_id = ( SELECT (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid AS "nullif")) AND (m.user_id = ( SELECT (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid AS "nullif")) AND m.active AND m.finance))))));


--
-- Name: artifacts personal; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY personal ON public.artifacts AS RESTRICTIVE USING (((private_to IS NULL) OR (private_to = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid)));


--
-- Name: access_codes provision; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY provision ON public.access_codes FOR INSERT WITH CHECK ((((role IS NULL) AND (EXISTS ( SELECT
   FROM (public.users u
     JOIN public.memberships m ON ((m.user_id = u.id)))
  WHERE ((m.workspace_id = access_codes.workspace_id) AND ((u.email)::text = (access_codes.email)::text) AND m.active)))) OR (((role)::text = ANY ((ARRAY['reader'::character varying, 'analyst'::character varying, 'steward'::character varying, 'publisher'::character varying, 'auditor'::character varying])::text[])) AND (EXISTS ( SELECT
   FROM public.memberships m
  WHERE ((m.workspace_id = access_codes.workspace_id) AND m.active AND (NOT m.denied) AND ((m.role)::text = 'administrator'::text) AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid)))))));


--
-- Name: users recovery; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY recovery ON public.users FOR UPDATE USING ((EXISTS ( SELECT
   FROM public.access_codes c
  WHERE (((c.email)::text = (users.email)::text) AND (c.role IS NULL) AND (c.expires_at > statement_timestamp()) AND (c.redeemed_at IS NULL)))));


--
-- Name: access_codes redeem; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY redeem ON public.access_codes FOR SELECT USING (((digest)::text = current_setting('atlas.code'::text, true)));


--
-- Name: users sign_in; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY sign_in ON public.users FOR SELECT USING (true);


--
-- Name: stock_counts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stock_counts ENABLE ROW LEVEL SECURITY;

--
-- Name: users; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

--
-- Name: artifacts valid_member; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY valid_member ON public.artifacts AS RESTRICTIVE USING ((EXISTS ( SELECT
   FROM public.memberships m
  WHERE ((m.workspace_id = artifacts.workspace_id) AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND m.active AND (NOT m.denied) AND ((m.expires_at IS NULL) OR (m.expires_at > statement_timestamp()))))));


--
-- Name: batches valid_member; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY valid_member ON public.batches AS RESTRICTIVE USING ((EXISTS ( SELECT
   FROM public.memberships m
  WHERE ((m.workspace_id = batches.workspace_id) AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND m.active AND (NOT m.denied) AND ((m.expires_at IS NULL) OR (m.expires_at > statement_timestamp()))))));


--
-- Name: entities valid_member; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY valid_member ON public.entities AS RESTRICTIVE USING (((workspace_id = ( SELECT (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid AS "nullif")) AND (EXISTS ( SELECT
   FROM public.memberships m
  WHERE ((m.workspace_id = ( SELECT (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid AS "nullif")) AND (m.user_id = ( SELECT (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid AS "nullif")) AND m.active AND (NOT m.denied) AND ((m.expires_at IS NULL) OR (m.expires_at > statement_timestamp())))))));


--
-- Name: events valid_member; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY valid_member ON public.events AS RESTRICTIVE USING ((EXISTS ( SELECT
   FROM public.memberships m
  WHERE ((m.workspace_id = events.workspace_id) AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND m.active AND (NOT m.denied) AND ((m.expires_at IS NULL) OR (m.expires_at > statement_timestamp()))))));


--
-- Name: links valid_member; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY valid_member ON public.links AS RESTRICTIVE USING (((workspace_id = ( SELECT (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid AS "nullif")) AND (EXISTS ( SELECT
   FROM public.memberships m
  WHERE ((m.workspace_id = ( SELECT (NULLIF(current_setting('atlas.workspace'::text, true), ''::text))::uuid AS "nullif")) AND (m.user_id = ( SELECT (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid AS "nullif")) AND m.active AND (NOT m.denied) AND ((m.expires_at IS NULL) OR (m.expires_at > statement_timestamp())))))));


--
-- Name: stock_counts visible_source; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY visible_source ON public.stock_counts USING ((EXISTS ( SELECT 1
   FROM public.entities
  WHERE (entities.id = stock_counts.entity_id)))) WITH CHECK (((EXISTS ( SELECT 1
   FROM public.entities
  WHERE (entities.id = stock_counts.entity_id))) AND (EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = stock_counts.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((m.role)::text = ANY ((ARRAY['analyst'::character varying, 'steward'::character varying])::text[])))))));


--
-- Name: artifacts writer_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY writer_insert ON public.artifacts AS RESTRICTIVE FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = artifacts.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((m.role)::text = ANY ((ARRAY['analyst'::character varying, 'steward'::character varying, 'publisher'::character varying])::text[]))))));


--
-- Name: batches writer_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY writer_insert ON public.batches AS RESTRICTIVE FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = batches.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((m.role)::text = ANY ((ARRAY['analyst'::character varying, 'steward'::character varying, 'publisher'::character varying])::text[]))))));


--
-- Name: entities writer_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY writer_insert ON public.entities AS RESTRICTIVE FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = entities.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((m.role)::text = ANY ((ARRAY['analyst'::character varying, 'steward'::character varying, 'publisher'::character varying])::text[]))))));


--
-- Name: events writer_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY writer_insert ON public.events AS RESTRICTIVE FOR INSERT WITH CHECK ((actor_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid));


--
-- Name: links writer_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY writer_insert ON public.links AS RESTRICTIVE FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = links.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((m.role)::text = ANY ((ARRAY['analyst'::character varying, 'steward'::character varying, 'publisher'::character varying])::text[]))))));


--
-- Name: artifacts writer_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY writer_update ON public.artifacts AS RESTRICTIVE FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = artifacts.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((m.role)::text = ANY ((ARRAY['analyst'::character varying, 'steward'::character varying, 'publisher'::character varying])::text[])))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = artifacts.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((m.role)::text = ANY ((ARRAY['analyst'::character varying, 'steward'::character varying, 'publisher'::character varying])::text[]))))));


--
-- Name: batches writer_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY writer_update ON public.batches AS RESTRICTIVE FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = batches.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((m.role)::text = ANY ((ARRAY['analyst'::character varying, 'steward'::character varying, 'publisher'::character varying])::text[])))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = batches.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((m.role)::text = ANY ((ARRAY['analyst'::character varying, 'steward'::character varying, 'publisher'::character varying])::text[]))))));


--
-- Name: entities writer_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY writer_update ON public.entities AS RESTRICTIVE FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = entities.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((m.role)::text = ANY ((ARRAY['analyst'::character varying, 'steward'::character varying, 'publisher'::character varying])::text[])))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = entities.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((m.role)::text = ANY ((ARRAY['analyst'::character varying, 'steward'::character varying, 'publisher'::character varying])::text[]))))));


--
-- Name: events writer_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY writer_update ON public.events AS RESTRICTIVE FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = events.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((m.role)::text = ANY ((ARRAY['analyst'::character varying, 'steward'::character varying, 'publisher'::character varying])::text[])))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = events.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((m.role)::text = ANY ((ARRAY['analyst'::character varying, 'steward'::character varying, 'publisher'::character varying])::text[]))))));


--
-- Name: links writer_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY writer_update ON public.links AS RESTRICTIVE FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = links.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((m.role)::text = ANY ((ARRAY['analyst'::character varying, 'steward'::character varying, 'publisher'::character varying])::text[])))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = links.workspace_id) AND m.active AND (m.user_id = (NULLIF(current_setting('atlas.actor'::text, true), ''::text))::uuid) AND ((m.role)::text = ANY ((ARRAY['analyst'::character varying, 'steward'::character varying, 'publisher'::character varying])::text[]))))));


--
-- Name: FUNCTION atlas_retention_preview(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.atlas_retention_preview() FROM PUBLIC;
GRANT ALL ON FUNCTION public.atlas_retention_preview() TO atlas_app;


--
-- Name: TABLE access_codes; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT ON TABLE public.access_codes TO atlas_app;


--
-- Name: COLUMN access_codes.redeemed_at; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE(redeemed_at) ON TABLE public.access_codes TO atlas_app;


--
-- Name: COLUMN access_codes.updated_at; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE(updated_at) ON TABLE public.access_codes TO atlas_app;


--
-- Name: TABLE ar_internal_metadata; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.ar_internal_metadata TO atlas_app;


--
-- Name: TABLE artifacts; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT ON TABLE public.artifacts TO atlas_app;


--
-- Name: TABLE batches; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.batches TO atlas_app;


--
-- Name: TABLE entities; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.entities TO atlas_app;


--
-- Name: TABLE events; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT ON TABLE public.events TO atlas_app;


--
-- Name: TABLE import_runs; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.import_runs TO atlas_app;


--
-- Name: TABLE links; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.links TO atlas_app;


--
-- Name: TABLE memberships; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT ON TABLE public.memberships TO atlas_app;


--
-- Name: COLUMN memberships.finance; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE(finance) ON TABLE public.memberships TO atlas_app;


--
-- Name: COLUMN memberships.active; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE(active) ON TABLE public.memberships TO atlas_app;


--
-- Name: COLUMN memberships.epoch; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE(epoch) ON TABLE public.memberships TO atlas_app;


--
-- Name: COLUMN memberships.can_export; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE(can_export) ON TABLE public.memberships TO atlas_app;


--
-- Name: COLUMN memberships.expires_at; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE(expires_at) ON TABLE public.memberships TO atlas_app;


--
-- Name: COLUMN memberships.denied; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE(denied) ON TABLE public.memberships TO atlas_app;


--
-- Name: TABLE schema_migrations; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.schema_migrations TO atlas_app;


--
-- Name: TABLE sessions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.sessions TO atlas_app;


--
-- Name: TABLE solid_cable_messages; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.solid_cable_messages TO atlas_app;


--
-- Name: SEQUENCE solid_cable_messages_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.solid_cable_messages_id_seq TO atlas_app;


--
-- Name: TABLE solid_queue_batch_executions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.solid_queue_batch_executions TO atlas_app;


--
-- Name: SEQUENCE solid_queue_batch_executions_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.solid_queue_batch_executions_id_seq TO atlas_app;


--
-- Name: TABLE solid_queue_batches; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.solid_queue_batches TO atlas_app;


--
-- Name: SEQUENCE solid_queue_batches_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.solid_queue_batches_id_seq TO atlas_app;


--
-- Name: TABLE solid_queue_blocked_executions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.solid_queue_blocked_executions TO atlas_app;


--
-- Name: SEQUENCE solid_queue_blocked_executions_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.solid_queue_blocked_executions_id_seq TO atlas_app;


--
-- Name: TABLE solid_queue_claimed_executions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.solid_queue_claimed_executions TO atlas_app;


--
-- Name: SEQUENCE solid_queue_claimed_executions_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.solid_queue_claimed_executions_id_seq TO atlas_app;


--
-- Name: TABLE solid_queue_failed_executions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.solid_queue_failed_executions TO atlas_app;


--
-- Name: SEQUENCE solid_queue_failed_executions_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.solid_queue_failed_executions_id_seq TO atlas_app;


--
-- Name: TABLE solid_queue_jobs; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.solid_queue_jobs TO atlas_app;


--
-- Name: SEQUENCE solid_queue_jobs_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.solid_queue_jobs_id_seq TO atlas_app;


--
-- Name: TABLE solid_queue_pauses; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.solid_queue_pauses TO atlas_app;


--
-- Name: SEQUENCE solid_queue_pauses_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.solid_queue_pauses_id_seq TO atlas_app;


--
-- Name: TABLE solid_queue_processes; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.solid_queue_processes TO atlas_app;


--
-- Name: SEQUENCE solid_queue_processes_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.solid_queue_processes_id_seq TO atlas_app;


--
-- Name: TABLE solid_queue_ready_executions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.solid_queue_ready_executions TO atlas_app;


--
-- Name: SEQUENCE solid_queue_ready_executions_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.solid_queue_ready_executions_id_seq TO atlas_app;


--
-- Name: TABLE solid_queue_recurring_executions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.solid_queue_recurring_executions TO atlas_app;


--
-- Name: SEQUENCE solid_queue_recurring_executions_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.solid_queue_recurring_executions_id_seq TO atlas_app;


--
-- Name: TABLE solid_queue_recurring_tasks; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.solid_queue_recurring_tasks TO atlas_app;


--
-- Name: SEQUENCE solid_queue_recurring_tasks_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.solid_queue_recurring_tasks_id_seq TO atlas_app;


--
-- Name: TABLE solid_queue_scheduled_executions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.solid_queue_scheduled_executions TO atlas_app;


--
-- Name: SEQUENCE solid_queue_scheduled_executions_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.solid_queue_scheduled_executions_id_seq TO atlas_app;


--
-- Name: TABLE solid_queue_semaphores; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.solid_queue_semaphores TO atlas_app;


--
-- Name: SEQUENCE solid_queue_semaphores_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.solid_queue_semaphores_id_seq TO atlas_app;


--
-- Name: TABLE stock_counts; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT ON TABLE public.stock_counts TO atlas_app;


--
-- Name: TABLE tenants; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.tenants TO atlas_app;


--
-- Name: TABLE users; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT ON TABLE public.users TO atlas_app;


--
-- Name: COLUMN users.password_digest; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE(password_digest) ON TABLE public.users TO atlas_app;


--
-- Name: COLUMN users.updated_at; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE(updated_at) ON TABLE public.users TO atlas_app;


--
-- Name: TABLE workspaces; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT ON TABLE public.workspaces TO atlas_app;


--
-- Name: COLUMN workspaces.watermark; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE(watermark) ON TABLE public.workspaces TO atlas_app;


--
-- Name: COLUMN workspaces.legal_hold; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE(legal_hold) ON TABLE public.workspaces TO atlas_app;


--
-- Name: COLUMN workspaces.retain_days; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE(retain_days) ON TABLE public.workspaces TO atlas_app;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT,USAGE ON SEQUENCES TO atlas_app;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT,INSERT,DELETE,UPDATE ON TABLES TO atlas_app;


--
-- PostgreSQL database dump complete
--

INSERT INTO public.schema_migrations (version) VALUES ('20261223000100');
INSERT INTO public.schema_migrations (version) VALUES ('20261223000200');
INSERT INTO public.schema_migrations (version) VALUES ('20261223000300');
INSERT INTO public.schema_migrations (version) VALUES ('20261223000400');
INSERT INTO public.schema_migrations (version) VALUES ('20261223000500');
INSERT INTO public.schema_migrations (version) VALUES ('20261223000600');
INSERT INTO public.schema_migrations (version) VALUES ('20261223000700');
INSERT INTO public.schema_migrations (version) VALUES ('20261223000800');
INSERT INTO public.schema_migrations (version) VALUES ('20261224000900');
