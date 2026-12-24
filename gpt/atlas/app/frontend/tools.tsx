import { Patterns } from "./patterns";
import { Media, Research } from "./resources";
import { Studio, sections } from "./studio";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api, number, type Account, type Item } from "./api";

export type ToolProps = {
  account: Account;
  revision: number;
  refresh: () => void;
};
export type Entry<T> = {
  id: string;
  stream_id: string;
  revision: number;
  title: string;
  created_at: string;
  author_id: string;
  body: T;
};
type Match = {
  primary: string;
  secondary: string;
  reason: string;
  notes: { text: string }[];
  assigned_to?: string;
};
type Analysis = {
  rows: Item[];
  next_cursor: string;
  shipments: number;
  buckets: {
    label: string;
    sum: number;
    median: number;
    count: number;
    plotted: number;
  }[];
};

export function Operation({
  path,
  revision,
  refresh,
  children,
  submit,
  prepare,
  done,
}: {
  path: string;
  revision: number;
  refresh: () => void;
  children?: ReactNode;
  submit: string;
  prepare?: (fields: Record<string, string>) => unknown;
  done?: (result: { id: string }) => void;
}) {
  const [failure, setFailure] = useState("");
  const [pending, busy] = useState(false);
  const [base, pin] = useState<number>();
  return (
    <form
      className="flow"
      onChange={() => {
        if (base === undefined) pin(revision);
      }}
      onSubmit={async (e) => {
        e.preventDefault();
        busy(true);
        const form = e.currentTarget;
        const fields = Object.fromEntries(new FormData(form)) as Record<
          string,
          string
        >;
        try {
          const result = await api<{ id: string }>(
            path,
            prepare ? prepare(fields) : fields,
            base ?? revision,
          );
          form.reset();
          pin(undefined);
          setFailure("");
          done?.(result);
          refresh();
        } catch (e) {
          setFailure((e as Error).message);
        } finally {
          busy(false);
        }
      }}
    >
      {children}
      {failure && <p role="alert">{failure}</p>}
      {base !== undefined && base !== revision && (
        <p className="warn">
          New data arrived. Review your draft before submitting.{" "}
          <button type="button" onClick={() => pin(revision)}>
            Use current revision
          </button>
        </p>
      )}
      <button
        disabled={pending || (base !== undefined && base !== revision)}
        className="primary"
      >
        {pending ? "Working…" : submit}
      </button>
    </form>
  );
}
function Resolve(props: ToolProps) {
  const { data, error } = useQuery({
    queryKey: ["matches", props.revision],
    queryFn: () =>
      api<{
        members: (Item & { group?: string })[];
        groups: Entry<Match>[];
        candidates: { warehouse_code: string; alias: string }[][];
      }>("resolutions"),
  });
  const [chosen, choose] = useState<string[]>();
  if (!data) return <p>{error?.message || "Loading…"}</p>;
  const { groups, members } = data;
  const ids = chosen ??
    data.candidates[0]?.map((r) => r.warehouse_code) ?? ["", ""];
  const selected = ids.map((code) => members.find((r) => r.code === code));
  return (
    <>
      <h1>Resolve duplicates</h1>
      <p>
        {data.candidates.map((pair) => (
          <button
            key={pair[0].alias}
            onClick={() => choose(pair.map((r) => r.warehouse_code))}
          >
            Review possible aliases {pair[0].alias} and {pair[1].alias}
          </button>
        ))}{" "}
        Both sources remain independent. The first warehouse supplies the
        displayed stock while grouped.
      </p>
      <div className="workgrid">
        {selected.map((row, index) => (
          <section className="card pad flow" key={index}>
            <label>
              {index === 0 ? "Primary record" : "Possible duplicate"}
              <select
                value={ids[index]}
                onChange={(e) =>
                  choose(ids.map((v, i) => (i === index ? e.target.value : v)))
                }
              >
                <option value="">Choose warehouse</option>
                {members.map((m) => (
                  <option key={m.id}>{m.code}</option>
                ))}
              </select>
            </label>
            {row && (
              <>
                <Link to={"/objects/" + row.id}>
                  {row.name} · Source evidence →
                </Link>
                <b>
                  {row.region} · {row.cartons} cartons · v{row.revision}
                </b>
              </>
            )}
          </section>
        ))}
      </div>
      {selected.every(Boolean) && (
        <section className="card pad">
          <Operation
            {...props}
            path="resolutions"
            submit="Record review"
            prepare={(f) => ({
              ...f,
              primary: selected[0]!.id,
              secondary: selected[1]!.id,
            })}
          >
            <label>
              Decision
              <select name="decision">
                <option value="reject">Keep separate</option>
                <option value="approve">Approve grouping</option>
              </select>
            </label>
            <label>
              Review reason
              <input name="reason" required />
            </label>
          </Operation>
        </section>
      )}
      {groups.map((g) => (
        <section key={g.id} className="card pad flow">
          <h3>
            {g.title} · {members.find((m) => m.id === g.body.primary)?.code} and{" "}
            {members.find((m) => m.id === g.body.secondary)?.code}
          </h3>
          <p>
            {g.body.reason} · revision {g.revision}
          </p>
          {g.body.notes.map((n, i) => (
            <p key={i}>{n.text}</p>
          ))}
          {g.body.assigned_to && (
            <p>
              Combined edits assigned to{" "}
              {members.find((m) => m.id === g.body.assigned_to)?.code}
            </p>
          )}
          {g.title === "Approved" && (
            <div className="workgrid">
              <Operation
                {...props}
                path={"resolutions/" + g.id}
                submit="Add group note"
              >
                <label>
                  Combined note
                  <input name="note" required />
                </label>
              </Operation>
              <Operation
                {...props}
                path={"resolutions/" + g.id}
                submit="Split group"
              >
                <label>
                  Restore both records and assign edits to
                  <select name="assignment" required>
                    <option value="">Choose destination</option>
                    {members
                      .filter((m) =>
                        [g.body.primary, g.body.secondary].includes(m.id),
                      )
                      .map((m) => (
                        <option value={m.id} key={m.id}>
                          {m.code} · {m.cartons} cartons
                        </option>
                      ))}
                  </select>
                </label>
              </Operation>
            </div>
          )}
        </section>
      ))}
    </>
  );
}
function Explorer(props: ToolProps) {
  const { revision } = props;
  const [steps, setSteps] = useState<Record<string, string>[]>([{}]);
  const input = steps[steps.length - 1];
  function drill(label: string) {
    const filter: Record<string, string> =
      input.grain && input.grain !== "region"
        ? {
            period: label,
            grain:
              input.grain === "month" && label !== "Unknown" ? "day" : "region",
          }
        : { region: label };
    setSteps([...steps, { ...input, ...filter, cursor: "" }]);
  }
  const { data, error } = useQuery({
    queryKey: ["explore", revision, input],
    queryFn: () => api<Analysis>("queries", input),
  });
  return (
    <>
      <h1>Explore inventory</h1>
      <Patterns {...props} />
      <p>
        Each step refines a live query. Median and total stock are measured in
        cartons.
      </p>
      <section className="card pad flow">
        <form
          key={steps.length}
          className="tools row wrap"
          onSubmit={(e) => {
            e.preventDefault();
            setSteps([
              ...steps,
              Object.fromEntries(new FormData(e.currentTarget)) as Record<
                string,
                string
              >,
            ]);
          }}
        >
          <label>
            Search
            <input name="search" defaultValue={input.search} />
          </label>
          <label>
            Region
            <input name="region" defaultValue={input.region} />
          </label>
          <label>
            Minimum
            <input
              name="minimum"
              type="number"
              min="0"
              defaultValue={input.minimum}
            />
          </label>
          <label>
            Inspection grouping
            <select name="grain" defaultValue={input.grain}>
              <option value="region">Region</option>
              <option value="month">Month</option>
              <option value="day">Date</option>
            </select>
          </label>
          <label>
            Inspection filter
            <input
              name="period"
              placeholder="YYYY-MM, date or Unknown"
              defaultValue={input.period}
            />
          </label>
          <label>
            Map bounds
            <input
              name="bbox"
              placeholder="West,South,East,North"
              defaultValue={input.bbox}
            />
          </label>
          <button className="primary">Apply</button>
        </form>
        <div className="row wrap">
          {steps.map((s, i) => (
            <button
              key={i}
              disabled={i === steps.length - 1}
              onClick={() => setSteps(steps.slice(0, i + 1))}
            >
              {i === 0
                ? "All warehouses"
                : [
                    s.region,
                    s.period,
                    s.minimum && "≥ " + s.minimum,
                    s.search,
                    s.cursor && "Next page",
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Step " + i}
            </button>
          ))}
        </div>
        {error && <p role="alert">{error.message}</p>}
        {data && (
          <>
            <h3>
              {data.shipments} distinct shipments ·{" "}
              {number(data.buckets.reduce((a, b) => a + b.sum, 0))} cartons
            </h3>
            <div className="explore-bars">
              {data.buckets.slice(0, 15).map((b) => (
                <button key={b.label} onClick={() => drill(b.label)}>
                  <span>{b.label}</span>
                  <span>
                    <i
                      style={{
                        width:
                          (100 * b.sum) /
                            Math.max(1, ...data.buckets.map((x) => x.sum)) +
                          "%",
                      }}
                    />
                  </span>
                  <strong>{number(b.sum)}</strong>
                </button>
              ))}
            </div>
            {!data.buckets.length && (
              <p>
                No warehouses match this step. Choose a previous step to broaden
                the search.
              </p>
            )}
            {data.buckets.length > 15 && (
              <small>First 15 groups shown. All groups are listed below.</small>
            )}
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Group</th>
                    <th>Warehouses</th>
                    <th>Mapped</th>
                    <th>Median</th>
                    <th>Total cartons</th>
                  </tr>
                </thead>
                <tbody>
                  {data.buckets.map((b) => (
                    <tr key={b.label}>
                      <td>
                        <button className="link" onClick={() => drill(b.label)}>
                          {b.label}
                        </button>
                      </td>
                      <td>{b.count}</td>
                      <td>{b.plotted}</td>
                      <td>{b.median}</td>
                      <td>
                        <meter
                          aria-label={b.label}
                          min={0}
                          max={Math.max(1, ...data.buckets.map((x) => x.sum))}
                          value={b.sum}
                        />{" "}
                        {number(b.sum)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="row wrap">
              {data.rows.map((r) => (
                <Link className="code" key={r.id} to={"/objects/" + r.id}>
                  {r.code} · {r.cartons}
                </Link>
              ))}
            </div>
            {data.next_cursor && (
              <button
                onClick={() =>
                  setSteps([...steps, { ...input, cursor: data.next_cursor }])
                }
              >
                Next 50
              </button>
            )}
          </>
        )}
      </section>
    </>
  );
}
export function Tools({ tool, ...props }: ToolProps & { tool?: string }) {
  const links: Record<string, string> = {
    explore: "Explore",
    ...sections,
    media: "Media",
    lookup: "Sources",
    ...(props.account.role === "steward" ? { resolve: "Resolve" } : {}),
  };
  const active = tool && links[tool] ? tool : "explore";
  return (
    <>
      <nav className="suite">
        {Object.entries(links).map(([key, label]) => (
          <Link
            key={key}
            className={active === key ? "chosen" : ""}
            to={"/tools/" + key}
          >
            {label}
          </Link>
        ))}
      </nav>
      {active === "media" ? (
        <Media {...props} />
      ) : active === "lookup" ? (
        <Research {...props} />
      ) : sections[active] ? (
        <Studio kind={active} {...props} />
      ) : active === "resolve" ? (
        <Resolve {...props} />
      ) : (
        <Explorer {...props} />
      )}
    </>
  );
}
