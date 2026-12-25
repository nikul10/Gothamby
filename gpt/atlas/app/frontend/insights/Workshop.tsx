import { useState } from "react";
import {
  ArrowUpRight,
  ChartGantt,
  Columns3,
  Wrench,
  RotateCcw,
} from "lucide-react";
import { Facts, Pages, short, pageSize, clampPage, type Props } from "./shared";
import { schedule, type Rule } from "./planner";

const rules: Rule[] = ["Quick returns", "Long jobs first", "Family first"];
export default function Workshop({ book, pick }: Props) {
  const [hours, setHours] = useState(8);
  const [bays, setBays] = useState(3);
  const [family, prioritize] = useState(book.families[0]);
  const [rule, choose] = useState<Rule>("Quick returns");
  const [holds, hold] = useState(new Set<string>());
  const [page, setPage] = useState(0);
  const [filter, select] = useState("All jobs");
  if (book.partial)
    return (
      <p role="alert">
        The register is incomplete. Planning requires all equipment records.
      </p>
    );
  const service = book.items.filter((r) => r.body.state === "Service");
  const byId = new Map(service.map((r) => [r.stream_id, r]));
  const jobs = service.map((r) => ({
    id: r.stream_id,
    family: r.body.family!,
    title: r.title,
    hours: r.body.hours!,
  }));
  const plans = rules.map((name) => ({
    name,
    ...schedule(jobs, bays, hours, name, family, holds),
  }));
  const plan = plans.find((p) => p.name === rule)!;
  const baseline = plans[0];
  const ready = book.items.length - jobs.length;
  const slots = new Map(plan.slots.map((j) => [j.id, j]));
  const remaining = new Map(plan.remaining.map((x) => [x.job.id, x.reason]));
  const items = jobs
    .filter(
      (j) =>
        filter === "All jobs" ||
        (filter === "Deferred" && !slots.has(j.id)) ||
        (filter === "Planned" && slots.has(j.id)) ||
        (filter === "On hold" && holds.has(j.id)),
    )
    .sort(
      (a, b) =>
        (slots.get(a.id)?.start ?? Infinity) -
          (slots.get(b.id)?.start ?? Infinity) ||
        a.title.localeCompare(b.title),
    );
  const offset = clampPage(items.length, page);
  function reset() {
    setHours(8);
    setBays(3);
    prioritize(book.families[0]);
    choose("Quick returns");
    hold(new Set());
    setPage(0);
    select("All jobs");
  }
  return (
    <div className="ins">
      <div className="ins-controls row wrap">
        <Columns3 size={19} />
        <b>Shift capacity</b>
        <label>
          Repair bays
          <select value={bays} onChange={(e) => setBays(+e.target.value)}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Hours per bay
          <input
            type="range"
            min="1"
            max="72"
            value={hours}
            onChange={(e) => setHours(+e.target.value)}
          />
          <b>{hours} h</b>
        </label>
        <label>
          Focus family
          <select value={family} onChange={(e) => prioritize(e.target.value)}>
            {book.families.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <button className="right" onClick={reset}>
          <RotateCcw size={15} />
          Reset scenario
        </button>
      </div>
      <Facts
        items={[
          [
            "Projected ready",
            ready + plan.slots.length + " / " + book.items.length,
            ready + " ready at start",
          ],
          [
            "Planned returns",
            plan.slots.length,
            plan.focus + " from " + family,
          ],
          [
            "Bay utilization",
            plan.utilization + "%",
            plan.used + " of " + hours * bays + " bay-hours",
          ],
          [
            "Deferred",
            plan.remaining.length,
            jobs.filter((j) => holds.has(j.id)).length + " on hold",
          ],
        ]}
      />
      <div className="ins-split ins-shop">
        <section className="panel ins-pane">
          <header>
            <Columns3 size={17} />
            <h2>Compare schedules</h2>
          </header>
          <p>
            Pick an ordering rule to see the trade-offs under the same capacity
            and holds.
          </p>
          {plans.map((p) => {
            const delta = p.slots.length - baseline.slots.length;
            return (
              <button
                className="ins-bar"
                key={p.name}
                aria-pressed={p.name === rule}
                onClick={() => {
                  choose(p.name);
                  setPage(0);
                }}
              >
                <span className="row wrap">
                  <b>{p.name}</b>
                  <small className="right">{p.slots.length} returns</small>
                </span>
                <span className="ins-track">
                  <i
                    style={{
                      width:
                        (100 * p.slots.length) / Math.max(1, jobs.length) + "%",
                    }}
                  />
                </span>
                <small>
                  {p.focus} {family} ·{" "}
                  {p.name === "Quick returns"
                    ? "Baseline"
                    : (delta > 0 ? "+" : "") + delta + " vs baseline"}{" "}
                  · {p.used} h used
                </small>
              </button>
            );
          })}
          <details>
            <summary>Planning assumptions</summary>
            <p>
              Quick returns starts with the shortest jobs. Family first moves
              the focus family ahead, then uses shortest jobs within each group.
              Each job needs one uninterrupted block in the earliest available
              bay. Equal times use the record ID. These estimates assume
              identical bays with no setup delays. Other schedules may fit more
              jobs.
            </p>
          </details>
        </section>
        <section className="panel ins-pane">
          <header>
            <ChartGantt size={19} />
            <h2>Bay schedule</h2>
            <small className="right">
              {rule} · {hours} h
            </small>
          </header>
          <p>
            Projected start and finish by hour. Select a repair block to open
            its equipment record.
          </p>
          <div className="ins-gantt">
            <div className="ins-axis">
              <span>0 h</span>
              <span>{hours / 2} h</span>
              <span>{hours} h</span>
            </div>
            {plan.ends.map((used, i) => (
              <div key={i} className="ins-lane">
                <b>Bay {i + 1}</b>
                <div className="ins-line">
                  {plan.slots
                    .filter((j) => j.bay === i)
                    .map((j) => {
                      const caption =
                        j.title + " · " + j.start + "–" + j.end + " h";
                      return (
                        <button
                          key={j.id}
                          title={caption}
                          aria-label={caption}
                          className={j.family === family ? "ins-focus" : ""}
                          style={{ width: (100 * j.hours) / hours + "%" }}
                          onClick={() => pick(byId.get(j.id)!)}
                        >
                          <span>{j.title}</span>
                        </button>
                      );
                    })}
                </div>
                <small>{used} h</small>
              </div>
            ))}
          </div>
          <div className="ins-legend">
            <span>{family}</span>
            <span>Other families</span>
            <small>Striped space is unused</small>
          </div>
          <p>
            Simulation only. Changing a schedule or holding a job leaves
            equipment records unchanged. Leaving the planner clears this
            scenario.
          </p>
        </section>
      </div>
      <section className="panel ins-pane">
        <header>
          <Wrench size={17} />
          <h2>Repair list</h2>
          <small>{items.length} jobs</small>
          <select
            aria-label="Repair list filter"
            className="right"
            value={filter}
            onChange={(e) => {
              select(e.target.value);
              setPage(0);
            }}
          >
            {["All jobs", "Planned", "Deferred", "On hold"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </header>
        {items.slice(offset, offset + pageSize).map((j) => {
          const slot = slots.get(j.id);
          const row = byId.get(j.id)!;
          return (
            <div className="ins-job" key={j.id}>
              <button onClick={() => pick(row)}>
                {j.title}
                <ArrowUpRight size={14} />
              </button>
              <small>
                {short(row)} · {j.family} · {j.hours} h
              </small>
              <span className={!slot ? "ins-warning" : ""}>
                {slot
                  ? "Bay " +
                    (slot.bay + 1) +
                    " · " +
                    slot.start +
                    "–" +
                    slot.end +
                    " h"
                  : remaining.get(j.id)}
              </span>
              <button
                aria-label={(holds.has(j.id) ? "Release " : "Hold ") + j.title}
                onClick={() => {
                  const next = new Set(holds);
                  if (next.has(j.id)) next.delete(j.id);
                  else next.add(j.id);
                  hold(next);
                }}
              >
                {holds.has(j.id) ? "Release" : "Hold"}
              </button>
            </div>
          );
        })}
        {!items.length && (
          <p role="status">
            {jobs.length
              ? "No jobs match this filter."
              : "All equipment is ready. Schedule service on a unit to try a repair scenario."}
          </p>
        )}
        <Pages count={items.length} offset={offset} set={setPage} />
      </section>
    </div>
  );
}
