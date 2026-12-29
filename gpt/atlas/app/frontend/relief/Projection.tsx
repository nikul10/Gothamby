import { useRef, useState } from "react";
import { ArrowUpRight, Clock3, Droplets, Wrench } from "lucide-react";
import { Facts, Pages, clampPage, pageSize } from "../insights/shared";
import {
  events,
  firstGap,
  shortages,
  startingReserve,
  pathFor,
  timeAt,
  volume,
  type Snapshot,
} from "./model";

export default function Projection({
  snapshot,
  zone,
  inspect,
}: {
  snapshot: Snapshot;
  zone: string;
  inspect: (id: string) => void;
}) {
  const { baseline, disruption, at, settings: s, equipment } = snapshot;
  const gap = firstGap(disruption);
  const [index, focus] = useState(gap < 0 ? 0 : gap);
  const [page, turn] = useState(0);
  const offset = clampPage(equipment.length, page);
  const time = (h: number) => timeAt(at, h, zone);
  const changes = events(snapshot);
  const reserve = startingReserve(s, disruption);
  const gaps = shortages(disruption);
  const slider = useRef<HTMLInputElement>(null);
  function jump(hour: number) {
    focus(hour);
    slider.current?.focus();
  }
  const x = ((index + 1) * 1000) / s.hours;
  const actual = disruption.points[index];
  return (
    <div className="rv-stack">
      <Facts
        items={[
          [
            "First shortfall",
            gap < 0 ? "None" : "+" + gap + " h",
            gap < 0 ? "During this exercise" : time(gap),
          ],
          [
            "Unmet demand",
            volume(disruption.unmet),
            volume(baseline.unmet) + " baseline",
          ],
          [
            "Hours short",
            disruption.shortage_hours + " / " + s.hours,
            baseline.shortage_hours + " h baseline",
          ],
          [
            "Overflow",
            volume(disruption.overflow),
            volume(baseline.overflow) + " baseline",
          ],
        ]}
      />
      <section className="panel rv-panel">
        <header>
          <Droplets size={17} />
          <h2>Stored water</h2>
          <small className="right rc-base">Baseline</small>
          <small className="rc-stress">Disruption</small>
        </header>
        <div className="rv-block">
          <div className="row wrap">
            <b>Tank capacity · {volume(s.capacity)}</b>
            <small className="right">Start · {volume(s.stock)}</small>
          </div>
          <div className="rc-chart">
            <svg
              viewBox="0 0 1000 200"
              preserveAspectRatio="none"
              role="img"
              aria-label="Stored litres over time. Use the hour slider to compare levels."
            >
              {disruption.points.map(
                (p, i) =>
                  p.missing > 0 && (
                    <rect
                      key={i}
                      fill="#ed6676"
                      opacity=".22"
                      x={(i * 1000) / s.hours}
                      width={1000 / s.hours}
                      height={200}
                    />
                  ),
              )}
              <path
                d={pathFor(baseline.points, s.stock, s.capacity)}
                className="rc-line"
                stroke="var(--agency)"
                strokeDasharray="7 4"
              />
              <path
                d={pathFor(disruption.points, s.stock, s.capacity)}
                className="rc-line"
                stroke="#ffc576"
              />
              <line
                x1={x}
                x2={x}
                y1="0"
                y2="200"
                stroke="white"
                strokeWidth="2"
                opacity=".8"
              />
            </svg>
            <input
              ref={slider}
              type="range"
              aria-label="Inspect exercise hour"
              min={0}
              max={s.hours - 1}
              value={index}
              aria-valuetext={
                time(index) +
                ", ending stock " +
                volume(actual.stock) +
                ", shortfall " +
                volume(actual.missing)
              }
              onChange={(e) => focus(+e.target.value)}
            />
          </div>
          <div className="row">
            <small>Start</small>
            <small className="right">+{s.hours} h</small>
          </div>
          <small>
            Red shading marks hours with unmet demand. Drag the slider or use
            the arrow keys to inspect each hour.
          </small>
          <div className="rc-readout" aria-live="polite">
            <b>
              Hour {index + 1} · {time(index)}
            </b>
            <div className="rc-grid">
              {(
                [
                  ["Baseline", baseline],
                  ["Disruption", disruption],
                ] as const
              ).map(([title, f]) => {
                const point = f.points[index];
                return (
                  <div key={title}>
                    <small>{title} · end of hour</small>
                    <strong>{volume(point.stock)}</strong>
                    <p>
                      {volume(point.production)} produced ·{" "}
                      {volume(point.delivered)} delivered
                    </p>
                    <p className={point.missing ? "rc-warning" : ""}>
                      {volume(point.missing)} unmet · {point.ready} units ready
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
      <section className="panel rv-panel">
        <header>
          <Droplets size={17} />
          <h2>Reserve check</h2>
        </header>
        <div className="rv-block">
          {reserve === null ? (
            <p className="rc-warning">
              Even a full tank cannot cover every hour. Test a different
              delivery time or power outage.
            </p>
          ) : (
            <p>
              Minimum starting stock to meet every hour of the disruption{" "}
              <b>{volume(reserve)}</b> ·{" "}
              {reserve > s.stock
                ? volume(reserve - s.stock) + " extra needed"
                : volume(s.stock - reserve) + " above minimum"}
            </p>
          )}
          <small>
            Whole litres, with the same delivery and production schedule. Select
            a shortage to inspect its first hour.
          </small>
          {gaps.length > 0 && (
            <div className="rc-events">
              {gaps.map(({ start, end, missing }) => (
                <button
                  key={start}
                  onClick={() => jump(start)}
                  aria-pressed={index >= start && index < end}
                >
                  <b>
                    +{start} to +{end} h · {end - start} h short
                  </b>
                  <span>{volume(missing)} unmet</span>
                  <small>{time(start)}</small>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
      <section className="panel rv-panel">
        <header>
          <Clock3 size={17} />
          <h2>Disruption timeline</h2>
        </header>
        <div className="rv-block">
          <small>
            {time(0)} ·{" "}
            {s.outage
              ? "Production offline for " + s.outage + " h"
              : "Power available"}
          </small>
          {s.delivery > 0 && s.arrival + s.delay >= s.hours && (
            <p className="rc-warning">
              Delayed delivery falls outside this exercise.
            </p>
          )}
          {!changes.length && <small>No changes during this period.</small>}
          <div className="rc-events">
            {changes.map(({ hour, label }) => (
              <button
                key={hour + label}
                onClick={() => jump(hour)}
                aria-pressed={index === hour}
              >
                <b>+{hour} h</b>
                <span>{label}</span>
                <small>{time(hour)}</small>
              </button>
            ))}
          </div>
        </div>
      </section>
      <section className="panel rv-panel">
        <header>
          <Wrench size={17} />
          <h2>Water equipment</h2>
          <small>{equipment.length} units</small>
        </header>
        <div className="rv-block">
          <small>
            Dedicated bays handle the shortest repairs first. Service continues
            on backup power. Production resumes only when both the repair and
            the outage have ended.
          </small>
          {!equipment.length && (
            <p>
              No water equipment recorded. Only stored water and deliveries are
              available.
            </p>
          )}
          {equipment.slice(offset, offset + pageSize).map((unit) => (
            <button
              className="row wrap"
              key={unit.id}
              onClick={() => inspect(unit.id)}
            >
              <ArrowUpRight size={15} />
              {unit.title} · r{unit.revision}
              <small className="right">
                {unit.finish === null
                  ? "No bay available"
                  : unit.finish === 0
                    ? "Ready at start"
                    : unit.finish >= s.hours
                      ? "After exercise"
                      : "Ready at +" + unit.finish + " h"}
              </small>
            </button>
          ))}
          <Pages count={equipment.length} offset={offset} set={turn} />
        </div>
      </section>
    </div>
  );
}
