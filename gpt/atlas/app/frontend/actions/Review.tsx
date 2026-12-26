import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChartNoAxesCombined,
  ClipboardList,
  RefreshCw,
  FileCheck2,
} from "lucide-react";
import type { Book } from "../agency";
import { api } from "../api";
import { ownerName } from "../followUp";
import { utc, Pages, pageSize } from "../insights/shared";
import {
  bounds,
  duration,
  percent,
  measures,
  type Measure,
  type Day,
  type Snapshot,
  type Report,
  type RecordInfo,
} from "./metrics";
import "./review.css";

const endpoint = "agency/after-action",
  reports = endpoint + "/reports";
function Trend({ daily }: { daily: Day[] }) {
  const [index, set] = useState(daily.length - 1);
  const top = Math.max(...daily.map((d) => Math.max(d.assigned, d.verified)));
  const day = daily[index];
  return (
    <div className="aar-trend">
      <div className="row wrap">
        <b>Daily activity</b>
        <small className="right aar-new">Assigned · {day.assigned}</small>
        <small className="aar-done">Verified · {day.verified}</small>
      </div>
      {top ? (
        <>
          <div className="aar-bars" aria-hidden="true">
            {daily.map((d, i) => (
              <span
                key={i}
                data-selected={index === i}
                onPointerEnter={() => set(i)}
                onClick={() => set(i)}
              >
                <i style={{ height: (100 * d.assigned) / top + "%" }} />
                <i style={{ height: (100 * d.verified) / top + "%" }} />
              </span>
            ))}
          </div>
          <input
            type="range"
            aria-label="Inspect daily totals"
            value={index}
            min={0}
            max={daily.length - 1}
            aria-valuetext={
              utc(day.until) +
              ", assigned " +
              day.assigned +
              ", verified " +
              day.verified
            }
            onChange={(e) => set(Number(e.target.value))}
          />
          <small>24 hours ending {utc(day.until)}</small>
        </>
      ) : (
        <p className="aar-quiet">
          No assignments or verifications in this window.
        </p>
      )}
    </div>
  );
}
function Summary({ snapshot }: { snapshot: Snapshot }) {
  const { current, previous, daily } = snapshot;
  const rates = [
    [
      "On time",
      percent(current.verified - current.late, current.verified),
      percent(previous.verified - previous.late, previous.verified),
    ],
    [
      "First pass",
      percent(current.first_pass, current.verified),
      percent(previous.first_pass, previous.verified),
    ],
    [
      "Median time",
      duration(current.median_minutes),
      duration(previous.median_minutes),
    ],
  ];
  return (
    <section className="panel rv-block">
      <div className="aar-rates">
        {rates.map(([label, value, prev]) => (
          <div key={label}>
            <small>{label}</small>
            <strong>{value}</strong>
            <small>Prior {prev}</small>
          </div>
        ))}
      </div>
      <Trend daily={daily} />
      <small>
        Rates cover verified actions only. Time runs from first assignment to
        verification, including delays.
      </small>
    </section>
  );
}
function Signoff({
  data,
  loading,
  saved,
}: {
  data: Report;
  loading: boolean;
  saved: (id: string) => void;
}) {
  const [note, edit] = useState("");
  const [approval, confirm] = useState<{
    token: string;
    key: ReturnType<typeof crypto.randomUUID>;
  }>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const checked = !loading && !!approval && approval.token === data.token;
  async function submit() {
    if (!checked || busy) return;
    wait(true);
    fail("");
    try {
      const result = await api<{ id: string }>(
        reports,
        { token: approval.token, note, reviewed: true },
        data.snapshot.watermark,
        "POST",
        approval.key,
      );
      saved(result.id);
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  return (
    <section className="panel rv-panel">
      <header>
        <FileCheck2 size={17} />
        <h2>Save review</h2>
      </header>
      <form
        className="ba-form rv-block"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label>
          Review note
          <textarea
            value={note}
            disabled={busy}
            maxLength={1000}
            placeholder="What changed and what needs follow-up?"
            onChange={(e) => {
              edit(e.target.value);
              confirm(undefined);
            }}
          />
        </label>
        <small>
          The figures and note will be permanent and visible to workspace
          analysts and publishers.
        </small>
        <label className="row">
          <input
            type="checkbox"
            disabled={busy || loading}
            checked={checked}
            onChange={(e) =>
              confirm(
                e.target.checked && data.token
                  ? { token: data.token, key: crypto.randomUUID() }
                  : undefined,
              )
            }
          />
          I checked the figures for both periods.
        </label>
        {error && <p role="alert">{error}</p>}
        <button
          className="agency-primary"
          disabled={busy || !checked || !note.trim()}
        >
          Save report
        </button>
      </form>
    </section>
  );
}
type Props = {
  book: Book;
  publisher: boolean;
  back: () => void;
  refresh: () => void;
  inspect: (id: string) => ReactNode;
};
export function Review({ book, publisher, back, refresh, inspect }: Props) {
  const [days, changeDays] = useState(7);
  const [savedId, choose] = useState("");
  const [group, pick] = useState<Measure>("assigned");
  const [period, compare] = useState("current");
  const [page, go] = useState(1);
  const [selected, select] = useState("");
  const history = useQuery({
    queryKey: ["action-reports", book.member, book.watermark],
    queryFn: () => api<RecordInfo[]>(reports),
    retry: false,
  });
  const report = useQuery({
    queryKey: [
      "after-action",
      book.member,
      savedId || book.watermark,
      days,
      group,
      period,
      page,
    ],
    queryFn: () =>
      api<Report>(endpoint, {
        days,
        group,
        period,
        page,
        saved_id: savedId || undefined,
      }),
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: savedId ? Infinity : 0,
    placeholderData: (previous, query) =>
      query?.queryKey[1] === book.member &&
      (savedId
        ? query.queryKey[2] === savedId
        : typeof query.queryKey[2] === "number") &&
      query.queryKey[3] === days
        ? previous
        : undefined,
  });
  const data = report.data,
    snapshot = data?.snapshot;
  const saved = history.data?.find((item) => item.id === savedId);
  function reset() {
    go(1);
    select("");
  }
  function source(id: string) {
    reset();
    choose(id);
    compare("current");
  }
  return (
    <div className="bs rv rv-stack ba aar">
      <div className="row wrap aar-tools">
        <button onClick={back}>
          <ArrowLeft size={16} />
          Tracker
        </button>
        <ChartNoAxesCombined size={20} />
        <h2>After-action review</h2>
        <select
          aria-label="Report source"
          className="right"
          value={savedId}
          onChange={(e) => source(e.target.value)}
        >
          <option value="">Live report</option>
          {savedId && !saved && <option value={savedId}>Saved report</option>}
          {history.data?.map((r) => (
            <option key={r.id} value={r.id}>
              {r.days}d · {utc(r.created_at)}
            </option>
          ))}
        </select>
        {!savedId && (
          <select
            aria-label="Review window"
            value={days}
            onChange={(e) => {
              changeDays(Number(e.target.value));
              reset();
            }}
          >
            {[7, 14, 30, 90].map((n) => (
              <option key={n} value={n}>
                {n} days
              </option>
            ))}
          </select>
        )}
        <button
          onClick={() => {
            void history.refetch();
            void report.refetch();
            refresh();
          }}
        >
          <RefreshCw size={15} />
          Refresh
        </button>
      </div>
      {history.isError && <p role="alert">{history.error.message}</p>}
      {saved && (
        <section className="panel rv-block">
          <b>
            Saved report · {ownerName(saved.actor, book)} ·{" "}
            {utc(saved.created_at)}
          </b>
          <p className="ba-text">{saved.note}</p>
          <div>
            <button onClick={() => source("")}>Return to live report</button>
          </div>
        </section>
      )}
      {report.isError ? (
        <p role="alert">{report.error.message}</p>
      ) : !snapshot || !data ? (
        <p role="status">Comparing periods…</p>
      ) : (
        <>
          <div className="aar-overview">
            <section className="rv-stack">
              <div>
                <b>
                  {snapshot.days} days ending {utc(snapshot.at)}
                </b>
                <p>
                  Choose a count to inspect actions. Changes compare the prior{" "}
                  {snapshot.days} days.
                </p>
              </div>
              <div className="ba-stats aar-stats">
                {(Object.keys(measures) as Measure[]).map((k) => {
                  const delta = snapshot.current[k] - snapshot.previous[k];
                  return (
                    <button
                      key={k}
                      data-group={k}
                      aria-pressed={group === k}
                      onClick={() => {
                        pick(k);
                        reset();
                      }}
                    >
                      <small>{measures[k][0]}</small>
                      <span className="row wrap">
                        <strong>{snapshot.current[k]}</strong>
                        <small>
                          {delta === 0 ? "±0" : delta > 0 ? "+" + delta : delta}
                        </small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
            <Summary key={snapshot.days} snapshot={snapshot} />
          </div>
          <div className={publisher && !savedId ? "aar-bottom" : "rv-stack"}>
            <section className="panel rv-panel">
              <header className="wrap">
                <ClipboardList size={16} />
                <h2>
                  {measures[group][0]} ·{" "}
                  {report.isPlaceholderData ? "…" : data.total}
                </h2>
                <select
                  className="right"
                  aria-label="Results period"
                  value={period}
                  onChange={(e) => {
                    compare(e.target.value);
                    reset();
                  }}
                >
                  <option value="current">Current period</option>
                  <option value="previous">Previous period</option>
                </select>
              </header>
              <div className="rv-block">
                <p>
                  {measures[group][1]}
                  <br />
                  {bounds(snapshot.at, snapshot.days, period === "previous")
                    .map(utc)
                    .join(" – ")}
                </p>
                {selected ? (
                  <>
                    <div>
                      <button onClick={() => select("")}>
                        <ArrowLeft size={15} />
                        Back to results
                      </button>
                    </div>
                    {inspect(selected)}
                  </>
                ) : report.isPlaceholderData ? (
                  <small>Loading results…</small>
                ) : (
                  <>
                    {!data.total && <p>No matching actions in this period.</p>}
                    {data.items.map((row) => (
                      <article className="row wrap aar-item" key={row.id}>
                        <div>
                          <b>{row.title}</b>
                          <p>
                            {row.deck} · v{row.version} · Slide {row.position}
                          </p>
                          <small>
                            {row.state} · {utc(row.created_at)} · Revision{" "}
                            {row.revision}
                            <br />
                            Due {utc(row.due)}
                          </small>
                        </div>
                        <button
                          className="right"
                          onClick={() => select(row.id)}
                        >
                          Open current action
                        </button>
                      </article>
                    ))}
                    <Pages
                      count={data.total}
                      offset={(data.page - 1) * pageSize}
                      set={(offset) => go(offset / pageSize + 1)}
                    />
                  </>
                )}
              </div>
            </section>
            {publisher && !savedId && (
              <Signoff
                loading={report.isFetching}
                data={data}
                saved={(id) => {
                  source(id);
                  void history.refetch();
                  refresh();
                }}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
