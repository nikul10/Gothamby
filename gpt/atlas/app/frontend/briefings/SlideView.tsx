import { ChevronLeft, ChevronRight } from "lucide-react";
import { duration } from "../readiness/model";
import { utc } from "../insights/shared";
import type { Slide, Source } from "./model";
export function SlideView({
  slide,
  source,
  index,
  count,
  portal,
}: {
  slide: Slide;
  source: Source | null;
  index: number;
  count: number;
  portal: string;
}) {
  const stress = slide.layout === "stress";
  return (
    <article
      className="bs-canvas"
      aria-label={"Slide " + (index + 1) + " of " + count}
    >
      <div className="row spread mono">
        <b>ATLAS / {portal}</b>
        <span>
          {String(index + 1).padStart(2, "0")} /{" "}
          {String(count).padStart(2, "0")}
        </span>
      </div>
      <div className="bs-body">
        <h3>{slide.heading || "Untitled slide"}</h3>
        {slide.content && <p>{slide.content}</p>}
        {slide.layout !== "statement" && source && (
          <>
            <small>
              {stress ? "25% longer per item, rounded up" : "Normal pace"} ·{" "}
              {source.total} items
            </small>
            {source.plans.map((plan, i) => {
              const v = stress ? plan.stress : plan;
              if (!v) return <small key={i}>Delay estimate unavailable</small>;
              const label = i ? "B" : "A";
              return (
                <div key={label} className="bs-result" data-plan={label}>
                  <div className="row wrap">
                    <strong>Plan {label}</strong>
                    <small>
                      {plan.staff} × {plan.hours}h
                    </small>
                    <b className="right">{v.completed} in shift</b>
                  </div>
                  <div className="bs-track" aria-hidden="true">
                    <div
                      style={{
                        width:
                          (source.total
                            ? (v.completed / source.total) * 100
                            : 0) + "%",
                      }}
                    />
                  </div>
                  <small>
                    {source.total - v.completed} carryover · {v.missed} at risk
                    · Clears in {duration(v.finish)}
                  </small>
                </div>
              );
            })}
          </>
        )}
      </div>
      <small className="bs-foot">
        {source
          ? "Saved " +
            utc(source.at) +
            " · Plan " +
            source.choice +
            (source.offline ? " · Roster unavailable" : " · Simulated roster")
          : "Fictional training material"}
      </small>
    </article>
  );
}
export function Controls({
  index,
  count,
  go,
}: {
  index: number;
  count: number;
  go: (i: number) => void;
}) {
  return (
    <div className="row">
      <button
        aria-label="Previous slide"
        disabled={!index}
        onClick={() => go(index - 1)}
      >
        <ChevronLeft size={16} />
      </button>
      <small aria-live="polite">
        {index + 1} / {count}
      </small>
      <button
        aria-label="Next slide"
        disabled={index === count - 1}
        onClick={() => go(index + 1)}
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
