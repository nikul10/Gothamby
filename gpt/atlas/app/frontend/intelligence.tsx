import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpRight,
  ChartNoAxesColumn,
  CircleCheck,
  ListFilter,
  Radar,
  RefreshCw,
  Route,
} from "lucide-react";
import { api, number, type Account, type Item } from "./api";
import {
  interpret,
  lenses,
  validTarget,
  type Lens,
  type Question,
} from "./questions";

type Summary = {
  count: number;
  stock: number;
  below: number;
  gap: number;
  spare: number;
};
type Source = Pick<
  Item,
  "id" | "code" | "name" | "cartons" | "revision" | "region"
>;
type Analysis = {
  watermark: number;
  summary: Summary;
  regions: (Summary & { region: string | null })[];
  evidence: (Source & { inspection: string | null; mapped: boolean })[];
  matched: number;
  matched_stock: number;
  moved: number;
  local_count: number;
  local_moved: number;
  transfer_count: number;
  transfers: {
    from: Source;
    to: Source;
    quantity: number;
    from_after: number;
    to_after: number;
  }[];
};
type Open = (id: string) => void;
const initial: Question = {
  view: "shortage",
  target: 80,
  region: "",
  limit: 50,
};
function headline(q: Question, a: Analysis) {
  const sites = number(a.matched) + " " + (a.matched === 1 ? "site" : "sites");
  const units = number(a.matched_stock) + " cartons";
  switch (q.view) {
    case "shortage":
      return sites + " below " + number(q.target) + " cartons";
    case "surplus":
      return sites + " above " + number(q.target) + " cartons";
    case "inventory":
      return units + " across " + sites;
    case "highest":
    case "lowest":
      return (
        (q.view === "highest" ? "Top " : "Bottom ") + sites + " · " + units
      );
    case "unmarked":
      return sites + " missing coordinates";
    case "uninspected":
      return sites + " missing an inspection date";
  }
}

function Evidence({
  q,
  result,
  open,
}: {
  q: Question;
  result: Analysis;
  open: Open;
}) {
  const [all, expand] = useState(false);
  const { evidence, matched, summary: s } = result;
  const peak = Math.max(q.target, ...evidence.map((r) => r.cartons));
  const selection = all ? evidence : evidence.slice(0, 8);
  return (
    <section className="panel intel-card">
      <div className="sectionbar">
        <ChartNoAxesColumn />
        <h2>Stock evidence</h2>
        <small className="right">{q.region || "All regions"}</small>
      </div>
      <div className="intel-answer" role="status">
        <h3>{headline(q, result)}</h3>
        <p>
          {q.view === "shortage"
            ? s.gap
              ? number(s.gap) + " cartons needed to bring every site to target."
              : "Every site meets the target."
            : q.view === "inventory" ||
                q.view === "highest" ||
                q.view === "lowest"
              ? "Open a site to verify its count and source revision."
              : q.view === "surplus"
                ? number(s.spare) + " cartons available above target."
                : number(result.matched_stock) +
                  " cartons in the selection. Open a site to verify its source."}
        </p>
      </div>
      {selection.length > 0 && (
        <>
          <div className="intel-line intel-label">
            <span>Site · revision</span>
            <span>Cartons / target {number(q.target)}</span>
            <span>Balance</span>
          </div>
          {selection.map((r) => {
            const delta = r.cartons - q.target;
            return (
              <button
                className="intel-line"
                key={r.id}
                onClick={() => open(r.id)}
                title={r.name + " · " + (r.region || "Unassigned")}
              >
                <span>
                  <b>{r.code}</b> <small>r{r.revision}</small>
                </span>
                <span className="intel-magnitude">
                  <span className="intel-track" aria-hidden="true">
                    <i style={{ width: (100 * r.cartons) / peak + "%" }} />
                    <em style={{ left: (100 * q.target) / peak + "%" }} />
                  </span>
                  {number(r.cartons)}
                </span>
                <span className={delta < 0 ? "intel-low" : "intel-ok"}>
                  {delta > 0 ? "+" : ""}
                  {number(delta)} <ArrowUpRight size={13} />
                </span>
              </button>
            );
          })}
        </>
      )}
      <div className="intel-caption row wrap">
        <small>
          {selection.length} of {number(matched)} matches
          {matched > evidence.length
            ? " · narrow the region for more detail"
            : ""}
        </small>
        {evidence.length > 8 && (
          <button className="right" onClick={() => expand(!all)}>
            {all ? "Show fewer" : "Show " + evidence.length}
          </button>
        )}
      </div>
    </section>
  );
}

