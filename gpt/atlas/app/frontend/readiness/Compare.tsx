import { Clock3, Users } from "lucide-react";
import { orders, duration, type Plan, type Projection } from "./model";

export default function Compare({
  label,
  plan,
  result,
  roster,
  change,
}: {
  label: string;
  plan: Plan;
  result?: Projection;
  roster?: number | null;
  change: (p: Plan) => void;
}) {
  const total = result ? result.completed + result.remaining : 0;
  const numbers = (
    key: "staff" | "hours" | "review" | "handover",
    title: string,
    max: number,
  ) => (
    <label>
      {title}
      <select
        aria-label={"Plan " + label + " " + title}
        value={plan[key]}
        onChange={(e) => change({ ...plan, [key]: Number(e.target.value) })}
      >
        {Array.from({ length: max }, (_, i) => (
          <option key={i} value={i + 1}>
            {i + 1}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <section className="panel rv-panel rp-card" data-plan={label}>
      <header>
        <span className="rp-letter">{label}</span>
        <h2>Plan {label}</h2>
        <small className="right row">
          <Users size={15} />
          {plan.staff} × {plan.hours}h shift
        </small>
      </header>
      <div className="rv-block">
        <div className="rp-knobs">
          {numbers("staff", "Reviewers", 24)}
          {numbers("hours", "Shift hours", 12)}
          {numbers("review", "Min / review", 120)}
          {numbers("handover", "Min / brief", 120)}
        </div>
        <label className="rp-order">
          Queue order
          <select
            aria-label={"Plan " + label + " queue order"}
            value={plan.order}
            onChange={(e) =>
              change({ ...plan, order: e.target.value as Plan["order"] })
            }
          >
            {Object.entries(orders).map(([key, title]) => (
              <option key={key} value={key}>
                {title}
              </option>
            ))}
          </select>
        </label>
        {roster != null && plan.staff > roster && (
          <small className="rp-warn">
            Exceeds the simulated roster by {plan.staff - roster}.
          </small>
        )}
        {result ? (
          <>
            <div className="rp-output">
              <div>
                <strong>
                  {result.completed} <small>/ {total}</small>
                </strong>
                <small>In shift</small>
              </div>
              <div>
                <strong>{result.remaining}</strong>
                <small>Carryover</small>
              </div>
              <div>
                <strong className={result.missed ? "rp-warn" : ""}>
                  {result.missed}
                </strong>
                <small>At risk</small>
              </div>
            </div>
            <div className="rp-meter" aria-hidden="true">
              <div
                style={{
                  width: (total ? (100 * result.completed) / total : 0) + "%",
                }}
              />
            </div>
            <div className="row wrap">
              <small className="row">
                <Clock3 size={14} /> Clear in {duration(result.finish)}
              </small>
              <small className="right">
                {duration(result.minutes)} of work
              </small>
            </div>
            {result.stress && (
              <div className="rp-stress">
                <div className="row wrap">
                  <b>25% longer per item</b>
                  <small>Rounded up to whole minutes</small>
                </div>
                <small>
                  {result.stress.completed} in shift · {result.stress.missed} at
                  risk · Clears in {duration(result.stress.finish)}
                </small>
                {result.minimum_staff === null ? (
                  <small className="rp-warn">
                    Even 24 reviewers cannot clear this shift. Try more hours.
                  </small>
                ) : (
                  !!result.minimum_staff && (
                    <div className="row wrap">
                      <small>
                        Minimum to clear at normal pace ·{" "}
                        <b>{result.minimum_staff}</b>
                        {roster != null && result.minimum_staff > roster
                          ? " · Above roster"
                          : ""}
                      </small>
                      {result.minimum_staff !== plan.staff && (
                        <button
                          aria-label={"Use minimum for Plan " + label}
                          onClick={() =>
                            change({ ...plan, staff: result.minimum_staff! })
                          }
                        >
                          Use minimum
                        </button>
                      )}
                    </div>
                  )
                )}
              </div>
            )}
            {plan.hours > 1 && (
              <div>
                <small>Completions per hour</small>
                <div className="rp-hours">
                  {result.hourly.map((n, i) => (
                    <span
                      key={i}
                      aria-label={"Hour " + (i + 1) + ": " + n + " completed"}
                      role="img"
                      title={"Hour " + (i + 1)}
                    >
                      <i
                        style={{
                          height:
                            Math.round(
                              (32 * n) / Math.max(1, ...result.hourly),
                            ) + "px",
                        }}
                      />
                      {n}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <small>Waiting for comparison…</small>
        )}
      </div>
    </section>
  );
}
