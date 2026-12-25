import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowUpRight,
  ChevronRight,
  Clock3,
  ClipboardList,
  Inbox,
  Search,
  Timer,
  UserRound,
  CheckCheck,
  ListFilter,
  RefreshCw,
} from "lucide-react";
import type { AgencyName, Book, Entry, Launch } from "./agency";
import { api } from "./api";
import { deadline, ownerName, priorities } from "./followUp";

type Stats = { at: string; opened: number; revised: number };
type Update = {
  id: string;
  stream_id: string;
  revision: number;
  created_at: string;
  title: string;
  action: string;
  note: string;
  state: string;
  by: string;
  task: string | null;
};
type Brief = {
  now: string;
  partial: boolean;
  buckets: Stats[];
  activity: Update[];
};
const labelTime = (iso: string, day: boolean) =>
  day ? iso.slice(5, 10) : iso.slice(11, 13) + ":00";
const fullTime = (iso: string) => iso.slice(5, 16).replace("T", " ") + " UTC";
const desk = {
  Police: {
    title: "Incident handover",
    cue: "Urgent incidents and unassigned reports",
    hint: "Check intake first, then confirm progress with the receiving desks.",
  },
  CID: {
    title: "Custody handover",
    cue: "Pending transfers and files with no exhibits",
    hint: "Verify the seal before accepting a transfer. Only the named recipient can confirm receipt.",
  },
  Defence: {
    title: "Workshop handover",
    cue: "Units in service, shortest repairs first",
    hint: "Review the estimated hours, then compare repair priorities in the workshop simulator.",
  },
};