function Planner({
  q,
  result,
  open,
  cross,
  toggle,
}: {
  q: Question;
  result: Analysis;
  open: Open;
  cross: boolean;
  toggle: () => void;
}) {
  const [all, expand] = useState(false);
  const s = result.summary;
  const moved = cross ? result.moved : result.local_moved;
  const count = cross ? result.transfer_count : result.local_count;
  const transfers = result.transfers.slice(0, count);
  const left = s.gap - moved;
  const extra = result.moved - result.local_moved;
  const steps = all ? transfers : transfers.slice(0, 4);
  return (
    <section className="panel intel-card">
      <div className="sectionbar">
        <Route />
        <h2>Transfer simulation</h2>
        <small className="right intel-ok">Read only</small>
      </div>
      <div className="intel-plan">
        <p>
          All {number(s.count)} sites in {q.region || "the workspace"} ·{" "}
          {number(q.target)} cartons per site
        </p>
        <div className="intel-totals" role="status">
          <span>
            <small>Shortfall</small>
            <b>{number(s.gap)}</b>
          </span>
          <span>
            <small>Reallocated</small>
            <b className="intel-ok">{number(moved)}</b>
          </span>
          <span>
            <small>Still needed</small>
            <b className={left ? "intel-low" : "intel-ok"}>{number(left)}</b>
          </span>
        </div>
        {s.gap > 0 && (
          <div className="intel-progress" aria-hidden="true">
            <i style={{ width: (100 * moved) / s.gap + "%" }} />
          </div>
        )}
        {!q.region && (
          <label className="row">
            <input type="checkbox" checked={cross} onChange={toggle} />
            Allow transfers between regions
          </label>
        )}
        <div className="intel-hint">
          {!s.gap
            ? "No transfer needed at this target."
            : !cross && extra > 0
              ? "Allow cross-region transfers to cover " +
                number(extra) +
                " more cartons."
              : left
                ? number(left) + " more cartons needed from outside this scope."
                : extra > 0
                  ? number(extra) +
                    " cartons must cross regions to cover the gap."
                  : "The available stock covers the entire gap."}
        </div>
      </div>
      {steps.length > 0 && (
        <>
          <div className="intel-caption row">
            <b>Suggested sequence</b>
            <small className="right">
              {count} {count === 1 ? "move" : "moves"}
            </small>
          </div>
          {steps.map(({ from, to, quantity, from_after, to_after }, index) => (
            <div className="intel-move" key={index}>
              <button
                onClick={() => open(from.id)}
                title={from.name + " · r" + from.revision}
              >
                {from.code}
                <small>{number(from_after)} left</small>
              </button>
              <span>
                <b>{number(quantity)}</b> cartons <ArrowRight size={15} />
              </span>
              <button
                onClick={() => open(to.id)}
                title={to.name + " · r" + to.revision}
              >
                {to.code}
                <small>{number(to_after)} after</small>
              </button>
            </div>
          ))}
          {transfers.length > 4 && (
            <div className="intel-caption row wrap">
              <small>
                {steps.length} of {count} moves
                {count > transfers.length ? " · first 50 available" : ""}
              </small>
              <button className="right" onClick={() => expand(!all)}>
                {all ? "Show fewer" : "Show " + transfers.length + " moves"}
              </button>
            </div>
          )}
        </>
      )}
      <details>
        <summary>How this works</summary>
        <p>
          Uses current visible counts. The largest available surplus fills the
          largest gap within each region first. If enabled, remaining stock can
          cross regions. Each step preserves the sender’s target. Check routes,
          capacity and cost separately. No inventory is changed.
        </p>
      </details>
    </section>
  );
}

