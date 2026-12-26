import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  History,
  Plus,
  RotateCcw,
  Inbox,
} from "lucide-react";
import { api } from "../api";
import { type AgencyName, type Book, type Entry } from "../agency";
import { ownerName } from "../followUp";
import { utc } from "../insights/shared";
import {
  filters,
  type Detail,
  type Filter,
  type List,
  type Send,
  responseOptions,
} from "./model";
import Compose, { Snapshot } from "./Compose";
import Citation, { type Ref } from "../copilot/Source";
import "../copilot/copilot.css";
import "../review/review.css";
import "../alerts/alerts.css";
import "./handovers.css";

type Props = {
  initialId?: string;
  book: Book;
  portal: AgencyName;
  canEdit: boolean;
  canExport: boolean;
  refresh: () => void;
  review: Send;
  pick: (item: Entry) => void;
};
function Respond({
  data,
  book,
  saved,
  correct,
}: {
  data: Detail;
  book: Book;
  saved: Send;
  correct: () => void;
}) {
  const [response, write] = useState("");
  const [approved, approve] = useState<number>();
  const [key, renew] = useState(() => crypto.randomUUID());
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const { handover: h, watermark } = data;
  const options = responseOptions(
    h,
    book.member,
    data.items.some((p) => !!p.change),
  );
  if (h.id !== data.head || !options.length) return null;
  if (options.includes("Correct"))
    return (
      <button className="agency-primary" onClick={correct}>
        Correct and resend
      </button>
    );
  async function act(operation: string) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      const result = await api<{ id: string }>(
        "agency/handovers/" + h.id + "/respond",
        {
          operation,
          response,
          reviewed: operation === "Acknowledge" && approved === watermark,
        },
        watermark,
        "POST",
        key,
      );
      saved(result.id);
    } catch (e) {
      fail((e as Error).message);
      wait(false);
      approve(undefined);
    }
  }
  return (
    <div className="rv-stack">
      <label>
        Response note
        <textarea
          placeholder="Explain your decision"
          maxLength={500}
          disabled={busy}
          value={response}
          onChange={(e) => {
            write(e.target.value);
            approve(undefined);
            renew(crypto.randomUUID());
          }}
        />
      </label>
      {options.includes("Acknowledge") && (
        <label className="row">
          <input
            type="checkbox"
            checked={approved === watermark}
            disabled={busy}
            onChange={(e) => approve(e.target.checked ? watermark : undefined)}
          />
          I checked the handover and its sources.
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="row wrap">
        {options.map((op) => (
          <button
            key={op}
            className={op === "Acknowledge" ? "agency-primary" : ""}
            disabled={
              busy ||
              !response.trim() ||
              (op === "Acknowledge" && approved !== watermark)
            }
            onClick={() => act(op)}
          >
            {op === "Return"
              ? "Return for correction"
              : op === "Withdraw"
                ? "Withdraw handover"
                : op}
          </button>
        ))}
      </div>
    </div>
  );
}
function Read({
  book,
  data,
  open,
  review,
  canEdit,
  saved,
  select,
  compose,
}: {
  book: Book;
  data: Detail;
  open: Send;
  review: Send;
  canEdit: boolean;
  saved: Send;
  select: Send;
  compose: () => void;
}) {
  const { handover: h } = data;
  const changes = data.items.filter((p) => p.change).length;
  return (
    <div className="rv-stack">
      <section className="rv-panel panel">
        <header>
          <ClipboardList size={17} />
          <h2>{h.title}</h2>
          <small className="right">
            {h.state} · v{h.revision}
          </small>
        </header>
        <div className="rv-block">
          {data.head !== h.id && (
            <button onClick={() => select(data.head)}>
              Earlier version · View latest
            </button>
          )}
          <small>
            {ownerName(h.sender, book)} → {ownerName(h.recipient, book)} ·{" "}
            {utc(h.created_at)}
          </small>
          {h.due && (
            <p
              className={
                data.head === h.id && h.timing === "Overdue" ? "ho-warning" : ""
              }
            >
              {data.head !== h.id && h.state === "Pending"
                ? "Original deadline"
                : h.timing}{" "}
              · {utc(h.due)}
            </p>
          )}
          <p className="al-note">{data.note}</p>
          {data.response && (
            <p className="al-note">
              {ownerName(h.actor, book)} · {data.response}
            </p>
          )}
          {!!changes && (
            <p className="ho-warning">
              {changes} of {h.count} alerts changed since submission.{" "}
              {h.state === "Pending"
                ? "Return for correction before acknowledgement."
                : "This copy preserves the original details."}
            </p>
          )}
          {data.items.map(({ sent, current, change }) => (
            <article className="ho-comparison" key={sent.id}>
              <small className="mono">
                {sent.stream_id.slice(0, 8)} /{" "}
                {change || "Matches current alert"}
              </small>
              <div className={change && current ? "rv-pair" : ""}>
                <div>
                  {change && <small>As sent</small>}
                  <Snapshot alert={sent} book={book} />
                </div>
                {change && current && (
                  <div>
                    <small>Now</small>
                    <Snapshot alert={current} book={book} />
                  </div>
                )}
              </div>
              <div className="row wrap">
                <button onClick={() => open(sent.id)}>
                  Inspect r{sent.revision} <ArrowUpRight size={14} />
                </button>
                <button onClick={() => review(sent.stream_id)}>
                  Explore current record
                </button>
              </div>
            </article>
          ))}
          {canEdit && (
            <Respond
              data={data}
              book={book}
              saved={saved}
              correct={compose}
              key={h.id}
            />
          )}
        </div>
      </section>
      <section className="rv-panel panel">
        <header>
          <History size={17} />
          <h2>Version history</h2>
          <small>Latest 30</small>
        </header>
        <div className="rv-block">
          {data.history.map((v) => (
            <button
              key={v.id}
              aria-pressed={v.id === h.id}
              onClick={() => select(v.id)}
            >
              v{v.revision} · {v.state} · {ownerName(v.actor, book)} ·{" "}
              {utc(v.created_at)}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
export default function Handovers({
  initialId,
  book,
  portal,
  canEdit,
  canExport,
  refresh,
  review,
  pick,
}: Props) {
  const [q, search] = useState("");
  const [text, edit] = useState("");
  const [mode, change] = useState<Filter>("all");
  const [id, select] = useState(initialId ?? "");
  const [page, go] = useState(1);
  const [draft, compose] = useState<{ previous?: Detail }>();
  const [source, inspect] = useState<Ref>();
  const [message, announce] = useState("");
  const path =
    "agency/handovers?" +
    new URLSearchParams({ page: String(page), group: mode, q });
  const query = useQuery({
    queryKey: ["handover-list", book.member, book.watermark, path],
    queryFn: () => api<List>(path),
    enabled: !draft,
    refetchInterval: 30000,
  });
  const list = query.data;
  const active = id || list?.items[0]?.id;
  const detail = useQuery({
    queryKey: ["handover-detail", book.member, active, book.watermark],
    queryFn: () => api<Detail>("agency/handovers/" + active),
    enabled: !!active && !draft,
    refetchInterval: 30000,
    placeholderData: (previous, old) =>
      old?.queryKey[1] === book.member && previous?.handover.id === active
        ? previous
        : undefined,
  });
  function saved(next: string) {
    compose(undefined);
    change("all");
    search("");
    edit("");
    go(1);
    select(next);
    announce("Handover saved to the shared workspace.");
    refresh();
  }
  function open(id: string) {
    inspect({ id });
  }
  const data = detail.data;
  return (
    <div className="rv rv-stack ho">
      {draft ? (
        <Compose
          book={book}
          portal={portal}
          previous={draft.previous}
          saved={saved}
          open={open}
          cancel={() => compose(undefined)}
        />
      ) : (
        <>
          <div className="row wrap rv-tabs">
            {(Object.keys(filters) as Filter[]).map((f) => (
              <button
                key={f}
                aria-pressed={f === mode}
                onClick={() => {
                  change(f);
                  select("");
                  go(1);
                  announce("");
                }}
              >
                {filters[f]} · {list?.counts[f] ?? "–"}
              </button>
            ))}
            {canEdit && (
              <button
                className="right agency-primary"
                onClick={() => {
                  compose({});
                  announce("");
                }}
              >
                <Plus size={15} />
                New handover
              </button>
            )}
          </div>
          {message && <p role="status">{message}</p>}
          <div className="ho-main">
            <section className="rv-panel panel">
              <header>
                <Inbox size={17} />
                <h2>Shift handovers</h2>
                <button
                  className="right"
                  aria-label="Refresh handovers"
                  onClick={() => {
                    refresh();
                    void query.refetch();
                    if (active) void detail.refetch();
                  }}
                >
                  <RotateCcw size={14} />
                </button>
              </header>
              <form
                className="rv-find row wrap"
                onSubmit={(e) => {
                  e.preventDefault();
                  search(text.trim());
                  go(1);
                  select("");
                  announce("");
                }}
              >
                <input
                  type="search"
                  placeholder="Brief, note or record title"
                  aria-label="Search handovers"
                  maxLength={100}
                  value={text}
                  onChange={(e) => edit(e.target.value)}
                />
                <button>Find briefs</button>
                {q && (
                  <button
                    type="button"
                    onClick={() => {
                      go(1);
                      select("");
                      search("");
                      edit("");
                    }}
                  >
                    Clear search
                  </button>
                )}
              </form>
              {query.isError ? (
                <p role="alert">Unable to load handovers. Refresh to retry.</p>
              ) : !list ? (
                <p>Loading handovers…</p>
              ) : !list.items.length ? (
                <p>No handovers in this view.</p>
              ) : (
                <div className="rv-block">
                  {list.items.map((h) => (
                    <button
                      key={h.id}
                      className="rv-stack"
                      aria-pressed={active === h.id || data?.head === h.id}
                      onClick={() => {
                        select(h.id);
                        announce("");
                      }}
                    >
                      <span className="mono">
                        {h.state} · v{h.revision} · {h.count}{" "}
                        {h.count === 1 ? "alert" : "alerts"}
                      </span>
                      <b>{h.title}</b>
                      {h.due && (
                        <small
                          className={h.timing === "Overdue" ? "ho-warning" : ""}
                        >
                          {h.timing} · {utc(h.due)}
                        </small>
                      )}
                      <small>
                        {ownerName(h.sender, book)} →{" "}
                        {ownerName(h.recipient, book)}
                      </small>
                      <small>{utc(h.created_at)}</small>
                    </button>
                  ))}
                </div>
              )}
              {list && list.counts[mode] > 10 && (
                <footer>
                  <button
                    aria-label="Previous briefs"
                    disabled={list.page <= 1}
                    onClick={() => {
                      select("");
                      go(list.page - 1);
                    }}
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <small>
                    {list.page} / {Math.ceil(list.counts[mode] / 10)}
                  </small>
                  <button
                    aria-label="Next briefs"
                    disabled={list.page * 10 >= list.counts[mode]}
                    onClick={() => {
                      select("");
                      go(list.page + 1);
                    }}
                  >
                    <ChevronRight size={15} />
                  </button>
                </footer>
              )}
            </section>
            {detail.isError ? (
              <p role="alert">
                Could not load this brief.{" "}
                <button onClick={() => detail.refetch()}>Retry</button>
              </p>
            ) : data ? (
              <Read
                book={book}
                data={data}
                open={open}
                review={review}
                canEdit={canEdit}
                saved={saved}
                select={select}
                compose={() => compose({ previous: data })}
              />
            ) : active ? (
              <p>Checking source revisions…</p>
            ) : (
              <section className="rv-panel panel">
                <header>
                  <ClipboardList size={17} />
                  <h2>Pass work to the next shift</h2>
                </header>
                <div className="rv-block">
                  <p>
                    Bundle up to 12 open alerts with a note for a colleague.
                    Each brief stays visible to this workspace and links to the
                    original records.
                  </p>
                  <p>
                    Changes to the alerts appear alongside the submitted
                    details. The recipient can acknowledge a current brief or
                    return it for corrections.
                  </p>
                </div>
              </section>
            )}
          </div>
        </>
      )}
      {source && (
        <Citation
          key={source.id}
          source={source}
          book={book}
          pick={pick}
          open={inspect}
          review={review}
          canExport={canExport}
          close={() => inspect(undefined)}
        />
      )}
    </div>
  );
}
