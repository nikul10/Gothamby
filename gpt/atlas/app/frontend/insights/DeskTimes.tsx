import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clock3, ArrowUpRight, Layers3, Search } from "lucide-react";
import { api } from "../api";
import { deskStats, duration, type DeskReport } from "./metrics";
import {
  Facts,
  Pages,
  short,
  utc,
  pageSize,
  clampPage,
  type Props,
} from "./shared";

export default function DeskTimes({ book, pick }: Props) {
  const [term, search] = useState("");
  const [limit, setLimit] = useState(30);
  const [desk, setDesk] = useState("");
  const [filter, select] = useState("All reports");
  const [urgent, restrict] = useState(false);
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: ["desk-times", book.member, book.watermark],
    queryFn: () => api<DeskReport>("agency/desk-times"),
    refetchInterval: 30000,
    retry: false,
  });
  if (query.isPending) return <p>Reading first assignment times…</p>;
  if (query.isError)
    return (
      <p role="alert">
        Desk timing unavailable.{" "}
        <button onClick={() => query.refetch()}>Retry</button>
      </p>
    );
  const rows = book.items.filter(
    (r) => !urgent || r.body.priority === "Urgent",
  );
  const stats = deskStats(rows, query.data, limit);
  if (!stats)
    return (
      <p role="status">
        Records changed. Refresh records to compare matching revisions.
      </p>
    );
  const { sorted, assigned, overdue, met } = stats;
  const groups = book.desks.map((name) => {
    const members = sorted.filter(
      (x) => x.row.body.desk === name && x.row.body.state !== "Resolved",
    );
    return {
      name,
      total: members.length,
      hot: members.filter((x) => x.row.body.priority === "Urgent").length,
      moves: members.reduce((s, x) => s + x.moves, 0),
    };
  });
  const peak = Math.max(1, ...groups.map((g) => g.total));
  const needle = term.trim().toLowerCase();
  const records = sorted.filter(
    (x) =>
      [x.row.title, x.row.stream_id, x.row.body.desk, x.row.body.category]
        .join(" ")
        .toLowerCase()
        .includes(needle) &&
      (!desk ||
        (x.row.body.desk === desk && x.row.body.state !== "Resolved")) &&
      (filter === "All reports" ||
        (filter === "Waiting" && x.waiting) ||
        (filter === "Over target" && x.late) ||
        (filter === "Reassigned" && x.moves > 0)),
  );
  const offset = clampPage(records.length, page);
  return (
    <div className="ins ins-desk">
      <div className="ins-controls row wrap">
        <Clock3 size={19} />
        <b>First assignment</b>
        <label>
          Practice target
          <select
            value={limit}
            onChange={(e) => {
              setLimit(+e.target.value);
              setPage(0);
            }}
          >
            {[5, 15, 30, 60, 120, 240, 480].map((n) => (
              <option key={n} value={n}>
                {n} min
              </option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={urgent}
            onChange={(e) => {
              restrict(e.target.checked);
              setPage(0);
            }}
          />
          Urgent only
        </label>
        <small className="right">Measured at {utc(query.data.now)}</small>
      </div>
      <Facts
        items={[
          [
            "Waiting for a desk",
            sorted.length - assigned,
            overdue + " over target",
          ],
          [
            "Median wait",
            duration(stats.median),
            assigned + " assigned reports",
          ],
          ["90th percentile", duration(stats.p90), "First assignments"],
          [
            "Within target",
            assigned ? Math.round((met / assigned) * 100) + "%" : "—",
            met + " of " + assigned + " assigned",
          ],
        ]}
      />
      <div className="ins-split">
        <section className="panel ins-pane">
          <header>
            <Layers3 size={18} />
            <h2>Open by desk</h2>
            <small className="right">
              {groups.reduce((s, g) => s + g.total, 0)} open
            </small>
          </header>
          <p>Select a desk to inspect its open reports.</p>
          <div className="ins-legend">
            <span>Urgent</span>
            <span>Routine</span>
          </div>
          {groups.map((g) => (
            <button
              key={g.name}
              aria-pressed={desk === g.name}
              className="ins-bar"
              onClick={() => {
                setDesk(desk === g.name ? "" : g.name);
                select("All reports");
                setPage(0);
              }}
            >
              <span className="row">
                {g.name}
                <b className="right">{g.total}</b>
              </span>
              <span className="ins-track">
                <i style={{ width: (100 * g.hot) / peak + "%" }} />
                <i style={{ width: (100 * (g.total - g.hot)) / peak + "%" }} />
              </span>
              <small>
                {g.hot} urgent · {g.moves} total handovers
              </small>
            </button>
          ))}
          <details>
            <summary>How times are calculated</summary>
            <p>
              From registration to first desk assignment, including closed
              reports. Handovers never restart the clock. Pending waits run
              until the measurement time and stay out of the median,
              nearest-rank percentile and success rate. The practice target is
              local to this view.
            </p>
          </details>
        </section>
        <section className="panel ins-pane">
          <header>
            <h2>Wait review</h2>
            <small>{records.length} reports</small>
            <select
              className="right"
              aria-label="Report status"
              value={filter}
              onChange={(e) => {
                select(e.target.value);
                setPage(0);
              }}
            >
              {["All reports", "Waiting", "Over target", "Reassigned"].map(
                (v) => (
                  <option key={v}>{v}</option>
                ),
              )}
            </select>
          </header>
          <div className="ins-search row">
            <label className="row">
              <Search size={16} />
              <input
                type="search"
                aria-label="Find report waits"
                placeholder="Report, ID, desk or category"
                value={term}
                onChange={(e) => {
                  search(e.target.value);
                  setPage(0);
                }}
              />
            </label>
          </div>
          {desk && (
            <button
              className="ins-clear"
              onClick={() => {
                setDesk("");
                setPage(0);
              }}
            >
              Clear open desk filter · {desk} ×
            </button>
          )}
          <p>
            Waiting first, then longest time to assignment. Filters here affect
            the list only.
          </p>
          {records
            .slice(offset, offset + pageSize)
            .map(({ row, wait, late, waiting, moves, opened }) => (
              <button
                className="ins-item"
                key={row.id}
                onClick={() => pick(row)}
              >
                <span className="ins-text">
                  <small>
                    {short(row)} · {row.body.priority} · {row.body.state}
                  </small>
                  <b>{row.title}</b>
                  <small>
                    {row.body.desk} · {moves} handovers · Opened {utc(opened)}
                  </small>
                </span>
                <span className="ins-value">
                  <b>{duration(wait)}</b>
                  <small className={late ? "ins-warning" : ""}>
                    {late
                      ? "Over target"
                      : waiting
                        ? "Waiting"
                        : "Within target"}
                  </small>
                </span>
                <ArrowUpRight size={16} />
              </button>
            ))}
          {!records.length && (
            <p role="status">No reports match these filters.</p>
          )}
          <Pages count={records.length} offset={offset} set={setPage} />
        </section>
      </div>
    </div>
  );
}