export function Intelligence({
  account,
  revision,
  regions,
  open,
}: {
  account: Account;
  revision: number;
  regions: string[];
  open: Open;
}) {
  const [q, set] = useState(initial);
  const [draft, edit] = useState("");
  const [unsupported, warn] = useState(false);
  const [target, setTarget] = useState(String(q.target));
  const [cross, allow] = useState(true);
  const [questions, history] = useState<string[]>([]);
  const valid = validTarget(Number(target)) && /^\d+$/.test(target);
  // Compare both policies on the exact same snapshot, even during a refresh.
  const options = { ...q, cross_region: true };
  const request = useQuery({
    queryKey: [
      "intelligence",
      account.workspace,
      account.epoch,
      revision,
      options,
    ],
    queryFn: () => api<Analysis>("intelligence", options),
    retry: false,
    gcTime: 0,
    refetchInterval: 15000,
    enabled: valid && !unsupported,
  });
  const result = request.data;
  function change(next: Question) {
    set(next);
    setTarget(String(next.target));
    warn(false);
    edit("");
  }
  function ask(text: string) {
    const next = interpret(text, regions, q.target);
    if (!next) {
      warn(true);
      return;
    }
    history((prev) =>
      [text.trim(), ...prev.filter((p) => p !== text.trim())].slice(0, 4),
    );
    change(next);
  }
  const samples = [
    "Below 80 cartons",
    "Top 5 by stock",
    "Missing coordinates",
    "Total stock" + (regions.length ? " in " + regions[0] : ""),
  ];
  const ranked = q.view === "highest" || q.view === "lowest";
  return (
    <div className="intel">
      <div className="row wrap intel-title">
        <h1>Inventory intelligence</h1>
        <small className="row right">
          <CircleCheck size={14} />
          Local rules · Read only
        </small>
      </div>
      <section className="panel intel-query" aria-label="Ask about stock">
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            ask(draft);
          }}
        >
          <Radar size={21} />
          <input
            aria-label="Inventory question"
            value={draft}
            maxLength={160}
            onChange={(e) => edit(e.target.value)}
            placeholder="Sites below 80 cartons?"
          />
          <button className="primary">
            Analyze <ArrowRight size={15} />
          </button>
        </form>
        <div className="row wrap intel-samples">
          {samples.map((t) => (
            <button key={t} onClick={() => ask(t)}>
              {t}
            </button>
          ))}
          {questions.length > 0 && (
            <select
              aria-label="Recent questions"
              value=""
              onChange={(e) => ask(e.target.value)}
            >
              <option value="" disabled>
                Recent questions
              </option>
              {questions.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          )}
        </div>
        {unsupported && (
          <p role="alert">
            I couldn’t match that question. Try a suggestion, “bottom 3 sites”
            or “above 50” followed by “in” and a region.{" "}
            <button onClick={() => change(q)}>Return to results</button>
          </p>
        )}
      </section>
      <div className="intel-controls row wrap">
        <ListFilter size={16} />
        <label>
          View
          <select
            value={q.view}
            onChange={(e) => {
              const view = e.target.value as Lens;
              change({
                ...q,
                view,
                limit: ["highest", "lowest"].includes(view) ? 5 : 50,
              });
            }}
          >
            {Object.entries(lenses).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {ranked && (
          <label>
            Sites
            <select
              value={q.limit}
              onChange={(e) => change({ ...q, limit: Number(e.target.value) })}
            >
              {Array.from({ length: 50 }, (_, i) => (
                <option key={i}>{i + 1}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          Region
          <select
            value={q.region}
            onChange={(e) => change({ ...q, region: e.target.value })}
          >
            <option value="">All regions</option>
            {regions.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label>
          Target (cartons)
          <input
            type="number"
            min="1"
            max="2147483647"
            value={target}
            onChange={(e) => {
              const raw = e.target.value;
              setTarget(raw);
              if (validTarget(Number(raw)) && /^\d+$/.test(raw)) {
                set({ ...q, target: Number(raw) });
                warn(false);
                edit("");
              }
            }}
          />
        </label>
        <button
          aria-label="Reset analysis"
          title="Reset analysis"
          onClick={() => {
            change(initial);
            allow(true);
          }}
        >
          <RefreshCw size={15} />
        </button>
      </div>
      {!valid ? (
        <p role="alert">Enter a whole target between 1 and 2,147,483,647.</p>
      ) : unsupported ? null : request.error ? (
        <div role="alert" className="row wrap">
          {request.error.message}
          <button onClick={() => request.refetch()}>Retry</button>
        </div>
      ) : !result ? (
        <p role="status">Analyzing visible stock…</p>
      ) : !result.summary.count ? (
        <p role="status">
          No visible warehouses in this scope. Choose another region or import
          inventory.
        </p>
      ) : (
        <>
          <div className="intel-columns">
            <div className="intel-stack">
              <Evidence q={q} result={result} open={open} />
              {result.regions.length > 1 && (
                <section className="panel intel-card">
                  <div className="sectionbar">
                    <Radar />
                    <h2>Regional balance</h2>
                    <small className="right">After local moves</small>
                  </div>
                  {result.regions.slice(0, 6).map((r) => {
                    const balance = r.spare - r.gap;
                    return (
                      <button
                        className="intel-region"
                        key={r.region}
                        disabled={!r.region}
                        onClick={() => change({ ...q, region: r.region || "" })}
                      >
                        <b>{r.region || "Unassigned"}</b>
                        <small>
                          {number(r.stock)} cartons · {r.below} below target
                        </small>
                        <span
                          className={balance < 0 ? "intel-low" : "intel-ok"}
                        >
                          {number(Math.abs(balance))}{" "}
                          {balance < 0 ? "needed" : "spare"}
                        </span>
                      </button>
                    );
                  })}
                  {result.regions.length > 6 && (
                    <p className="intel-caption">
                      First 6 regions by shortfall. Use Region to inspect
                      others.
                    </p>
                  )}
                </section>
              )}
            </div>
            <Planner
              q={q}
              result={result}
              open={open}
              cross={cross}
              toggle={() => allow(!cross)}
            />
          </div>
          <div className="row wrap intel-bottom">
            <small>
              Revision {result.watermark} · {number(result.summary.stock)}{" "}
              cartons · {number(result.summary.spare)} above target
            </small>
            <small>Planning target only. No demand forecast.</small>
          </div>
        </>
      )}
    </div>
  );
}
