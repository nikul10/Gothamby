import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  CheckCheck,
  Inbox as Tray,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Network,
  UserRound,
  ArrowUpRight,
} from "lucide-react";
import type { Book, Entry, AgencyName } from "../agency";
import { api } from "../api";
import { utc } from "../insights/shared";
import { ownerName } from "../followUp";
import Citation, { type Ref } from "../copilot/Source";
import AlertLog from "./AlertLog";
import {
  type Group,
  type Alert,
  type Feed,
  type Rule,
  type Operation,
  groups,
  rules,
  actions,
  ruleSet,
} from "./model";
import "../copilot/copilot.css";
import "../review/review.css";
import "./alerts.css";
type Props = {
  book: Book;
  role: string;
  portal: AgencyName;
  canExport: boolean;
  pick: (entry: Entry) => void;
  review: (stream: string) => void;
  refresh: () => void;
};
function Tags({ item }: { item: Alert }) {
  return (
    <span className="row wrap al-tags">
      {item.escalation && <span data-rule="overdue">Escalated</span>}
      {item.rules.map((r) => (
        <span key={r} data-rule={r}>
          {rules[r]}
        </span>
      ))}
    </span>
  );
}
const names = {
  Claim: "Claim alert",
  Escalate: "Escalate",
  Clear: "Clear escalation",
  Assign: "Assign review",
  Review: "Mark reviewed",
  Release: "Release claim",
  Reopen: "Reopen alert",
};
function DecisionPanel({
  item,
  book,
  role,
  watermark,
  done,
  open,
  review,
}: {
  item: Alert;
  book: Book;
  role: string;
  watermark: number;
  done: (message: string) => void;
  open: (id: string) => void;
  review: Props["review"];
}) {
  const [recipient, choose] = useState("");
  const targets = book.owners.filter(
    (m) => m.id !== book.member && m.id !== item.owner,
  );
  const [note, edit] = useState("");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [key, renew] = useState(() => crypto.randomUUID());
  const allowed = actions(item, book.member, role);
  async function apply(operation: Operation) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      await api(
        "agency/alerts/" + encodeURIComponent(item.id),
        {
          operation,
          note,
          rules: item.rules,
          recipient: operation === "Assign" ? recipient : undefined,
        },
        watermark,
        "POST",
        key,
      );
      done(
        {
          Claim: "Claimed",
          Escalate: "Escalated",
          Clear: "Escalation cleared",
          Assign: "Assigned",
          Review: "Reviewed",
          Release: "Released",
          Reopen: "Reopened",
        }[operation] +
          " · " +
          item.title,
      );
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  return (
    <section className="panel rv-panel">
      <header>
        <UserRound size={17} />
        <h2>Review details</h2>
        <small className="right">{item.state}</small>
      </header>
      <div className="rv-block">
        <small className="mono">
          {item.stream_id.slice(0, 8)} / Revision {item.revision}
        </small>
        <h3>{item.title}</h3>
        <Tags item={item} />
        <p>{item.detail}</p>
        {item.due && (
          <p>
            {item.task} · {utc(item.due)}
          </p>
        )}
        <small>Source saved {utc(item.created_at)}</small>
        <div className="row wrap">
          <button onClick={() => open(item.id)}>
            Inspect source <ArrowUpRight size={14} />
          </button>
          <button onClick={() => review(item.stream_id)}>
            <Network size={14} />
            Explore record
          </button>
        </div>
        {item.owner && (
          <p>
            {item.state === "Reviewed" ? "Reviewed by" : "Claimed by"} ·{" "}
            {ownerName(item.owner, book)}
          </p>
        )}
        {item.escalation && (
          <div className="al-flag">
            <b>Publisher review required</b>
            <p>{item.escalation}</p>
          </div>
        )}
        {item.note && item.note !== item.escalation && (
          <p className="al-note">{item.note}</p>
        )}
        {!!allowed.length && (
          <>
            <label>
              Review note
              <textarea
                placeholder="Record a decision or handover"
                maxLength={500}
                disabled={busy}
                value={note}
                onChange={(e) => {
                  edit(e.target.value);
                  renew(crypto.randomUUID());
                }}
              />
            </label>
            <small>
              Shared with this workspace. Add a reason for decisions other than
              claiming or releasing. These actions leave the source record
              unchanged.
            </small>
            <div className="row wrap">
              {allowed
                .filter((op) => op !== "Assign")
                .map((op, i) => (
                  <button
                    className={i === 0 ? "agency-primary" : ""}
                    key={op}
                    disabled={
                      busy ||
                      (op !== "Claim" && op !== "Release" && !note.trim())
                    }
                    onClick={() => apply(op)}
                  >
                    {op === "Review" && <CheckCheck size={15} />}
                    {names[op]}
                  </button>
                ))}
            </div>
            {allowed.includes("Assign") && targets.length > 0 && (
              <div className="row wrap al-assign">
                <select
                  aria-label="Assign reviewer"
                  value={recipient}
                  disabled={busy}
                  onChange={(e) => {
                    choose(e.target.value);
                    renew(crypto.randomUUID());
                  }}
                >
                  <option value="">Choose reviewer</option>
                  {targets.map((m) => (
                    <option value={m.id} key={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <button
                  disabled={
                    busy ||
                    !note.trim() ||
                    !targets.some((t) => t.id === recipient)
                  }
                  onClick={() => apply("Assign")}
                >
                  {names.Assign}
                </button>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
          </>
        )}
      </div>
    </section>
  );
}
export default function Inbox({
  book,
  role,
  portal,
  canExport,
  pick,
  review,
  refresh,
}: Props) {
  const [group, filter] = useState<Group>("open");
  const [page, go] = useState(1);
  const [rule, setRule] = useState("all");
  const [text, edit] = useState("");
  const [q, search] = useState("");
  const [id, select] = useState("");
  const [source, inspect] = useState<Ref>();
  const [message, announce] = useState("");
  const path =
    "agency/alerts?" +
    new URLSearchParams({ group, page: String(page), rule, q });
  const query = useQuery({
    queryKey: ["agency-alerts", book.member, path, book.watermark],
    queryFn: () => api<Feed>(path),
    placeholderData: (data, previous) =>
      previous?.queryKey[1] === book.member && previous.queryKey[2] === path
        ? data
        : undefined,
    refetchInterval: 30000,
    retry: false,
  });
  const feed = query.data;
  const current = feed?.items.find((r) => r.id === id) ?? feed?.items[0];
  const options: Rule[] = [...ruleSet[portal], "overdue", "soon"];
  const total = feed?.counts[group] ?? 0;
  function reset() {
    select("");
    go(1);
    announce("");
  }
  function done(msg: string) {
    announce(msg);
    refresh();
    void query.refetch();
  }
  function open(id: string) {
    inspect({ id });
  }
  return (
    <div className="rv rv-stack al">
      <div className="al-counts">
        {(Object.keys(groups) as Group[]).map((key) => (
          <button
            key={key}
            aria-pressed={key === group}
            onClick={() => {
              reset();
              filter(key);
            }}
          >
            <span>{groups[key]}</span>
            <strong>{feed?.counts[key] ?? "–"}</strong>
          </button>
        ))}
      </div>
      <div className="al-main">
        <section className="panel rv-panel">
          <header>
            <Tray size={18} />
            <h2>Alert inbox</h2>
            <small>{feed && "Checked " + utc(feed.now)}</small>
            <button
              className="right"
              aria-label="Refresh alerts"
              disabled={query.isFetching}
              onClick={() => query.refetch()}
            >
              <RefreshCw size={15} />
            </button>
          </header>
          <form
            className="rv-find row wrap"
            onSubmit={(e) => {
              e.preventDefault();
              reset();
              search(text.trim());
            }}
          >
            <select
              aria-label="Alert rule"
              value={rule}
              onChange={(e) => {
                reset();
                setRule(e.target.value);
              }}
            >
              <option value="all">All rules</option>
              {options.map((r) => (
                <option value={r} key={r}>
                  {rules[r]}
                </option>
              ))}
            </select>
            <input
              placeholder="Find record title"
              type="search"
              aria-label="Find alert title"
              value={text}
              onChange={(e) => edit(e.target.value)}
              maxLength={100}
            />
            <button>Find alerts</button>
            {(q || rule !== "all") && (
              <button
                type="button"
                onClick={() => {
                  edit("");
                  search("");
                  setRule("all");
                  reset();
                }}
              >
                Reset filters
              </button>
            )}
          </form>
          {message && <p role="status">{message}</p>}
          {query.isError ? (
            <p role="alert">
              Could not load alerts.{" "}
              <button onClick={() => query.refetch()}>Retry</button>
            </p>
          ) : !feed ? (
            <p role="status">Checking current records…</p>
          ) : !current ? (
            <p>No current alerts match this view. Try another group or rule.</p>
          ) : (
            <>
              <label className="al-compact">
                Select alert
                <select
                  value={current.id}
                  onChange={(e) => {
                    select(e.target.value);
                    announce("");
                  }}
                >
                  {feed.items.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.escalation ? "Escalated · " : ""}
                      {item.title} · {item.state} · {item.stream_id.slice(0, 8)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="al-list">
                {feed.items.map((item) => (
                  <button
                    className="al-item"
                    key={item.id}
                    aria-pressed={item === current}
                    onClick={() => {
                      select(item.id);
                      announce("");
                    }}
                  >
                    <Tags item={item} />
                    <b>{item.title}</b>
                    <small>
                      {item.detail}
                      {item.due && " · " + utc(item.due)}
                    </small>
                    <small>
                      {item.state}
                      {item.owner && " · " + ownerName(item.owner, book)} · r
                      {item.revision}
                    </small>
                  </button>
                ))}
              </div>
            </>
          )}
          {feed && total > 12 && (
            <footer className="row">
              <button
                aria-label="Previous alerts"
                disabled={feed.page === 1}
                onClick={() => {
                  select("");
                  go(feed.page - 1);
                }}
              >
                <ChevronLeft size={15} />
              </button>
              <small>
                Page {feed.page} of {Math.ceil(total / 12)}
              </small>
              <button
                aria-label="Next alerts"
                disabled={feed.page * 12 >= total}
                onClick={() => {
                  select("");
                  go(feed.page + 1);
                }}
              >
                <ChevronRight size={15} />
              </button>
            </footer>
          )}
          <details>
            <summary>How alerts work</summary>
            <p>
              One entry per matching record. Escalations appear first, then
              overdue follow-ups, followed by urgent incidents, pending
              receipts, upcoming deadlines, unassigned incidents and workshop
              service. Counts include the active filters.
            </p>
            <p>
              Checks run every 30 seconds while this inbox is visible. A new
              revision or change in rules needs a fresh review. Once the
              conditions clear, past decisions stay in Record review under Alert
              history.
            </p>
          </details>
        </section>
        {current && feed && !query.isError ? (
          <div className="rv-stack">
            <DecisionPanel
              key={[
                current.id,
                current.decision_id,
                current.state,
                current.owner,
                current.rules,
              ].join(":")}
              item={current}
              book={book}
              role={role}
              watermark={feed.watermark}
              done={done}
              open={open}
              review={review}
            />
            <AlertLog
              book={book}
              stream={current.stream_id}
              open={open}
              watermark={feed.watermark}
            />
          </div>
        ) : (
          <section className="panel rv-panel">
            <header>
              <Bell size={17} />
              <h2>Review details</h2>
            </header>
            <p>Select a current alert to inspect its source.</p>
          </section>
        )}
      </div>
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
