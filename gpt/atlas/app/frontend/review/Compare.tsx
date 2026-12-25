import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, GitCompareArrows } from "lucide-react";
import type { Book } from "../agency";
import { api } from "../api";
import { utc } from "../insights/shared";
import { reviewPath, type ReviewData, type Summary, type Open } from "./model";

type Difference = {
  earlier: Summary;
  later: Summary;
  changes: { label: string; before: string | null; after: string | null }[];
};
export default function Compare({
  data,
  book,
  open,
}: {
  data: ReviewData;
  book: Book;
  open: Open;
}) {
  const { record, reported_revision: base } = data;
  function display(label: string, value: string | null) {
    if (!value) return "—";
    if (
      label === "Owner" ||
      label.endsWith(" · Holder") ||
      label.endsWith(" · Offered to")
    ) {
      const name = book.owners.find((m) => m.id === value)?.label;
      return name ? (
        <span title={value}>
          {name}
          {value === book.member ? " (you)" : ""}
        </span>
      ) : (
        value
      );
    }
    return value;
  }
  const last = record.revision;
  const [from, start] = useState(String(Math.max(1, last - 1)));
  const [to, end] = useState(String(last));
  const valid =
    Number.isInteger(+from) &&
    Number.isInteger(+to) &&
    +from >= 1 &&
    +from < +to &&
    +to <= last;
  const path =
    reviewPath(record.stream_id) +
    "/compare?" +
    new URLSearchParams({ from: String(+from), to: String(+to) });
  const query = useQuery({
    queryKey: ["agency-compare", book.member, path],
    queryFn: () => api<Difference>(path),
    enabled: valid,
    retry: false,
  });
  const result = query.data;
  return (
    <section className="panel rv-panel">
      <header>
        <GitCompareArrows size={18} />
        <h2>Revision comparison</h2>
        <small>{last} revisions</small>
      </header>
      {last < 2 ? (
        <p>
          Only the original entry exists. Changes will appear after the next
          revision.
        </p>
      ) : (
        <div className="rv-block">
          <div className="row wrap rv-picker">
            <label>
              Earlier revision
              <input
                min={1}
                max={last - 1}
                type="number"
                value={from}
                onChange={(e) => start(e.target.value)}
              />
            </label>
            <label>
              Later revision
              <input
                min={2}
                max={last}
                type="number"
                value={to}
                onChange={(e) => end(e.target.value)}
              />
            </label>
            <button
              onClick={() => {
                start(String(last - 1));
                end(String(last));
              }}
            >
              Latest change
            </button>
            <button
              onClick={() => {
                start("1");
                end(String(last));
              }}
            >
              Since registration
            </button>
            {base && base < last && (
              <button
                onClick={() => {
                  start(String(base));
                  end(String(last));
                }}
              >
                Since last report · r{base}
              </button>
            )}
          </div>
          <small>
            Only differences between the two snapshots are shown. Use Timeline
            for intervening events.
          </small>
          {!valid ? (
            <p role="alert">
              Choose two revisions from 1 to {last} in chronological order.
            </p>
          ) : query.isError ? (
            <button onClick={() => query.refetch()}>Retry comparison</button>
          ) : !result ? (
            <p role="status">Checking revisions…</p>
          ) : (
            <>
              <div className="rv-pair">
                {[result.earlier, result.later].map((r) => (
                  <button key={r.id} onClick={() => open(r.id)}>
                    <b>r{r.revision}</b> <small>{utc(r.created_at)}</small>
                    <ArrowUpRight size={14} />
                  </button>
                ))}
              </div>
              <small role="status">
                {result.changes.length} changed fields
              </small>
              {result.changes.map((change) => (
                <div className="rv-change" key={change.label}>
                  <b>{change.label}</b>
                  <div className="rv-pair">
                    <div>
                      <small>r{result.earlier.revision}</small>
                      {display(change.label, change.before)}
                    </div>
                    <div>
                      <small>r{result.later.revision}</small>
                      {display(change.label, change.after)}
                    </div>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </section>
  );
}
