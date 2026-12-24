import { DocumentBlock, type Block } from "./blocks";
import { HtmlExport } from "./export";
import { useState, useRef, useEffect, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { type Item, type Dataset, api, number } from "./api";
import { type ToolProps, Operation, type Entry } from "./tools";

type Scene = {
  layout?: "map" | "metric" | "split";
  bounds?: number[];
  style?: string;
  id: string;
  record: Item;
  text: string;
  time: string;
};
type Option = {
  previous?: string;
  version?: number;
  currency: string;
  days: number;
  id: string;
  name: string;
  cost: string;
  assumptions: string;
  revision: number;
  reviewer?: string;
  method?: string;
  baseline: number;
};
type Body = {
  notes?: Record<string, string>;
  severity?: string;
  archived_at?: string;
  blocks?: Block[];
  attachment?: string;
  preview?: { kind: string; title: string; revision: number; summary: string };
  source?: string;
  source_revision?: number;
  text?: string;
  snapshot?: Item;
  base_text?: string;
  parent?: string;
  stream?: string;
  region?: string;
  state?: string;
  status?: string;
  recipient?: string;
  assignment?: string;
  priority?: string;
  minimum?: number;
  trigger?: string;
  scenes: Scene[];
  active: number;
  options: Option[];
  decisions: { option: string; rationale: string; at: string }[];
  archived?: boolean;
  reviews: { deviations?: string; outcome: string; at: string }[];
  review_due?: string;
};
type RecordEntry = Entry<Body> & { kind: string };
type Context = ToolProps & {
  objects: Item[];
  all: RecordEntry[];
  edit: boolean;
};
type Detail = Context & { item: RecordEntry };
export const sections: Record<string, string> = {
  watch: "Inbox",
  message: "Discussion",
  dossier: "Documents",
  deck: "Slides",
  case: "Cases",
};
function Reference({
  objects,
  name = "source",
  all = false,
}: {
  objects: Item[];
  name?: string;
  all?: boolean;
}) {
  return (
    <label>
      Source record
      <select required name={name}>
        {objects
          .filter((o) => all || o.kind === "warehouse")
          .map((o) => (
            <option key={o.id} value={o.id}>
              {o.code} · {o.name}
            </option>
          ))}
      </select>
    </label>
  );
}
function Change({
  ctx,
  op,
  label,
  children,
  fields = {},
}: {
  ctx: Detail;
  op: string;
  label: string;
  children?: ReactNode;
  fields?: Record<string, string>;
}) {
  if (!ctx.edit) return null;
  return (
    <Operation
      path={"studio/" + ctx.item.id}
      revision={ctx.revision}
      refresh={ctx.refresh}
      submit={label}
      prepare={(f) => ({ ...f, ...fields, operation: op })}
    >
      {children}
    </Operation>
  );
}
function History({ entry, ctx }: { entry: RecordEntry; ctx: Detail }) {
  const [opened, toggle] = useState(false);
  const { data, error } = useQuery({
    queryKey: ["versions", entry.id],
    enabled: opened,
    queryFn: () => api<RecordEntry[]>("studio/" + entry.stream_id + "/history"),
  });
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>History · revision {entry.revision}</summary>
      {error && <p>{error.message}</p>}
      {data?.map((v) => (
        <div key={v.id}>
          <b>
            v{v.revision} · {new Date(v.created_at).toLocaleString()}
          </b>
          <p>
            {v.body.text || v.body.status} {v.body.state}
          </p>
          {["deck", "dossier"].includes(entry.kind) &&
            entry.revision > v.revision && (
              <Change
                ctx={ctx}
                op="restore"
                fields={{ version: v.id }}
                label={"Restore v" + v.revision + " as draft"}
              />
            )}
          {v.body.scenes?.map((s) => (
            <p key={s.id}>
              {s.text} · {s.record.code}, {s.record.cartons} cartons
            </p>
          ))}
        </div>
      ))}
    </details>
  );
}
function Cases(ctx: Detail) {
  const body = ctx.item.body;
  const current = ctx.objects.find((o) => o.id === body.source);
  const open = !body.archived && body.status === "open";
  const chosen = body.decisions.at(-1);
  const active = body.options.filter(
    (o) => !body.options.some((other) => other.previous === o.id),
  );
  const mismatch =
    new Set(active.map((o) => [o.revision, o.days, o.currency].join("/")))
      .size > 1;
  return (
    <>
      <div className="row wrap">
        <b>{body.archived ? "Archived" : body.status}</b> ·{" "}
        {body.severity || "normal"} priority · {current?.cartons} cartons{" "}
        {body.review_due && (
          <span className="warn">Review due {body.review_due}</span>
        )}
      </div>
      <div className="workgrid">
        {mismatch && (
          <p className="warn">
            Different baselines, time horizons or currencies. Decisions compare
            only options with matching inputs.
          </p>
        )}
        {active.map((o) => (
          <section key={o.id} className="card pad flow">
            <h3>
              {o.name} · {o.currency} {o.cost} / {o.days} days
            </h3>
            <small>
              Option v{o.version || 1} · {o.baseline} cartons · source v
              {o.revision}
            </small>
            {o.assumptions}
            {o.revision !== current?.revision ? (
              <p className="warn">Stale input. Add a revised option.</p>
            ) : o.reviewer ? (
              <p>Validated · {o.method}</p>
            ) : (
              open &&
              ctx.edit && (
                <Change
                  ctx={ctx}
                  op="validate"
                  label="Validate"
                  fields={{ option: o.id }}
                >
                  <label>
                    Assessment method
                    <input required name="method" />
                  </label>
                </Change>
              )
            )}
            {chosen?.option === o.id ? (
              <b>Current decision</b>
            ) : (
              open &&
              o.reviewer &&
              ctx.account.role === "publisher" &&
              o.revision === current?.revision && (
                <Change
                  ctx={ctx}
                  op="select"
                  label="Select option"
                  fields={{ option: o.id }}
                >
                  <label>
                    Rationale
                    <input required name="rationale" />
                  </label>
                </Change>
              )
            )}
          </section>
        ))}
      </div>
      {open && ctx.edit && (
        <details>
          <summary>New or revised option</summary>
          <Change ctx={ctx} op="option" label="Add option">
            <label>
              Revises
              <select name="previous">
                <option value="">New option</option>
                {active.map((o) => (
                  <option value={o.id} key={o.id}>
                    {o.name} · v{o.version || 1}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Option name
              <input name="name" required />
            </label>
            <label>
              Currency
              <select name="currency">
                {["USD", "INR", "EUR", "GBP"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Horizon in days
              <input
                name="days"
                defaultValue="7"
                type="number"
                required
                min={1}
                max={365}
              />
            </label>
            <label>
              Total cost
              <input name="cost" type="number" min="0" step=".01" required />
            </label>
            <label>
              Assumptions
              <input name="assumptions" required />
            </label>
          </Change>
        </details>
      )}
      {body.options.length > active.length && (
        <details>
          <summary>Previous option revisions</summary>
          {body.options
            .filter((o) => !active.includes(o))
            .map((o) => (
              <p key={o.id}>
                {o.name} · v{o.version || 1} · {o.currency} {o.cost} / {o.days}{" "}
                days · {o.assumptions} · {o.method || "Unvalidated"}
              </p>
            ))}
        </details>
      )}
      {body.decisions.map((d) => (
        <p key={d.at}>
          {new Date(d.at).toLocaleString()} ·{" "}
          {body.options.find((o) => o.id === d.option)?.name} · {d.rationale}
        </p>
      ))}
      {body.reviews.map((r) => (
        <p key={r.at}>
          Reviewed · {r.outcome} {r.deviations && " · " + r.deviations}
        </p>
      ))}
      {body.review_due && (
        <Change ctx={ctx} op="review" label="Complete review">
          <label>
            Deviations from plan
            <input name="deviations" />
          </label>
          <label>
            Observed results
            <input name="outcome" required />
          </label>
        </Change>
      )}
      <div className="row wrap">
        {open && chosen && (
          <Change ctx={ctx} op="resolve" label="Resolve case" />
        )}
        {!open && !body.archived && (
          <Change ctx={ctx} op="archive" label="Archive" />
        )}
        {!open && <Change ctx={ctx} op="reopen" label="Reopen" />}
      </div>
    </>
  );
}
function FrozenMap({ scene, detach }: { scene: Scene; detach: () => void }) {
  const [pan, setPan] = useState(0);
  function move(next: number) {
    detach();
    setPan(next);
  }
  if (!scene.record.point) return null;
  if (!scene.bounds || scene.style !== "schematic-v1")
    return <p>Captured map style unavailable</p>;
  const [west, south, east, north] = scene.bounds;
  const [lon, lat] = scene.record.point;
  if (lon < west || lon > east || lat < south || lat > north)
    return <p>Outside captured extent</p>;
  return (
    <>
      <svg
        viewBox={pan + " 0 300 150"}
        role="img"
        aria-label={
          "Pinned location " + scene.record.code + " at " + lon + ", " + lat
        }
        width="100%"
      >
        <rect x="-50" width="400" height="150" fill="#e5ede8" />
        {Array.from({ length: 14 }, (_, i) => (
          <path
            key={i}
            d={i % 2 ? "M-20 " + 11 * i + "h340" : "M" + i * 23 + " 0l-20 150"}
            stroke="white"
            strokeWidth="2"
          />
        ))}
        <path
          d="M-20 63L100 70L170 95L320 110"
          stroke="#92cdda"
          strokeWidth="8"
          fill="none"
        />
        <circle
          cx={(300 * (lon - west)) / (east - west)}
          cy={(150 * (north - lat)) / (north - south)}
          r={6}
          fill="#1357b3"
          stroke="white"
          strokeWidth={2}
        />
      </svg>
      <div className="row wrap">
        <button onClick={() => move(Math.max(pan - 10, -40))}>Pan west</button>
        <button onClick={() => move(0)}>Center</button>
        <button onClick={() => move(Math.min(pan + 10, 40))}>Pan east</button>
      </div>
    </>
  );
}

function SceneCard({ scene, detach }: { scene: Scene; detach: () => void }) {
  return (
    <div className={"scene scene-" + (scene.layout || "map")}>
      <small>FROZEN · {new Date(scene.time).toLocaleString()}</small>
      <h2>{scene.text}</h2>
      {scene.layout !== "metric" && (
        <div className="scene-map">
          <FrozenMap scene={scene} key={scene.id} detach={detach} />
        </div>
      )}
      <div className="scene-stat">
        <strong>
          {scene.record.code} · {number(scene.record.cartons)} cartons
        </strong>
        <p>
          {scene.record.name} · {scene.record.point?.join(", ") || "Unplotted"}{" "}
          · v{scene.record.revision}
        </p>
      </div>
    </div>
  );
}

function Audience({ ctx }: { ctx: Detail }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [open, show] = useState(false);
  const [slide, select] = useState(0);
  const { item, account } = ctx;
  const { scenes, snapshot, blocks } = item.body;
  const scene = scenes[slide];
  const check = useQuery({
    queryKey: [
      "audience",
      account.workspace,
      account.epoch,
      item.id,
      ctx.revision,
    ],
    queryFn: () =>
      api<{ ready: boolean; sources: number; changed: number }>(
        "studio/" + item.id + "/audience",
      ),
    enabled: open,
    gcTime: 0,
  });
  return (
    <>
      <button
        onClick={() => {
          select(0);
          show(true);
          modal.current?.showModal();
        }}
      >
        Preview as reader
      </button>
      <dialog
        className="briefing-stage"
        ref={modal}
        aria-label="Workspace reader preview"
        onClose={() => show(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" && slide + 1 < scenes.length)
            select(slide + 1);
          if (e.key === "ArrowLeft" && slide > 0) select(slide - 1);
        }}
      >
        <div className="row wrap">
          <b>WORKSPACE READER · PREVIEW</b>
          <button onClick={() => modal.current?.close()}>Close preview</button>
        </div>
        {open &&
          (check.isFetching ? (
            <p role="status">Checking source access…</p>
          ) : check.error ? (
            <p role="alert">{check.error.message}</p>
          ) : !check.data?.ready ? (
            <p role="alert">
              A source is unavailable to readers. Prepare a new revision with
              shareable sources before publication.
            </p>
          ) : (
            <>
              <p>
                {check.data.sources} shareable{" "}
                {check.data.sources === 1 ? "source" : "sources"} · Revision{" "}
                {item.revision}
              </p>
              {check.data.changed > 0 && (
                <p className="warn">
                  Source data has changed. This preview uses the frozen values.
                </p>
              )}
              <h2>{item.title}</h2>
              <p className="prose">{item.body.text}</p>
              {snapshot && (
                <p>
                  {snapshot.code} · v{snapshot.revision} ·{" "}
                  {number(snapshot.cartons)} cartons
                </p>
              )}
              {blocks?.map((block) => (
                <DocumentBlock
                  key={block.id}
                  block={block}
                  stream={item.stream_id}
                  editable={false}
                  refresh={ctx.refresh}
                />
              ))}
              {scene && (
                <>
                  <SceneCard key={scene.id} scene={scene} detach={() => {}} />
                  <footer className="row wrap">
                    <button disabled={!slide} onClick={() => select(slide - 1)}>
                      Previous
                    </button>
                    <span aria-live="polite">
                      Scene {slide + 1} of {scenes.length}
                    </span>
                    <button
                      disabled={slide + 1 === scenes.length}
                      onClick={() => select(slide + 1)}
                    >
                      Next
                    </button>
                  </footer>
                </>
              )}
            </>
          ))}
      </dialog>
    </>
  );
}
function Slides(ctx: Detail) {
  const { scenes, active } = ctx.item.body;
  const [local, detach] = useState<string | undefined>(() => scenes[0]?.id);
  const [resetView, reset] = useState(0);
  const scene = scenes.find((s) => s.id === local) || scenes[active];
  return (
    <>
      {scene && (
        <>
          <SceneCard
            key={scene.id + resetView}
            scene={scene}
            detach={() => detach(scene.id)}
          />
          {ctx.edit && (
            <details key={scene.id} className="personal-note">
              <summary>Private speaker notes</summary>
              <small>
                Only you can see these notes. They stay out of the briefing and
                exports.
              </small>
              {ctx.item.body.notes?.[scene.id] && (
                <p className="prose">{ctx.item.body.notes[scene.id]}</p>
              )}
              <Change
                ctx={ctx}
                op="speaker_note"
                label="Save speaker notes"
                fields={{ scene: scene.id }}
              >
                <label>
                  Notes for this scene
                  <textarea
                    key={ctx.item.body.notes?.[scene.id]}
                    name="text"
                    rows={3}
                    required
                    maxLength={8000}
                    defaultValue={ctx.item.body.notes?.[scene.id]}
                  />
                </label>
              </Change>
            </details>
          )}
          <div className="row wrap">
            <button
              aria-pressed={!local}
              onClick={() => {
                if (local) reset(resetView + 1);
                detach(local ? undefined : scene.id);
              }}
            >
              {local ? "Follow presenter" : "Following presenter · detach"}
            </button>
            {scenes.map((s, i) => (
              <button
                key={s.id}
                aria-label={"View scene " + (i + 1)}
                onClick={() => detach(s.id)}
              >
                {i + 1}
              </button>
            ))}
            <Change
              ctx={ctx}
              op="present"
              label="Present this scene"
              fields={{ scene: scene.id }}
            />
            <Change
              ctx={ctx}
              op="move"
              label="Move first"
              fields={{ scene: scene.id }}
            />
          </div>
        </>
      )}
      {ctx.edit && (
        <details>
          <summary>Add scene</summary>
          <Change ctx={ctx} op="slide" label="Pin scene">
            <Reference objects={ctx.objects} name="warehouse" />
            <label>
              Scene layout
              <select name="layout">
                <option value="map">Map with caption</option>
                <option value="metric">Stock figure</option>
                <option value="split">Map beside stock</option>
              </select>
            </label>
            <label>
              Caption
              <input required name="text" />
            </label>
          </Change>
        </details>
      )}
    </>
  );
}
function Document(ctx: Detail) {
  const { item, all } = ctx;
  const [draft, setDraft] = useState<string>();
  const [base, pin] = useState<string>();
  const doc = item.body;
  return (
    <>
      <div className="row wrap">
        <span className="code">{doc.state}</span>
        <small>
          Source · {doc.snapshot?.code} · v{doc.snapshot?.revision} ·{" "}
          {doc.snapshot?.cartons} cartons
        </small>
        {ctx.account.can_export && doc.state === "published" && (
          <HtmlExport workspace={ctx.account.workspace} id={item.id} />
        )}
        {ctx.edit && <Audience ctx={ctx} />}
        <button onClick={() => window.print()}>Print view</button>
      </div>
      <p className="prose">{doc.text}</p>
      {doc.blocks?.map((block) => (
        <DocumentBlock
          key={block.id}
          block={block}
          stream={item.stream_id}
          editable={ctx.edit && doc.state === "draft"}
          refresh={ctx.refresh}
        />
      ))}
      {ctx.edit && item.kind === "dossier" && doc.state === "draft" && (
        <details>
          <summary>Add document block</summary>
          <Change ctx={ctx} op="add_block" label="Insert block">
            <label>
              Block style
              <select name="block_kind">
                {["paragraph", "heading", "list", "citation"].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Block content
              <textarea name="text" required maxLength={8000} rows={4} />
            </label>
            <small>For lists, enter one item per line.</small>
          </Change>
        </details>
      )}
      {item.kind === "deck" && <Slides {...ctx} />}
      {ctx.edit && (
        <>
          <details>
            <summary>Edit or branch</summary>
            <label>
              Text
              <textarea
                rows={6}
                value={draft ?? doc.text}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (!base) pin(item.id);
                }}
              />
            </label>
            {base && base !== item.id ? (
              <>
                <p className="warn">
                  The shared document changed. Compare your unsent text above
                  with the current revision before rebasing.
                </p>
                <button onClick={() => pin(item.id)}>
                  Keep my draft on this revision
                </button>
              </>
            ) : (
              <div className="row wrap">
                {["edit", "branch"].map((op) => (
                  <Operation
                    key={op}
                    path={"studio/" + item.id}
                    revision={ctx.revision}
                    refresh={ctx.refresh}
                    prepare={() => ({ operation: op, text: draft ?? doc.text })}
                    done={() => {
                      setDraft(undefined);
                      pin(undefined);
                    }}
                    submit={
                      op === "edit" ? "Save revision" : "Save private copy"
                    }
                  />
                ))}
              </div>
            )}
          </details>
          {all
            .filter(
              (v) => v.kind === "branch" && v.body.stream === item.stream_id,
            )
            .map((b) => (
              <details key={b.id}>
                <summary>
                  Private draft · {new Date(b.created_at).toLocaleString()}
                </summary>
                <div className="workgrid">
                  <section>
                    <h4>Original</h4>
                    <p className="prose">
                      {b.body.base_text ?? "See revision history"}
                    </p>
                  </section>
                  <section>
                    <h4>Current</h4>
                    <p className="prose">{doc.text}</p>
                  </section>
                  <section>
                    <h4>Private</h4>
                    <p className="prose">{b.body.text}</p>
                  </section>
                </div>
                {b.body.parent === item.id ? (
                  <Change
                    ctx={ctx}
                    op="merge"
                    label="Merge"
                    fields={{ branch: b.id }}
                  />
                ) : (
                  <div className="flow">
                    <p className="warn">
                      The shared revision changed. Resolve differences in a new
                      private copy.
                    </p>
                    <Change ctx={ctx} op="branch" label="Save compared draft">
                      <label>
                        Resolved text
                        <textarea
                          name="text"
                          rows={5}
                          defaultValue={b.body.text}
                          required
                        />
                      </label>
                    </Change>
                  </div>
                )}
              </details>
            ))}
          {doc.state === "draft" && (
            <Change ctx={ctx} op="submit" label="Request review" />
          )}
          {doc.state === "in_review" &&
            ctx.account.role === "publisher" &&
            item.author_id !== ctx.account.user_id && (
              <Change ctx={ctx} op="publish" label="Approve and publish" />
            )}
          <details>
            <summary>Comment on this revision</summary>
            <Change ctx={ctx} op="comment" label="Add comment">
              <label>
                Section or scene
                <input name="region" required />
              </label>
              <label>
                Comment
                <input name="text" required />
              </label>
            </Change>
          </details>
        </>
      )}
      {all
        .filter((v) => v.kind === "comment" && v.body.stream === item.stream_id)
        .map((c) => (
          <section key={c.id} className="card pad">
            {c.body.region} · {c.body.text}{" "}
            {c.body.parent !== item.id && (
              <>
                <small>Earlier revision · original anchor preserved</small>
                {ctx.edit && c.author_id === ctx.account.user_id && (
                  <Change
                    ctx={ctx}
                    op="reattach"
                    label="Reattach comment"
                    fields={{ comment: c.id }}
                  >
                    <label>
                      New section or scene
                      <input name="region" maxLength={80} required />
                    </label>
                  </Change>
                )}
              </>
            )}
          </section>
        ))}
    </>
  );
}
function AssignAlert({ ctx }: { ctx: Detail }) {
  const people = useQuery({
    queryKey: ["assignees", ctx.account.workspace, ctx.revision],
    queryFn: () => api<{ id: string; label: string }[]>("assignees"),
  });
  if (!people.data?.length) return null;
  return (
    <details>
      <summary>Assign to a colleague</summary>
      <Change ctx={ctx} op="delegate" label="Assign review">
        <label>
          Recipient
          <select required name="recipient">
            {people.data.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <small>
          The recipient gets the record reference and change type after an
          access check. The watch stays private.
        </small>
      </Change>
    </details>
  );
}
function Card(ctx: Detail) {
  const { item, objects } = ctx;
  const source = objects.find((o) => o.id === item.body.source);
  const target = useRef<HTMLElement>(null);
  useEffect(() => {
    if (location.hash === "#publication-" + item.id) target.current?.focus();
  }, [item.id]);
  return (
    <article
      className="card pad flow"
      id={"publication-" + item.id}
      ref={target}
      tabIndex={-1}
    >
      <h2>{item.title}</h2>
      <small>
        {new Date(item.created_at).toLocaleString()} ·{" "}
        {item.author_id === ctx.account.user_id ? "You" : "Workspace member"}
      </small>
      {source && (
        <Link to={"/objects/" + source.id}>
          {source.code} · {source.name} →
        </Link>
      )}
      {item.kind === "case" ? (
        <Cases {...ctx} />
      ) : item.kind === "watch" ? (
        <>
          <b>
            Stock ≥ {item.body.minimum} · {item.body.status} ·{" "}
            {item.body.priority || "normal"} priority
          </b>
          {item.body.status !== "retired" && (
            <div className="row">
              <Change
                ctx={ctx}
                op="state"
                label={item.body.status === "enabled" ? "Pause" : "Resume"}
                fields={{
                  status: item.body.status === "enabled" ? "paused" : "enabled",
                }}
              />
              <Change
                ctx={ctx}
                op="state"
                label="Retire"
                fields={{ status: "retired" }}
              />
            </div>
          )}
        </>
      ) : item.kind === "alert" ? (
        <>
          <p>
            {item.body.priority || "normal"} priority · {item.body.trigger} ·
            source v{item.body.source_revision} · {item.body.status}
          </p>
          {ctx.edit &&
            item.body.status === "unread" &&
            !item.body.assignment && <AssignAlert ctx={ctx} />}
          {item.body.recipient && (
            <small>
              Assigned for review · {item.body.recipient.slice(0, 8)}
            </small>
          )}
          {!item.body.recipient && item.body.status !== "acknowledged" && (
            <div className="row">
              <Change
                ctx={ctx}
                op="state"
                label="Assign to me"
                fields={{ status: "assigned" }}
              />
              <Change
                ctx={ctx}
                op="state"
                label="Acknowledge"
                fields={{ status: "acknowledged" }}
              />
            </div>
          )}
        </>
      ) : item.kind === "message" ? (
        <>
          <p className="prose">{item.body.text}</p>
          {item.body.preview && (
            <details className="card pad">
              <summary>Attachment · {item.body.preview.title}</summary>
              <small>
                {item.body.preview.kind} · v{item.body.preview.revision}
              </small>
              <p className="prose">{item.body.preview.summary}</p>
              <Link
                to={
                  item.body.preview.kind === "report"
                    ? "/documents/" + item.body.attachment
                    : "/tools/" +
                      item.body.preview.kind +
                      "#publication-" +
                      item.body.attachment
                }
              >
                Open attachment
              </Link>
            </details>
          )}
          {item.author_id === ctx.account.user_id && (
            <details>
              <summary>Edit message</summary>
              <Change ctx={ctx} op="edit" label="Save message">
                <textarea
                  name="text"
                  aria-label="Edit message"
                  defaultValue={item.body.text}
                />
              </Change>
            </details>
          )}
        </>
      ) : (
        <Document {...ctx} />
      )}
      <History entry={item} ctx={ctx} />
    </article>
  );
}
export function Studio({ kind, ...props }: ToolProps & { kind: string }) {
  const { account, revision } = props;
  const [filter, setFilter] = useState("");
  const { data, error, refetch } = useQuery({
    queryKey: ["studio", account.workspace, account.epoch, revision],
    placeholderData: (previous) => previous,
    queryFn: () => api<RecordEntry[]>("studio"),
    refetchInterval: 4000,
  });
  const dataset = useQuery({
    queryKey: ["data", account.workspace],
    queryFn: () => api<Dataset>("objects"),
  });
  if (error || !data || !dataset.data)
    return <p>{error?.message || "Opening workspace…"}</p>;
  const ctx = {
    ...props,
    refresh: () => {
      props.refresh();
      refetch();
    },
    objects: dataset.data.objects,
    all: data,
    edit: ["analyst", "publisher"].includes(account.role),
  };
  const list = data
    .filter((d) => d.kind === kind || (kind === "watch" && d.kind === "alert"))
    .filter((d) =>
      filter === "high"
        ? d.body.priority === "high"
        : filter === "active"
          ? !d.body.archived
          : filter === "review"
            ? d.body.review_due
            : filter
              ? d.body.status === filter
              : true,
    );
  return (
    <>
      <h1>{sections[kind]}</h1>
      <div className="studio">
        <section className="flow">
          {kind === "watch" || kind === "case" ? (
            <label>
              Show
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">All</option>
                {kind === "watch" ? (
                  <>
                    <option value="unread">Unread</option>
                    <option value="high">High priority</option>
                    <option value="assigned">Assigned</option>
                  </>
                ) : (
                  <>
                    <option value="active">Active</option>
                    <option value="review">Reviews due</option>
                  </>
                )}
              </select>
            </label>
          ) : null}
          {!list.length && (
            <article className="card pad">
              No matching items in this workspace.
            </article>
          )}
          {list.map((item) => (
            <Card key={item.stream_id} {...ctx} item={item} />
          ))}
        </section>
        {ctx.edit && (
          <section className="card pad flow">
            <h3>{kind === "message" ? "Workspace channel" : "New " + kind}</h3>
            <Operation
              {...ctx}
              path="studio"
              prepare={(f) => ({ ...f, kind })}
              submit={kind === "message" ? "Send to channel" : "Create " + kind}
            >
              {kind === "case" && (
                <label>
                  Severity
                  <select name="severity">
                    <option>normal</option>
                    <option>high</option>
                    <option>critical</option>
                  </select>
                </label>
              )}
              {kind !== "message" && (
                <label>
                  Title
                  <input name="title" required maxLength={90} />
                </label>
              )}
              {kind === "watch" ? (
                <>
                  <label>
                    Minimum cartons
                    <input type="number" min="0" name="minimum" required />
                  </label>
                  <label>
                    Priority
                    <select name="priority">
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                    </select>
                  </label>
                </>
              ) : (
                <Reference objects={ctx.objects} all={kind === "message"} />
              )}
              {kind === "message" && (
                <>
                  <label>
                    Channel
                    <select name="channel">
                      <option>Workspace</option>
                      <option>Dispatch</option>
                      <option>Stock</option>
                    </select>
                  </label>
                  <label>
                    Attach publication
                    <select name="attachment" aria-label="Attach publication">
                      <option value="">No attachment</option>
                      {data
                        .filter(
                          (entry) =>
                            ["deck", "dossier"].includes(entry.kind) &&
                            entry.body.state === "published",
                        )
                        .map((entry) => (
                          <option key={entry.id} value={entry.id}>
                            {entry.title} · v{entry.revision}
                          </option>
                        ))}
                      {dataset.data.reports
                        .filter((r) => !r.pending)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title}
                          </option>
                        ))}
                    </select>
                  </label>
                </>
              )}
              {["message", "deck", "dossier"].includes(kind) && (
                <label>
                  Text
                  <textarea rows={5} name="text" required />
                </label>
              )}
            </Operation>
          </section>
        )}
      </div>
    </>
  );
}
