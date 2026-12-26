import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  ArrowRightLeft,
  RefreshCw,
  ListChecks,
} from "lucide-react";
import { api } from "../api";
import type { AgencyName, Book, Entry } from "../agency";
import { Pages, pageSize, utc } from "../insights/shared";
import Citation, { type Ref } from "../copilot/Source";
import {
  assumptions,
  defaults,
  difference,
  duration,
  type Timing,
  type Result,
  type Saved,
} from "./model";
import Compare from "./Compare";
import Decisions from "./Decisions";
import "../copilot/copilot.css";
import "../review/review.css";
import "./planner.css";

const sources = {
  Police: "Incident reviews",
  CID: "Case reviews",
  Defence: "Equipment reviews",
};
const filters = {
  all: "All work",
  review: "Reviews",
  handover: "Handovers",
  escalated: "Escalations",
  delayed: "Carryover or at risk",
  improved: "Earlier in B",
};
type Props = {
  book: Book;
  portal: AgencyName;
  canEdit: boolean;
  canExport: boolean;
  pick: (row: Entry) => void;
  review: (stream: string) => void;
  createBriefing: (entry: Saved) => void;
  handover: (id: string) => void;
  refresh: () => void;
};
function Finish({ label, item }: { label: string; item: Timing }) {
  return (
    <span>
      <b>
        {label} · {duration(item.finish)}
      </b>
      <small className={item.missed ? "rp-warn" : ""}>
        {item.within ? "In shift" : "Carryover"}
        {item.missed ? " · At risk" : ""}
      </small>
    </span>
  );
}
export default function Planner({
  book,
  portal,
  canEdit,
  canExport,
  pick,
  review,
  createBriefing,
  handover,
  refresh,
}: Props) {
  const [plans, setPlans] = useState(defaults);
  const [filter, select] = useState("all");
  const [offline, disconnect] = useState(false);
  const [page, go] = useState(1);
  const [source, inspect] = useState<Ref>();
  const [baseline, compareTo] = useState<Saved>();
  const [run, recalculate] = useState(0);
  const body = { plans, offline, filter, page };
  const query = useQuery({
    queryKey: ["agency-capacity", book.member, book.watermark, body, run],
    queryFn: () => api<Result>("agency/readiness", body),
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  const data = query.isFetching || query.isError ? undefined : query.data;
  const snapshot = data?.snapshot,
    c = snapshot?.counts;
  return (
    <div className="rv rv-stack rp">
      <div className="panel rv-block">
        <div className="row wrap">
          <b className="mono">Shift simulation</b>
          <small>{snapshot ? utc(snapshot.at) : "Checking queue…"}</small>
          <label className="row right">
            <input
              type="checkbox"
              checked={offline}
              onChange={(e) => disconnect(e.target.checked)}
            />
            Simulate roster outage
          </label>
          <button
            onClick={() => {
              refresh();
              recalculate((r) => r + 1);
            }}
          >
            <RefreshCw size={15} />
            Refresh plans
          </button>
        </div>
        {offline ? (
          <p role="status" className="rp-warn">
            Partial results · Roster offline. Only local records and your
            staffing estimates are included.
          </p>
        ) : null}
        <div className="rp-counts">
          {[
            [sources[portal], c?.reviews],
            ["Pending handovers", c?.handovers],
            ["Escalated", c?.escalated],
            ["Already overdue", c?.overdue],
            ["Simulated roster", offline ? "Offline" : snapshot?.roster],
          ].map(([name, value]) => (
            <div key={name}>
              <strong>{value ?? "–"}</strong>
              <small>{name}</small>
            </div>
          ))}
        </div>
      </div>
      {query.isError && <p role="alert">{query.error.message}</p>}
      {baseline && (
        <section className="panel rv-block rp-baseline">
          <div className="row wrap">
            <h2>Saved decision · Plan {baseline.choice}</h2>
            <small>{utc(baseline.created_at)}</small>
            <button className="right" onClick={() => compareTo(undefined)}>
              Hide comparison
            </button>
          </div>
          <p>{baseline.note}</p>
          {snapshot && (
            <div className="rp-pair">
              {baseline.snapshot.plans.map((before, i) => {
                const now = snapshot.plans[i];
                const edited =
                  JSON.stringify(assumptions(before)) !==
                  JSON.stringify(assumptions(now));
                return (
                  <div key={i}>
                    <b>
                      Plan {i ? "B" : "A"} ·{" "}
                      {edited ? "Inputs changed" : "Original inputs"}
                    </b>
                    <small>Saved → current</small>
                    <small>
                      In shift {before.completed} → {now.completed} · Carryover{" "}
                      {before.remaining} → {now.remaining} · At risk{" "}
                      {before.missed} → {now.missed}
                    </small>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
      <div className="rp-pair">
        {plans.map((plan, index) => (
          <Compare
            key={index}
            label={index ? "B" : "A"}
            plan={plan}
            result={snapshot?.plans[index]}
            roster={snapshot?.roster}
            change={(value) => {
              go(1);
              setPlans(plans.map((p, i) => (i === index ? value : p)));
            }}
          />
        ))}
      </div>
      <div className="rp-summary panel rv-block">
        <div className="row wrap" role="status">
          <ArrowRightLeft size={17} />
          <b>B compared with A</b>
          {snapshot
            ? difference(snapshot.plans[0], snapshot.plans[1])
            : "Awaiting results"}
        </div>
        <small>
          At risk counts deadlines projected to slip during each shift. Already
          overdue items are counted separately. Estimates assume uninterrupted
          work with no new arrivals.
        </small>
      </div>
      <section className="rv-panel panel">
        <header>
          <ListChecks size={17} />
          <h2>Projected queue {data && "· " + data.total}</h2>
          <select
            className="right"
            aria-label="Filter projected queue"
            value={filter}
            onChange={(e) => {
              select(e.target.value);
              go(1);
            }}
          >
            {Object.entries(filters).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </header>
        <div className="rv-block">
          <small>
            Finish times from shift start, sorted by Plan A. Filters only change
            this list.
          </small>
          {data?.items.map((item) => (
            <div className="rp-task" key={item.id}>
              <div>
                <small className="mono">
                  {item.kind}
                  {item.escalated ? " · Escalated" : ""}
                </small>
                <b>{item.title}</b>
                <small>
                  {item.detail}
                  {item.due && " · Due " + utc(item.due)}
                </small>
              </div>
              <Finish label="A" item={item.a} />
              <Finish label="B" item={item.b} />
              <button
                onClick={() =>
                  item.kind === "handover"
                    ? handover(item.id)
                    : inspect({ id: item.id })
                }
              >
                {item.kind === "handover" ? "Open brief" : "View source"}
                <ArrowUpRight size={14} />
              </button>
            </div>
          ))}
          {data && !data.items.length && <p>No items match this view.</p>}
          {data && (
            <Pages
              count={data.total}
              offset={(data.page - 1) * pageSize}
              set={(n) => go(n / pageSize + 1)}
            />
          )}
        </div>
      </section>
      <Decisions
        createBriefing={createBriefing}
        book={book}
        canEdit={canEdit}
        refresh={refresh}
        data={data}
        replay={(entry) => {
          compareTo(entry);
          const prior = entry.snapshot;
          setPlans(prior.plans.map(assumptions));
          select("all");
          go(1);
          disconnect(prior.roster === null);
          recalculate((r) => r + 1);
          document.querySelector(".rp")?.scrollIntoView();
        }}
      />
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
