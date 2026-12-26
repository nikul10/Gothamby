import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { History, RotateCcw, Bookmark } from "lucide-react";
import { api } from "../api";
import type { Book } from "../agency";
import { utc } from "../insights/shared";
import { ownerName } from "../followUp";
import { orders, type Saved, type Result } from "./model";

const path = "agency/readiness/plans";
export default function Decisions({
  book,
  data,
  canEdit,
  refresh,
  createBriefing,
  replay,
}: {
  book: Book;
  data?: Result;
  canEdit: boolean;
  refresh: () => void;
  createBriefing: (entry: Saved) => void;
  replay: (entry: Saved) => void;
}) {
  const [note, write] = useState("");
  const [choice, choose] = useState("A");
  const [approved, approve] = useState("");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [message, announce] = useState("");
  const [key, renew] = useState(() => crypto.randomUUID());
  const history = useQuery({
    queryKey: ["agency-plans", book.member, book.watermark],
    queryFn: () => api<Saved[]>(path),
  });
  const confirmed = !!data && approved === data.token;
  function edit() {
    approve("");
    announce("");
    fail("");
    renew(crypto.randomUUID());
  }
  async function save() {
    if (!data || !confirmed || busy) return;
    wait(true);
    fail("");
    try {
      await api<{ id: string }>(
        path,
        { token: data.token, note, choice, reviewed: true },
        data.snapshot.watermark,
        "POST",
        key,
      );
      edit();
      write("");
      announce("Plan " + choice + " saved to workspace history.");
      refresh();
      void history.refetch();
    } catch (e) {
      fail((e as Error).message);
      approve("");
    } finally {
      wait(false);
    }
  }
  return (
    <div className={canEdit ? "rp-pair" : ""}>
      {canEdit && (
        <section className="rv-panel panel">
          <header>
            <Bookmark size={17} />
            <h2>Record a decision</h2>
          </header>
          <div className="rv-block">
            <label className="rp-order">
              Preferred plan
              <select
                disabled={busy}
                value={choice}
                onChange={(e) => {
                  edit();
                  choose(e.target.value);
                }}
              >
                <option value="A">Plan A</option>
                <option value="B">Plan B</option>
              </select>
            </label>
            <label>
              Decision note
              <textarea
                maxLength={800}
                disabled={busy}
                value={note}
                placeholder="Why does this plan fit the shift?"
                onChange={(e) => {
                  edit();
                  write(e.target.value);
                }}
              />
            </label>
            <label className="row">
              <input
                type="checkbox"
                disabled={!data || busy}
                checked={confirmed}
                onChange={(e) => approve(e.target.checked ? data!.token : "")}
              />
              I reviewed both projections and the staffing assumptions.
            </label>
            <small>
              Shares the note and projected totals with this workspace. No
              assignments change.
            </small>
            <button
              disabled={busy || !confirmed || !note.trim()}
              className="agency-primary"
              onClick={save}
            >
              Save decision
            </button>
            {error && <p role="alert">{error}</p>}
            {message && <p role="status">{message}</p>}
          </div>
        </section>
      )}
      <section className="rv-panel panel">
        <header>
          <History size={17} />
          <h2>Decision history</h2>
          <small className="right">Latest 20</small>
        </header>
        <div className="rv-block rp-history">
          {history.isPending ? (
            <p>Loading decisions…</p>
          ) : history.isError ? (
            <p role="alert">{history.error.message}</p>
          ) : history.data.length ? (
            history.data.map((entry) => (
              <article key={entry.id}>
                <strong>
                  Plan {entry.choice} · {ownerName(entry.actor, book)}
                </strong>
                <small>
                  {utc(entry.created_at)} · {entry.snapshot.counts.total} items
                  ·{" "}
                  {entry.snapshot.roster == null
                    ? "Local only"
                    : "Simulated roster " + entry.snapshot.roster}
                </small>
                <p>{entry.note}</p>
                {entry.snapshot.plans.map((p, i) => (
                  <small key={i}>
                    {i ? "B" : "A"} · {p.staff} × {p.hours}h · {orders[p.order]}{" "}
                    · {p.review}/{p.handover} min · {p.completed} in shift ·{" "}
                    {p.missed} at risk
                  </small>
                ))}
                <button
                  disabled={busy}
                  onClick={() => {
                    edit();
                    replay(entry);
                  }}
                >
                  <RotateCcw size={14} />
                  Recalculate with current queue
                </button>
                {canEdit && (
                  <button disabled={busy} onClick={() => createBriefing(entry)}>
                    Create briefing
                  </button>
                )}
              </article>
            ))
          ) : (
            <p>
              Saved comparisons and their original rationale will appear here.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
