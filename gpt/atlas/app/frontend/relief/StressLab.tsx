import { useState } from "react";
import { Grid3X3, Clock3 } from "lucide-react";
import { Facts } from "../insights/shared";
import {
  volume,
  timeAt,
  type Scenario,
  type Snapshot,
  type StressResult,
} from "./model";
import { compare, intervals } from "./stress";

function Strip({
  name,
  result,
  hours,
}: {
  name: string;
  result: StressResult;
  hours: number;
}) {
  return (
    <div className="sl-strip">
      <div className="row wrap">
        <b>{name}</b>
        <small className="right">
          {result.shortage_hours} h short · {volume(result.unmet)} unmet
        </small>
      </div>
      <div className="sl-clock" aria-hidden="true">
        {Array.from({ length: hours }, (_, i) => (
          <i key={i} className={result.gaps.includes(i) ? "sl-missed" : ""} />
        ))}
      </div>
      <small>
        {intervals(result.gaps) || "All hours covered"} ·{" "}
        {volume(result.overflow)} overflow
      </small>
    </div>
  );
}

export default function StressLab({
  snapshot,
  grid,
  zone,
}: {
  snapshot: Snapshot;
  grid: Scenario[];
  zone: string;
}) {
  const s = snapshot.settings;
  const { focus, worst, outages, delays, covered, original } = compare(grid, s);
  const [cell, select] = useState(focus);
  const [protectedView, toggle] = useState(true);
  const current = cell.contingency;
  const time = (h: number) => timeAt(snapshot.at, h, zone);
  const truck = s.arrival + cell.delay;
  return (
    <div className="rv-stack">
      <Facts
        items={[
          [
            "Scenarios covered",
            covered + " / " + grid.length,
            original + " before safeguards",
          ],
          ["Newly covered", "+" + (covered - original), "No unmet demand"],
          [
            "Largest shortfall",
            volume(worst.contingency.unmet),
            "With safeguards",
          ],
          ["Backup power", s.backup + " h", volume(s.buffer!) + " extra stock"],
        ]}
      />
      <section className="panel rv-panel">
        <header>
          <Grid3X3 size={17} />
          <h2>Hours short</h2>
          <div className="row wrap right sl-switch">
            <button aria-pressed={!protectedView} onClick={() => toggle(false)}>
              Original
            </button>
            <button aria-pressed={protectedView} onClick={() => toggle(true)}>
              With safeguards
            </button>
          </div>
        </header>
        <div className="rv-block">
          <p>
            Rows show power outage duration. Columns show delivery delay. Select
            a cell to compare both outcomes.
          </p>
          <div
            className="sl-grid"
            style={{
              gridTemplateColumns:
                "minmax(52px,0.9fr) repeat(" +
                delays.length +
                ", minmax(0,1fr))",
            }}
          >
            <small>Outage</small>
            {delays.map((d) => (
              <small key={d}>+{d} h</small>
            ))}
            {outages.map((o) => (
              <div className="sl-row" key={o}>
                <b>{o} h</b>
                {grid
                  .filter((c) => c.outage === o)
                  .map((c) => {
                    const count = (protectedView ? c.contingency : c.original)
                      .shortage_hours;
                    return (
                      <button
                        key={c.delay}
                        aria-pressed={c === cell}
                        aria-label={
                          c.outage +
                          " h outage, " +
                          c.delay +
                          " h delay, " +
                          count +
                          " h short"
                        }
                        data-risk={
                          !count
                            ? "clear"
                            : count <= s.hours / 4
                              ? "limited"
                              : "high"
                        }
                        onClick={() => select(c)}
                      >
                        {count}
                      </button>
                    );
                  })}
              </div>
            ))}
          </div>
          <div className="row wrap sl-key">
            <small>0 h</small>
            <small>Up to {s.hours / 4} h</small>
            <small>Over {s.hours / 4} h</small>
          </div>
          <div className="row wrap">
            <button onClick={() => select(focus)}>Exercise timing</button>
            <button
              disabled={!worst.contingency.unmet}
              onClick={() => {
                select(worst);
                toggle(true);
              }}
            >
              Largest remaining shortfall
            </button>
          </div>
          <small>
            Each axis tests up to two {s.step}-hour steps either side of the
            exercise timing. Times beyond the forecast share one boundary. These
            are test cases, not probabilities.
          </small>
        </div>
      </section>
      <section className="panel rv-panel" aria-live="polite">
        <header>
          <Clock3 size={17} />
          <h2>
            {cell.outage} h outage · {cell.delay} h delay
          </h2>
        </header>
        <div className="rv-block">
          <div className="sl-impact">
            <b>
              {volume(
                (Math.round(cell.original.unmet * 24) -
                  Math.round(current.unmet * 24)) /
                  24,
              )}{" "}
              less unmet demand
            </b>
            <span>
              {cell.original.shortage_hours - current.shortage_hours} shortage
              hours avoided
            </span>
          </div>
          <p>
            {!s.delivery
              ? "No delivery planned"
              : truck >= s.hours
                ? "Delivery outside forecast"
                : "Delivery at " + time(truck)}{" "}
            ·{" "}
            {current.gaps.length
              ? "First remaining gap at " + time(current.gaps[0])
              : "No remaining gap"}
          </p>
          <Strip name="Original" result={cell.original} hours={s.hours} />
          <Strip name="With safeguards" result={current} hours={s.hours} />
          <small>
            Each mark represents one hour from the start. Red marks show when
            demand exceeds supply. Extra stock starts in the tank. Backup powers
            ready units from the start until it runs out or power returns.
          </small>
        </div>
      </section>
    </div>
  );
}
