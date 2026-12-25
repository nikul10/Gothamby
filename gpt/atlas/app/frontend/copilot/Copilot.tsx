import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  ArrowRight,
  Search,
  FileText,
  BookOpen,
  Sparkles,
  Waypoints,
  ChevronLeft,
  ChevronRight,
  ScanText,
  Clock3,
  ShieldCheck,
} from "lucide-react";
import { api } from "../api";
import type { Book, Entry, AgencyName } from "../agency";
import { utc } from "../insights/shared";
import Documents from "./Documents";
import Citation, { type Ref } from "./Source";
import "./copilot.css";
type Scope = "all" | "records" | "history" | "documents" | "video";
type Filters = { match: "all" | "any"; from: string; through: string };
const defaults: Filters = { match: "all", from: "", through: "" };
type Query = Partial<Filters> & {
  mode: "ask" | "search";
  question: string;
  scope: Scope;
  page: number;
};
type Hit = Pick<
  Entry,
  "id" | "stream_id" | "title" | "revision" | "created_at"
> & {
  kind: string;
  current: boolean;
  label: string;
  excerpt: string;
  page: number | null;
};
type Response = {
  mode: "report" | "passage" | "lookup" | "unsupported" | "search";
  answer: string;
  total: number;
  page: number;
  now: string;
  sources: Hit[];
};
type Mode = "ask" | "search" | "docs";
const suggestions = {
  Police: [
    "Which complaints have been waiting for more than 48 hours?",
    "Show open urgent incidents",
    "List unresolved reports",
  ],
  CID: [
    "Which case files have incomplete evidence documentation?",
    "Pending custody transfers",
    "Which files are open?",
  ],
  Defence: [
    "Which equipment needs maintenance?",
    "Which relief units are available?",
    "Total repair hours",
  ],
};
const scopes = {
  all: "All sources",
  records: "Current records",
  history: "Past revisions",
  documents: "Documents",
  video: "Video notes",
};
function Marked({ text, request }: { text: string; request: Query }) {
  if (request.mode !== "search") return text;
  const words = (request.question.match(/"[^"]*"|[^"\s]+/g) ?? [])
    .map((t) => t.replaceAll('"', "").trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  if (!words.length) return text;
  const safe = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return (
    <>
      {text
        .split(new RegExp("(" + safe.join("|") + ")", "gi"))
        .map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))}
    </>
  );
}
function Results({
  book,
  request,
  open,
  turn,
}: {
  book: Book;
  request: Query;
  open: (r: Ref) => void;
  turn: (v: Query) => void;
}) {
  const query = useQuery({
    queryKey: ["agency-results", book.member, book.watermark, request],
    queryFn: () => api<Response>("agency/discover", request),
    retry: false,
    refetchInterval: 60000,
  });
  if (query.isError)
    return (
      <p role="alert">
        {query.error.message}{" "}
        <button onClick={() => query.refetch()}>Retry</button>
      </p>
    );
  if (!query.data) return <p role="status">Checking workspace sources…</p>;
  const { answer, mode, total, page, now, sources } = query.data;
  return (
    <section className="panel cp-box cp-result">
      <div className="row wrap">
        <small>
          {mode === "passage"
            ? "Quoted from source 1 · Page " + sources[0].page
            : mode === "report"
              ? "Verified register query"
              : mode === "search"
                ? scopes[request.scope]
                : "Source lookup"}{" "}
          · {utc(now)}
        </small>
        <small className="right">
          {total} {total === 1 ? "source" : "sources"}
        </small>
      </div>
      <h2 role="status">
        {mode === "report" && <strong>{total} · </strong>}
        {mode === "passage" ? "“" + answer + "”" : answer}
      </h2>
      {mode === "report" && (
        <small>
          Counted across the current workspace. Open a citation to verify the
          underlying entry.
        </small>
      )}
      {mode === "passage" && (
        <small>
          Quoted from a reviewed document. Verify the context in source 1 before
          acting.
        </small>
      )}
      {mode === "lookup" && (
        <small>Review the original wording before drawing conclusions.</small>
      )}
      {sources.map((r, i) => (
        <button className="cp-hit" key={r.id} onClick={() => open(r)}>
          <span className="cp-index">{(page - 1) * 10 + i + 1}</span>
          <span className="cp-stack">
            <small>
              {r.kind === "agency_document"
                ? "Document"
                : r.current
                  ? "Current record"
                  : "Past revision"}{" "}
              · {r.label} · {r.page ? "p" + r.page : "r" + r.revision}
            </small>
            <b>
              <Marked text={r.title} request={request} />
            </b>
            <span>
              <Marked text={r.excerpt} request={request} />
            </span>
            <small>
              {r.stream_id.slice(0, 8).toUpperCase()} · {utc(r.created_at)}
            </small>
          </span>
          <ArrowUpRight size={16} />
        </button>
      ))}
      {!sources.length && mode !== "unsupported" && (
        <p>
          {total
            ? "This page has no results. Try the previous page."
            : mode === "report"
              ? "No matching entries at the time of this check."
              : "No matches. Try fewer words or change the source filter."}
        </p>
      )}
      {(total > 10 || page > 1) && (
        <div className="row cp-nav">
          <button
            aria-label="Previous sources"
            disabled={page === 1}
            onClick={() => turn({ ...request, page: page - 1 })}
          >
            <ChevronLeft size={15} />
          </button>
          <small>
            Page {page} of {Math.ceil(total / 10)}
          </small>
          <button
            aria-label="Next sources"
            disabled={page * 10 >= total}
            onClick={() => turn({ ...request, page: page + 1 })}
          >
            <ChevronRight size={15} />
          </button>
        </div>
      )}
    </section>
  );
}
export default function Copilot({
  portal,
  book,
  canEdit,
  pick,
  refresh,
  review,
  canExport,
}: {
  portal: AgencyName;
  book: Book;
  canEdit: boolean;
  pick: (r: Entry) => void;
  refresh: () => void;
  review: (stream: string) => void;
  canExport: boolean;
}) {
  const [tab, select] = useState<Mode>("ask");
  const [term, type] = useState("");
  const [scope, filter] = useState<Scope>("all");
  const [filters, setFilters] = useState(defaults);
  const [request, run] = useState<Query>();
  const [source, open] = useState<Ref>();
  const [notice, announce] = useState("");
  const [recent, setRecent] = useState<Query[]>([]);
  function switchTab(next: Mode) {
    if (next === tab) return;
    select(next);
    run(undefined);
    type("");
    filter("all");
    setFilters(defaults);
    announce("");
  }
  function search(next: Query) {
    announce("");
    type(next.question);
    filter(next.scope);
    setFilters({
      match: next.match ?? "all",
      from: next.from ?? "",
      through: next.through ?? "",
    });
    select(next.mode);
    run(next);
    setRecent(
      [
        next,
        ...recent.filter(
          (r) =>
            r.mode !== next.mode ||
            r.question !== next.question ||
            r.scope !== next.scope,
        ),
      ].slice(0, 4),
    );
  }
  function ask(question: string) {
    search({ question, mode: "ask", scope: "all", page: 1 });
  }
  function library() {
    search({ mode: "search", scope: "documents", question: "", page: 1 });
  }
  const askMode = tab === "ask";
  return (
    <div className="cp cp-stack">
      <div className="cp-tabs row wrap">
        {(
          [
            ["ask", "Ask Copilot", Sparkles],
            ["search", "Universal search", Search],
            ["docs", "Document intelligence", ScanText],
          ] as const
        ).map(([key, title, Icon]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() => switchTab(key)}
          >
            <Icon size={16} />
            {title}
          </button>
        ))}
        <small className="row right">
          <ShieldCheck size={15} />
          {portal} only · Local processing
        </small>
      </div>
      {notice && <p role="status">{notice}</p>}
      {tab === "docs" ? (
        <Documents
          portal={portal}
          book={book}
          canEdit={canEdit}
          saved={(id) => {
            refresh();
            library();
            announce("Document saved to the workspace.");
            open({ id });
          }}
        />
      ) : (
        <div className="cp-grid">
          <div className="cp-stack">
            <section className="panel cp-box cp-intro">
              <div className="row">
                <span className="cp-sigil">
                  {askMode ? <Waypoints size={26} /> : <Search size={24} />}
                </span>
                <div>
                  <small className="mono">
                    {askMode ? "LOCAL QUESTION MODEL" : "WORKSPACE INDEX"}
                  </small>
                  <h2>
                    {askMode
                      ? "Ask about " + portal + " records"
                      : "Find a source"}
                  </h2>
                </div>
              </div>
              <p>
                {askMode
                  ? "Ask a supported question for a source-linked report. Other questions return matching passages when available."
                  : "Search titles, IDs, notes, follow-ups, exhibits, video observations and reviewed documents. Use double quotes for an exact phrase. Filter by the date of each revision."}
              </p>
              <form
                className="cp-question"
                onSubmit={(e) => {
                  e.preventDefault();
                  search({
                    mode: tab,
                    question: term.trim(),
                    scope,
                    page: 1,
                    ...(!askMode ? filters : {}),
                  });
                }}
              >
                {!askMode && (
                  <select
                    aria-label="Search scope"
                    value={scope}
                    onChange={(e) => {
                      filter(e.target.value as Scope);
                      run(undefined);
                    }}
                  >
                    {Object.entries(scopes).map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                )}
                <input
                  aria-label={askMode ? "Ask a question" : "Search all sources"}
                  maxLength={200}
                  value={term}
                  placeholder={
                    askMode
                      ? suggestions[portal][1]
                      : "Enter a reference or keywords"
                  }
                  onChange={(e) => {
                    type(e.target.value);
                    run(undefined);
                  }}
                />
                <button
                  className="agency-primary"
                  disabled={!term.trim() && scope !== "documents"}
                >
                  {askMode ? "Ask" : "Search"}
                  <ArrowRight size={15} />
                </button>
              </form>
              {!askMode && (
                <div className="cp-filters row wrap">
                  <label>
                    Match
                    <select
                      aria-label="Match"
                      value={filters.match}
                      onChange={(e) => {
                        setFilters({
                          ...filters,
                          match: e.target.value as Filters["match"],
                        });
                        run(undefined);
                      }}
                    >
                      <option value="all">All terms</option>
                      <option value="any">Any term</option>
                    </select>
                  </label>
                  {(["from", "through"] as const).map((k) => (
                    <label key={k}>
                      {k === "from" ? "From UTC" : "Through UTC"}
                      <input
                        type="date"
                        value={filters[k]}
                        onChange={(e) => {
                          setFilters({ ...filters, [k]: e.target.value });
                          run(undefined);
                        }}
                      />
                    </label>
                  ))}
                  <button
                    onClick={() => {
                      setFilters(defaults);
                      run(undefined);
                    }}
                  >
                    Reset filters
                  </button>
                </div>
              )}
              <small>
                {askMode
                  ? "Read-only answers · Check the cited evidence before acting."
                  : "Includes records beyond the first 500 · Up to 12 terms · Newest first"}
              </small>
            </section>
            {request ? (
              <Results book={book} request={request} open={open} turn={run} />
            ) : askMode ? (
              <section className="cp-stack">
                <h2>Suggested questions</h2>
                <div className="cp-prompts">
                  {[
                    ...suggestions[portal],
                    "Today’s shift summary",
                    "Overdue follow-ups",
                    "My follow-ups",
                  ].map((q, i) => (
                    <button key={q} onClick={() => ask(q)}>
                      <small>
                        {i < 3 ? portal : "Workspace"} · 0{i + 1}
                        <ArrowUpRight size={15} />
                      </small>
                      <b>{q}</b>
                    </button>
                  ))}
                </div>
              </section>
            ) : (
              <section className="cp-box panel">
                <h2>Search tips</h2>
                <p>
                  Choose Current records for the latest state or Past revisions
                  for earlier notes. Search by a seal, a file reference or a
                  phrase from a document. Select Documents with an empty search
                  to browse everything saved.
                </p>
              </section>
            )}
          </div>
          <aside className="cp-stack">
            <section className="panel cp-box">
              <h3 className="row">
                <BookOpen size={17} />
                Source library
              </h3>
              <button onClick={library}>
                <FileText size={16} />
                Browse documents
                <ArrowRight className="right" size={15} />
              </button>
              <button onClick={() => switchTab("docs")}>
                <ScanText size={16} />
                Read a document
                <ArrowRight className="right" size={15} />
              </button>
              <button
                onClick={() => ask("Follow-ups due in the next 24 hours")}
              >
                <Clock3 size={16} />
                Due in 24 hours
                <ArrowRight className="right" size={15} />
              </button>
              <button onClick={() => ask("Video observations")}>
                <Clock3 size={16} />
                Video observations
                <ArrowRight className="right" size={15} />
              </button>
            </section>
            {recent.length > 0 && (
              <section className="panel cp-box">
                <h3>Recent in this view</h3>
                {recent.map((r, i) => (
                  <button
                    className="cp-recent"
                    key={i}
                    onClick={() => search(r)}
                  >
                    {r.question || "All documents"}
                  </button>
                ))}
                <button onClick={() => setRecent([])}>Clear recent</button>
              </section>
            )}
            <section className="panel cp-box">
              <h3>How answers work</h3>
              <p>
                A local classifier chooses from approved reports. Counts come
                from authorized records. Document passages are quoted from
                reviewed text. Copilot cannot edit records or take actions.
              </p>
              <small>Only use fictional training material.</small>
            </section>
          </aside>
        </div>
      )}
      {source && (
        <Citation
          key={source.id}
          book={book}
          source={source}
          review={review}
          canExport={canExport}
          open={open}
          pick={pick}
          close={() => open(undefined)}
        />
      )}
    </div>
  );
}