export default function ShiftBrief({
  portal,
  book,
  pick,
  launch,
  canEdit,
}: {
  portal: AgencyName;
  book: Book;
  pick: (row: Entry) => void;
  launch: Launch;
  canEdit: boolean;
}) {
  const [period, changePeriod] = useState(24);
  const [bucket, zoom] = useState("");
  const [focus, select] = useState("Priorities");
  const [term, search] = useState("");
  const [stream, filter] = useState("All activity");
  const data = useQuery({
    queryKey: ["shift", book.member, book.watermark, period],
    queryFn: () => api<Brief>("agency/briefing?hours=" + period),
    refetchInterval: 60000,
    retry: false,
  });
  const report = data.isError ? undefined : data.data;
  const now = report ? Date.parse(report.now) : Date.now();
  const queue = priorities(portal, book, now);
  const mine = queue.filter((x) => x.task?.owner === book.member);
  const due = queue.filter((x) => x.delta < 0);
  const assigned = queue.filter((x) => x.task);
  const unclaimed = queue.filter((x) => !x.task);
  const cards = [
    {
      title: "Priorities",
      icon: ListFilter,
      items: queue,
      subtitle: unclaimed.length + " without a follow-up",
    },
    {
      title: "My work",
      icon: UserRound,
      items: mine,
      subtitle:
        mine.filter((q) => q.task?.state === "Assigned").length +
        " awaiting acceptance",
    },
    {
      title: "All follow-ups",
      icon: ClipboardList,
      items: assigned,
      subtitle:
        assigned.filter((q) => q.delta >= 0 && q.delta <= 3600000).length +
        " due within 1 h",
    },
    {
      title: "Overdue",
      icon: Timer,
      items: due,
      subtitle: due.length ? "Review deadlines" : "No missed deadlines",
    },
  ];
  const q = term.trim().toLowerCase();
  const items = cards
    .find((c) => c.title === focus)!
    .items.filter((x) =>
      [
        x.row.title,
        x.row.stream_id,
        x.row.body.desk,
        x.row.body.family,
        x.reason,
        x.tag,
        x.issue?.reason,
        x.task && ownerName(x.task.owner, book),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  const perDay = period === 168;
  const bins = report?.buckets ?? [];
  const opened = bins.reduce((n, b) => n + b.opened, 0),
    revised = bins.reduce((n, b) => n + b.revised, 0);
  const peak = Math.max(1, ...bins.map((b) => b.opened + b.revised));
  const selected = bins.find((b) => b.at === bucket);
  const events = (report?.activity ?? []).filter((r) => {
    if (
      selected &&
      selected.at.slice(0, perDay ? 10 : 13) !==
        r.created_at.slice(0, perDay ? 10 : 13)
    )
      return false;
    if (stream === "Follow-ups") return !!r.task;
    if (stream === "Video notes") return r.action === "Video observation";
    if (stream === "New records") return r.revision === 1;
    return true;
  });
  const info = desk[portal];
  return (
    <div className="shift">
      <div className="shift-cards">
        {cards.map((c) => (
          <button
            key={c.title}
            aria-pressed={c.title === focus}
            onClick={() => {
              select(c.title);
              search("");
            }}
          >
            <div className="row">
              <c.icon size={16} />
              {c.title}
            </div>
            <strong
              className={
                c.title === "Overdue" && due.length ? "shift-warn" : ""
              }
            >
              {c.items.length}
            </strong>
            <small>{c.subtitle}</small>
          </button>
        ))}
      </div>
      <div className="shift-columns">
        <section className="panel shift-queue">
          <header>
            <div className="row">
              <h2>{info.title}</h2>
              <span className="right shift-tag">{items.length} shown</span>
            </div>
            <p>
              {info.cue}. {info.hint}
            </p>
            <label className="row">
              <Search size={15} />
              <input
                type="search"
                aria-label="Filter shift priorities"
                placeholder="Search records, steps or owners"
                value={term}
                onChange={(e) => search(e.target.value)}
              />
            </label>
          </header>
          <div
            className="shift-list"
            tabIndex={0}
            role="region"
            aria-label="Follow-up queue"
          >
            {!items.length && (
              <div className="shift-empty">
                <Inbox size={24} />
                <strong>
                  {q
                    ? "No matches"
                    : focus === "My work"
                      ? "No follow-ups assigned to you"
                      : "Nothing waiting here"}
                </strong>
                <small>
                  {q
                    ? "Try a different search."
                    : "Select Priorities to see the whole review queue."}
                </small>
              </div>
            )}
            {items.map(({ row, reason, tag, rank, task, issue, missing }) => (
              <article key={row.id}>
                <button onClick={() => pick(row)} className="shift-source">
                  <div>
                    <div className="row wrap">
                      <span
                        className={
                          "shift-tag " +
                          (rank <= 1 ? "hot" : rank === 2 ? "warm" : "")
                        }
                      >
                        {tag}
                      </span>
                      <small>
                        {row.stream_id.slice(0, 8).toUpperCase()} · r
                        {row.revision}
                      </small>
                    </div>
                    <h3>{row.title}</h3>
                    <p>{reason}</p>
                    {task && (
                      <small>
                        {missing ? task.subject + " · " : ""}
                        {ownerName(task.owner, book)} · {task.state} ·{" "}
                        {deadline(task.due)}
                      </small>
                    )}
                    {task && issue && (
                      <small>
                        {issue.tag} · {issue.reason}
                      </small>
                    )}
                  </div>
                  <ChevronRight size={16} />
                </button>
                {canEdit && (!task || task.owner === book.member) && (
                  <button
                    className="shift-action"
                    onClick={() =>
                      launch(
                        !task
                          ? "Add follow-up"
                          : task.state === "Assigned"
                            ? "Accept follow-up"
                            : "Complete follow-up",
                        row,
                      )
                    }
                  >
                    {task ? (
                      <CheckCheck size={14} />
                    ) : (
                      <ArrowUpRight size={14} />
                    )}
                    {!task
                      ? "Add follow-up"
                      : task.state === "Assigned"
                        ? "Accept"
                        : "Complete"}
                  </button>
                )}
              </article>
            ))}
          </div>
          <details>
            <summary>How priorities are ordered</summary>
            <p>
              Unavailable owners and overdue tasks come first. Next are
              deadlines within one hour, urgent intake or receipts for you, then
              other urgent reports or transfers. Active follow-ups precede
              routine checks. Equal priority uses deadline, shorter service
              time, then oldest update. Open the source to verify each step.
            </p>
          </details>
        </section>
        <div className="shift-right">
          <section className="shift-chart panel">
            <header className="row wrap">
              <Activity size={18} />
              <h2>Activity</h2>
              <select
                aria-label="Activity window"
                className="right"
                value={period}
                onChange={(e) => {
                  changePeriod(+e.target.value);
                  zoom("");
                }}
              >
                <option value={8}>8 hours</option>
                <option value={24}>24 hours</option>
                <option value={168}>7 days</option>
              </select>
              <button
                aria-label="Refresh activity"
                onClick={() => data.refetch()}
              >
                <RefreshCw size={14} />
              </button>
            </header>
            {data.isError ? (
              <p role="alert">Activity unavailable. Refresh to retry.</p>
            ) : report ? (
              <>
                <div className="shift-legend row wrap">
                  <span>{opened} new</span>
                  <span>{revised} updates</span>
                  <small className="right">
                    Through {fullTime(report.now)}
                  </small>
                </div>
                <div
                  className="shift-bars"
                  aria-label="Revision counts by interval"
                  role="group"
                >
                  {bins.map((b, i) => {
                    const caption = labelTime(b.at, perDay);
                    const note =
                      caption +
                      " UTC · " +
                      b.opened +
                      " new · " +
                      b.revised +
                      " updates";
                    return (
                      <button
                        key={b.at}
                        title={note}
                        aria-label={note}
                        aria-pressed={bucket === b.at}
                        onClick={() => zoom(b.at === bucket ? "" : b.at)}
                      >
                        <span
                          style={{ height: (b.revised * 100) / peak + "%" }}
                        />
                        <span
                          style={{ height: (b.opened * 100) / peak + "%" }}
                        />
                        {(period !== 24 || i % 4 === 0) && (
                          <small>
                            {perDay ? caption.slice(-2) : caption.slice(0, 2)}
                          </small>
                        )}
                      </button>
                    );
                  })}
                </div>
                <small>
                  {perDay ? "Day of month" : "Hour"} · UTC · Select a column to
                  filter recent changes
                </small>
              </>
            ) : (
              <p>Reading activity…</p>
            )}
          </section>
          <section className="panel shift-recent">
            <header className="row wrap">
              <Clock3 size={17} />
              <h2>Recent changes</h2>
              <select
                aria-label="Activity type"
                value={stream}
                className="right"
                onChange={(e) => filter(e.target.value)}
              >
                {[
                  "All activity",
                  "Follow-ups",
                  "Video notes",
                  "New records",
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </header>
            {selected && (
              <button className="shift-clear" onClick={() => zoom("")}>
                Clear {labelTime(selected.at, perDay)} UTC ·{" "}
                {selected.opened + selected.revised} total
              </button>
            )}
            {report?.partial && (
              <p>
                Showing the latest 100 changes. The chart includes the full
                period.
              </p>
            )}
            <div
              className="shift-timeline"
              tabIndex={0}
              role="region"
              aria-label="Activity history"
            >
              {!events.length && (
                <div className="shift-empty">
                  {data.isError
                    ? "Activity could not be loaded."
                    : data.isPending
                      ? "Loading…"
                      : !opened && !revised
                        ? period === 168
                          ? "No changes in this period. New records and updates will appear here."
                          : "No changes in this period. Try a longer activity window."
                        : "No matching recent changes"}
                </div>
              )}
              {events.map((r) => {
                const item = book.items.find(
                  (it) => it.stream_id === r.stream_id,
                );
                return (
                  <details key={r.id}>
                    <summary>
                      <strong>{r.action}</strong>
                      <small>
                        {" "}
                        · r{r.revision} · {fullTime(r.created_at)}
                      </small>
                      <p>{r.title}</p>
                    </summary>
                    {r.task && <b>{r.task}</b>}
                    <p>{r.note}</p>
                    <small>
                      {r.by} · {r.state}
                    </small>
                    {item ? (
                      <button onClick={() => pick(item)}>
                        Open current record <ArrowUpRight size={14} />
                      </button>
                    ) : (
                      <small>Outside current register view</small>
                    )}
                  </details>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
