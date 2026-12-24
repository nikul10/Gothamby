import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowRight, GitBranch } from "lucide-react";
import { api, type Item } from "./api";
import type { ToolProps } from "./tools";

type Step = {
  key: string;
  from: string;
  to: string;
  link: string;
  direction: "in" | "out";
};
type Criteria = { steps: string[]; code: string };
type Pattern = { id: string; title: string; body: Criteria };
type Result = {
  partial: boolean;
  stages: { step: Step; partial: boolean; count: number; rows: Item[] }[];
};

export function Patterns({ account, revision, refresh }: ToolProps) {
  const [opened, show] = useState(false);
  const [form, change] = useState<Criteria>({ code: "", steps: [""] });
  const [request, run] = useState<Criteria>();
  const [name, label] = useState("");
  const [status, notify] = useState("");
  const [saving, busy] = useState(false);
  const library = useQuery({
    queryKey: ["patterns", account.workspace, account.epoch, revision],
    queryFn: () => api<{ options: Step[]; patterns: Pattern[] }>("patterns"),
    enabled: opened,
  });
  const options = library.data?.options ?? [];
  const result = useQuery({
    queryKey: [
      "traversal",
      account.workspace,
      account.epoch,
      revision,
      request,
    ],
    queryFn: () => api<Result>("patterns/run", request),
    enabled: opened && !!request,
  });
  function modify(next: Criteria) {
    run(undefined);
    notify("");
    change(next);
  }
  async function save() {
    busy(true);
    try {
      await api("patterns", { ...form, title: name }, revision);
      label("");
      notify("Private pattern saved");
      refresh();
    } catch (e) {
      notify((e as Error).message);
    } finally {
      busy(false);
    }
  }
  return (
    <details
      className="card pad pattern"
      onToggle={(e) => show(e.currentTarget.open)}
    >
      <summary>Relationship patterns</summary>
      <p>
        Follow up to three links in either direction. Each step counts distinct
        records you can access. Saved patterns run against current data.
      </p>
      {library.error && <p role="alert">{library.error.message}</p>}
      {!!library.data?.patterns.length && (
        <div className="row wrap">
          {library.data.patterns.map((p) => (
            <button
              key={p.id}
              onClick={() => {
                const criteria = {
                  code: p.body.code || "",
                  steps: p.body.steps,
                };
                modify(criteria);
                run(criteria);
              }}
            >
              <GitBranch size={14} />
              {p.title}
            </button>
          ))}
        </div>
      )}
      <form
        className="flow"
        onSubmit={(e) => {
          e.preventDefault();
          run(form);
        }}
      >
        <div className="row wrap">
          <label>
            Starting code
            <input
              placeholder="All starting records"
              value={form.code}
              maxLength={120}
              onChange={(e) => modify({ ...form, code: e.target.value })}
            />
          </label>
          {form.steps.map((key, i) => {
            const previous = options.find((o) => o.key === form.steps[i - 1]);
            return (
              <label key={i}>
                Link {i + 1}
                <select
                  aria-label={"Link " + (i + 1)}
                  value={key}
                  required
                  onChange={(e) =>
                    modify({
                      ...form,
                      steps: [...form.steps.slice(0, i), e.target.value],
                    })
                  }
                >
                  <option value="">Choose a relationship</option>
                  {options
                    .filter((o) => !previous || o.from === previous.to)
                    .map((o) => (
                      <option value={o.key} key={o.key}>
                        {o.from} {o.direction === "out" ? "→" : "←"} {o.link}{" "}
                        {o.direction === "out" ? "→" : "←"} {o.to}
                      </option>
                    ))}
                </select>
              </label>
            );
          })}
        </div>
        <div className="row wrap">
          {form.steps.length < 3 && (
            <button
              type="button"
              disabled={!form.steps.at(-1)}
              onClick={() => modify({ ...form, steps: [...form.steps, ""] })}
            >
              Add link
            </button>
          )}
          {form.steps.length > 1 && (
            <button
              type="button"
              onClick={() =>
                modify({ ...form, steps: form.steps.slice(0, -1) })
              }
            >
              Remove last link
            </button>
          )}
          <button className="primary">
            Run pattern <ArrowRight size={14} />
          </button>
        </div>
      </form>
      {result.error && <p role="alert">{result.error.message}</p>}
      {request && result.isFetching && <p role="status">Following links…</p>}
      {request && result.data && (
        <>
          {result.data.partial && (
            <p className="warn">
              Partial results. A step exceeded 500 records. Later steps use only
              the first 500.
            </p>
          )}
          <div className="pattern-path">
            {result.data.stages.map(({ step, rows, count, partial }, i) => (
              <section className="pattern-step" key={i}>
                <div className="pattern-head">
                  <span className="step-number">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3>
                    {step.link} {step.direction === "out" ? "→" : "←"} {step.to}
                  </h3>
                  <span className="step-count">
                    {count}
                    {partial ? "+" : ""} distinct
                  </span>
                </div>
                <div className="pattern-links">
                  {rows.map((row) => (
                    <Link
                      key={row.id}
                      state={{ from: "/explore" }}
                      to={"/objects/" + row.id}
                    >
                      <span className="code">{row.code}</span>
                      <span>{row.name}</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </section>
            ))}
          </div>
          {["analyst", "publisher"].includes(account.role) && (
            <div className="row wrap pattern-save">
              <label>
                Pattern name
                <input
                  maxLength={90}
                  value={name}
                  onChange={(e) => label(e.target.value)}
                />
              </label>
              <button disabled={!name.trim() || saving} onClick={save}>
                Save private pattern
              </button>
              {status && <span role="status">{status}</span>}
            </div>
          )}
        </>
      )}
    </details>
  );
}
