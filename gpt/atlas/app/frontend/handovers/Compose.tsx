import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Inbox, Send as SendIcon, ArrowUpRight, X } from "lucide-react";
import { api } from "../api";
import { type AgencyName, type Book } from "../agency";
import { type Alert, type Feed, rules } from "../alerts/model";
import { ownerName, deadline } from "../followUp";
import { combine, reference, type Detail, type Send } from "./model";
import { Pages } from "../insights/shared";

const titles = {
  Police: "Incident desk",
  CID: "Custody desk",
  Defence: "Service workshop",
};

export function Snapshot({ alert, book }: { alert: Alert; book: Book }) {
  return (
    <div className="ho-source">
      <strong>{alert.title}</strong>
      <small>
        r{alert.revision} · {alert.detail} · {alert.state}
        {alert.owner && " · " + ownerName(alert.owner, book)}
      </small>
      <span className="row wrap al-tags">
        {alert.rules.map((r) => (
          <span data-rule={r} key={r}>
            {rules[r]}
          </span>
        ))}
      </span>
      {alert.due && (
        <small>
          {alert.task} · {deadline(alert.due)}
        </small>
      )}
      {alert.escalation && (
        <p className="ho-warning">Escalated · {alert.escalation}</p>
      )}
      {alert.note && alert.note !== alert.escalation && <p>{alert.note}</p>}
    </div>
  );
}
export default function Compose({
  book,
  portal,
  previous,
  open,
  cancel,
  saved,
}: {
  book: Book;
  portal: AgencyName;
  previous?: Detail;
  open: Send;
  cancel: () => void;
  saved: Send;
}) {
  const [page, go] = useState(1);
  const [input, edit] = useState("");
  const [q, find] = useState("");
  const [title, name] = useState(
    previous?.handover.title ?? titles[portal] + " · Shift handover",
  );
  const [recipient, assign] = useState(previous?.handover.recipient ?? "");
  const [hours, setHours] = useState(previous?.handover.hours ?? 0);
  const [note, write] = useState(previous?.note ?? "");
  const [items, set] = useState<Alert[]>(
    () =>
      previous?.items.flatMap((p) =>
        p.current && p.current.state !== "Reviewed" ? [p.current] : [],
      ) ?? [],
  );
  const [approved, approve] = useState<number>();
  const [key, renew] = useState(() => crypto.randomUUID());
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const path =
    "agency/alerts?" +
    new URLSearchParams({ group: "open", q, page: String(page) });
  const feed = useQuery({
    queryKey: ["handover-picks", book.member, book.watermark, path],
    queryFn: () => api<Feed>(path),
    refetchInterval: 30000,
  });
  // A returned brief or the alert feed can arrive before the register's
  // next poll. Bind both confirmation and submission to the same version.
  const version = Math.max(
    book.watermark,
    previous?.watermark ?? 0,
    feed.data?.watermark ?? 0,
  );
  const targets = book.owners.filter((m) => m.id !== book.member);
  function change() {
    approve(undefined);
    renew(crypto.randomUUID());
    fail("");
  }
  function select(rows: Alert[]) {
    set(rows);
    change();
  }
  const eligible =
    !busy &&
    approved === version &&
    !!title.trim() &&
    !!note.trim() &&
    !!items.length &&
    targets.some((m) => m.id === recipient);
  async function submit() {
    if (!eligible) return;
    wait(true);
    try {
      const result = await api<{ id: string }>(
        "agency/handovers",
        {
          title,
          hours,
          recipient,
          note,
          items: items.map(reference),
          previous_id: previous?.handover.id,
          reviewed: true,
        },
        version,
        "POST",
        key,
      );
      saved(result.id);
    } catch (e) {
      fail((e as Error).message);
      approve(undefined);
      wait(false);
      void feed.refetch();
    }
  }
  const data = feed.data;
  return (
    <div className="ho-main">
      <section className="rv-panel panel">
        <header>
          <Inbox size={17} />
          <h2>Open alerts</h2>
          <small>{data?.counts.open} matching</small>
        </header>
        <form
          className="row wrap rv-find"
          onSubmit={(e) => {
            e.preventDefault();
            find(input.trim());
            go(1);
          }}
        >
          <input
            type="search"
            maxLength={100}
            placeholder="Find a record title"
            aria-label="Find handover alerts"
            value={input}
            onChange={(e) => edit(e.target.value)}
          />
          <button>Search alerts</button>
        </form>
        {feed.isError ? (
          <p role="alert">
            Could not load alerts.{" "}
            <button onClick={() => feed.refetch()}>Retry</button>
          </p>
        ) : !data ? (
          <p>Checking alerts…</p>
        ) : (
          <div className="rv-block">
            <div className="row wrap">
              <button
                disabled={busy || !data.items.length}
                onClick={() => select(combine(items, data.items))}
              >
                Add page
              </button>
              <small>Up to 12 alerts per handover</small>
            </div>
            {!data.items.length && <p>No open alerts match this view.</p>}
            {data.items.map((a) => {
              const chosen = items.find((s) => s.stream_id === a.stream_id);
              const changed =
                chosen &&
                JSON.stringify(reference(chosen)) !==
                  JSON.stringify(reference(a));
              return (
                <div key={a.id} className="ho-row">
                  <button
                    disabled={busy || (!chosen && items.length >= 12)}
                    aria-pressed={!!chosen}
                    onClick={() =>
                      select(
                        chosen && !changed
                          ? items.filter((s) => s !== chosen)
                          : combine(items, [a]),
                      )
                    }
                  >
                    <span className="mono">
                      {changed
                        ? "Update selection"
                        : chosen
                          ? "Selected"
                          : "Add"}{" "}
                      · r{a.revision}
                    </span>
                    <strong>{a.title}</strong>
                    <small>
                      {a.escalation && "Escalated · "}
                      {a.rules.map((r) => rules[r]).join(" / ")}
                    </small>
                  </button>
                  <button
                    aria-label={"Inspect " + a.title}
                    onClick={() => open(a.id)}
                  >
                    <ArrowUpRight size={16} />
                  </button>
                </div>
              );
            })}
            <Pages
              count={data.counts.open}
              offset={(data.page - 1) * 12}
              set={(n) => go(n / 12 + 1)}
            />
          </div>
        )}
      </section>
      <section className="rv-panel panel">
        <header>
          <SendIcon size={17} />
          <h2>{previous ? "Correct handover" : "Prepare handover"}</h2>
          <small className="right">{items.length} / 12 selected</small>
        </header>
        <div className="rv-block ho-form">
          {previous && (
            <p className="ho-warning">
              Returned · {previous.response}. Check the new selection. It
              includes only alerts that are still open.
            </p>
          )}
          <label>
            Brief title
            <input
              disabled={busy}
              value={title}
              maxLength={100}
              onChange={(e) => {
                name(e.target.value);
                change();
              }}
            />
          </label>
          <label>
            Receiving colleague
            <select
              disabled={busy}
              value={recipient}
              onChange={(e) => {
                assign(e.target.value);
                change();
              }}
            >
              <option value="">Choose a recipient</option>
              {targets.map((m) => (
                <option value={m.id} key={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          {!targets.length && (
            <p role="alert">Another active analyst or publisher is required.</p>
          )}
          <label>
            Acknowledgement window
            <select
              disabled={busy}
              value={hours}
              onChange={(e) => {
                setHours(Number(e.target.value));
                change();
              }}
            >
              <option value={0}>No deadline</option>
              {[1, 4, 8, 24].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "hour" : "hours"} from submission
                </option>
              ))}
            </select>
          </label>
          <label>
            Shift notes
            <textarea
              disabled={busy}
              maxLength={1200}
              value={note}
              placeholder="What needs attention on the next shift?"
              onChange={(e) => {
                write(e.target.value);
                change();
              }}
            />
          </label>
          <div className="row wrap">
            <b>Included alerts</b>
            {!!items.length && (
              <button
                className="right"
                disabled={busy}
                onClick={() => select([])}
              >
                Clear selection
              </button>
            )}
          </div>
          {!items.length && (
            <p>
              Select at least one open alert. The brief will include the listed
              details and exact source references.
            </p>
          )}
          {items.map((a) => (
            <div className="ho-row" key={a.id}>
              <Snapshot alert={a} book={book} />
              <button
                disabled={busy}
                aria-label={"Remove " + a.title}
                onClick={() => select(items.filter((s) => s !== a))}
              >
                <X size={16} />
              </button>
            </div>
          ))}
          <small>
            Visible to this training workspace. Only the receiving colleague can
            acknowledge or return it. Alert ownership stays unchanged.
          </small>
          <label className="row">
            <input
              type="checkbox"
              disabled={busy}
              checked={approved === version}
              onChange={(e) => approve(e.target.checked ? version : undefined)}
            />
            I checked the notes, recipient and selected alerts.
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="row wrap">
            <button
              className="agency-primary"
              disabled={!eligible}
              onClick={submit}
            >
              <SendIcon size={15} />
              {busy ? "Sending…" : "Send handover"}
            </button>
            <button disabled={busy} onClick={cancel}>
              Cancel
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
