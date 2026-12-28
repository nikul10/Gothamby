import { Activity, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Network,
  Columns3,
  History,
  GitCompareArrows,
  Clock3,
  FileText,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  CheckCheck,
  Bookmark,
} from "lucide-react";
import type { Book, Entry, AgencyName } from "../agency";
import { api } from "../api";
import Citation, { type Ref } from "../copilot/Source";
import { utc } from "../insights/shared";
import Compare from "./Compare";
import AlertLog from "../alerts/AlertLog";
import Graph from "./Graph";
import Hypotheses from "./Hypotheses";
import {
  reviewPath,
  type Open,
  type ReviewData,
  type TimelineData,
} from "./model";
import "../copilot/copilot.css";
import "./review.css";

function Timeline({
  data,
  open,
  member,
}: {
  data: ReviewData;
  open: Open;
  member: string;
}) {
  const [input, edit] = useState("");
  const [q, search] = useState("");
  const [group, filter] = useState("all");
  const [order, sort] = useState("desc");
  const [page, go] = useState(1);
  const path =
    reviewPath(data.record.stream_id) +
    "/timeline?" +
    new URLSearchParams({ group, order, q, page: String(page) });
  const query = useQuery({
    queryKey: ["agency-timeline", member, data.watermark, path],
    queryFn: () => api<TimelineData>(path),
  });
  const feed = query.data;
  return (
    <section className="panel rv-panel">
      <header>
        <Clock3 size={18} />
        <h2>Record timeline</h2>
        <small>
          {feed ? feed.total + (feed.total === 1 ? " event" : " events") : ""}
        </small>
        <select
          className="right"
          aria-label="Timeline filter"
          value={group}
          onChange={(e) => {
            filter(e.target.value);
            go(1);
          }}
        >
          <option value="all">All events</option>
          <option value="records">Record revisions</option>
          <option value="documents">Documents & reports</option>
          <option value="tasks">Follow-ups</option>
          <option value="video">Video notes</option>
        </select>
        <select
          aria-label="Time order"
          value={order}
          onChange={(e) => {
            sort(e.target.value);
            go(1);
          }}
        >
          <option value="desc">Newest first</option>
          <option value="asc">Oldest first</option>
        </select>
      </header>
      <form
        className="row wrap rv-find"
        onSubmit={(e) => {
          e.preventDefault();
          search(input.trim());
          go(1);
        }}
      >
        <input
          type="search"
          maxLength={120}
          value={input}
          aria-label="Search timeline"
          placeholder="Find notes, actions or document text"
          onChange={(e) => edit(e.target.value)}
        />
        <button>Find events</button>
        {q && (
          <button
            type="button"
            onClick={() => {
              edit("");
              search("");
              go(1);
            }}
          >
            Clear “{q}”
          </button>
        )}
      </form>
      {query.isError ? (
        <p role="alert">
          Timeline unavailable.{" "}
          <button onClick={() => query.refetch()}>Retry</button>
        </p>
      ) : !feed ? (
        <p role="status">Loading history…</p>
      ) : (
        <>
          {feed.events.length === 0 && (
            <p role="status">No events match this filter.</p>
          )}
          <div className="rv-events">
            {feed.events.map((e) => (
              <button
                key={e.id}
                className="rv-event"
                onClick={() => open(e.id)}
              >
                <small>{utc(e.created_at)}</small>
                <span className="rv-point" />
                <span>
                  <span className="row wrap">
                    <b>{e.action}</b>
                    <small>
                      {e.document ? "Document" : "r" + e.revision} · {e.state}
                    </small>
                  </span>
                  {(e.seal || e.task) && <strong>{e.seal || e.task}</strong>}
                  <span>{e.detail}</span>
                  {e.actor && <small>{e.actor}</small>}
                </span>
                <ArrowUpRight size={16} />
              </button>
            ))}
          </div>
          {feed.total > 12 && (
            <footer className="row">
              <button
                disabled={page === 1}
                aria-label="Previous events"
                onClick={() => go(page - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <small>
                Page {page} of {Math.ceil(feed.total / 12)}
              </small>
              <button
                disabled={page * 12 >= feed.total}
                aria-label="Next events"
                onClick={() => go(page + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </footer>
          )}
        </>
      )}
    </section>
  );
}

function Report({
  data,
  open,
  canEdit,
  refresh,
}: {
  data: ReviewData;
  open: Open;
  canEdit: boolean;
  refresh: () => void;
}) {
  const [note, edit] = useState("");
  const [approved, approve] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [key, renew] = useState(() => crypto.randomUUID());
  const [error, fail] = useState("");
  const { draft, record, watermark } = data;
  async function save() {
    if (busy || approved !== watermark) return;
    setBusy(true);
    fail("");
    try {
      const saved = await api<{ id: string }>(
        reviewPath(record.stream_id) + "/reports",
        { record_id: record.id, note, reviewed: true },
        watermark,
        "POST",
        key,
      );
      approve(undefined);
      edit("");
      renew(crypto.randomUUID());
      refresh();
      open(saved.id);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="rv-split">
      <section className="panel rv-panel">
        <header>
          <FileText size={17} />
          <h2>Generated report</h2>
          <small className="right">Draft · r{record.revision}</small>
        </header>
        <div className="rv-block">
          <h3>{draft.title}</h3>
          <div
            className="rv-paper"
            tabIndex={0}
            role="region"
            aria-label="Generated report text"
          >
            {draft.text}
          </div>
          {canEdit ? (
            <>
              <label>
                Reviewer note
                <textarea
                  disabled={busy}
                  value={note}
                  maxLength={1200}
                  placeholder="Optional context for the next reviewer"
                  onChange={(e) => {
                    edit(e.target.value);
                    approve(undefined);
                    renew(crypto.randomUUID());
                  }}
                />
              </label>
              <label className="row">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={approved === watermark}
                  onChange={(e) =>
                    approve(e.target.checked ? watermark : undefined)
                  }
                />
                I reviewed this report for the training workspace.
              </label>
              <button
                className="agency-primary"
                disabled={busy || approved !== watermark}
                onClick={save}
              >
                <CheckCheck size={16} />
                {busy ? "Saving…" : "Save report"}
              </button>
              {error && <p role="alert">{error}</p>}
            </>
          ) : (
            <small>Analysts and publishers can save reviewed reports.</small>
          )}
          <small>
            Saving adds a frozen copy to the shared document library. Only
            members with export access can download a PDF.
          </small>
        </div>
      </section>
      <div className="rv-stack">
        <section className="panel rv-panel">
          <header>
            <Bookmark size={16} />
            <h2>Saved reports</h2>
            <small>{data.reports}</small>
          </header>
          <div className="rv-block">
            {!data.saved.length && (
              <small>No reports saved for this record yet.</small>
            )}
            {data.saved.map((r) => (
              <button key={r.id} onClick={() => open(r.id)}>
                {utc(r.created_at)} ·{" "}
                {r.base === record.id ? "Current revision" : "Earlier revision"}
              </button>
            ))}
            {data.reports > 8 && (
              <small>
                Showing the newest eight. Find older reports in the timeline.
              </small>
            )}
          </div>
        </section>
        <section className="panel rv-panel">
          <header>
            <h2>Draft citations</h2>
            <small>{draft.references.length}</small>
          </header>
          <div className="rv-block">
            {draft.references.map((r) => (
              <button key={r.id} onClick={() => open(r.id)}>
                <b>[{r.label}]</b>
                {r.title}
                <ArrowUpRight size={14} />
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

const tabs = [
  ["Knowledge graph", Network],
  ["Timeline", Clock3],
  ["Compare", GitCompareArrows],
  ["Hypotheses", Columns3],
  ["Report", FileText],
  ["Alert history", History],
] as const;
export default function Review({
  book,
  portal,
  stream,
  focus,
  canEdit,
  canExport,
  pick,
  refresh,
}: {
  book: Book;
  portal: AgencyName;
  stream: string;
  focus: Open;
  canEdit: boolean;
  canExport: boolean;
  pick: (r: Entry) => void;
  refresh: () => void;
}) {
  const [matrixRecord, keepMatrix] = useState("");
  const [tab, show] = useState("Knowledge graph");
  const [source, inspect] = useState<Ref>();
  const [trail, track] = useState<string[]>([]);
  const id = stream || book.items[0]?.stream_id;
  const query = useQuery({
    queryKey: ["agency-review", book.member, id, book.watermark],
    queryFn: () => api<ReviewData>(reviewPath(id)),
    enabled: !!id,
    placeholderData: (previous) =>
      previous?.record.stream_id === id ? previous : undefined,
  });
  const data = query.data;
  function navigate(next: string) {
    keepMatrix("");
    focus(next);
    show("Knowledge graph");
    inspect(undefined);
  }
  function follow(next: string) {
    if (id !== next) track([...trail, id].slice(-20));
    navigate(next);
  }
  function open(id: string) {
    inspect({ id });
  }
  if (!id)
    return <p>Register a training record to start reviewing connections.</p>;
  return (
    <div className="rv rv-stack">
      <div className="row wrap rv-top">
        {trail.length > 0 && (
          <button
            onClick={() => {
              track(trail.slice(0, -1));
              navigate(trail.at(-1)!);
            }}
          >
            <ChevronLeft size={15} />
            Back one record
          </button>
        )}
        <label>
          Focus record
          <select
            aria-label="Focus record"
            value={id}
            onChange={(e) => {
              track([]);
              navigate(e.target.value);
            }}
          >
            {!book.items.some((r) => r.stream_id === id) && (
              <option value={id}>
                {data?.record.title ?? "Selected record"}
              </option>
            )}
            {book.items.map((r) => (
              <option value={r.stream_id} key={r.stream_id}>
                {r.title} · {r.stream_id.slice(0, 8).toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        <small className="right">
          {portal} ·{" "}
          {data
            ? "r" +
              data.record.revision +
              " · " +
              data.documents +
              " linked documents · " +
              data.reports +
              " reports"
            : ""}
        </small>
      </div>
      <div className="row wrap rv-tabs">
        {tabs.map(([name, Icon]) => (
          <button
            key={name}
            aria-pressed={tab === name}
            onClick={() => {
              if (name === "Hypotheses") keepMatrix(id);
              show(name);
            }}
          >
            <Icon size={16} />
            {name}
          </button>
        ))}
      </div>
      {query.isError ? (
        <p role="alert">
          Unable to load this record.{" "}
          <button onClick={() => query.refetch()}>Retry</button>
        </p>
      ) : !data ? (
        <p role="status">Loading record…</p>
      ) : tab === "Alert history" ? (
        <AlertLog
          book={book}
          stream={id}
          open={open}
          watermark={data.watermark}
        />
      ) : tab === "Timeline" ? (
        <Timeline data={data} member={book.member} open={open} key={id} />
      ) : tab === "Compare" ? (
        <Compare data={data} book={book} open={open} key={id} />
      ) : tab === "Hypotheses" ? null : tab === "Report" ? (
        <Report
          data={data}
          open={open}
          canEdit={canEdit}
          refresh={refresh}
          key={id}
        />
      ) : (
        <Graph data={data} open={open} follow={follow} key={id} />
      )}
      {data && matrixRecord === id && !query.isError && (
        <Activity mode={tab === "Hypotheses" ? "visible" : "hidden"}>
          <Hypotheses
            key={id}
            data={data}
            book={book}
            portal={portal}
            canEdit={canEdit}
            refresh={refresh}
            open={open}
          />
        </Activity>
      )}
      {source && (
        <Citation
          key={source.id}
          source={source}
          book={book}
          pick={pick}
          open={inspect}
          canExport={canExport}
          review={follow}
          close={() => inspect(undefined)}
        />
      )}
    </div>
  );
}
