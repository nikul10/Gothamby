import {
  lazy,
  Suspense,
  useState,
  type ReactNode,
  type CSSProperties,
} from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Droplets,
  ChartNoAxesCombined,
  Presentation,
  Sparkles,
  Bell,
  Network,
  ScanLine,
  ClipboardList,
  Boxes,
  ChevronRight,
  Clock3,
  ClipboardCheck,
  FolderSearch,
  Layers3,
  LockKeyhole,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Wrench,
  Activity,
  Check,
  FileText,
} from "lucide-react";
import { api, type Account, type Portal } from "./api";
import { Modal } from "./panels";
import type { Assignment } from "./actions/model";
import type { Saved as ReadinessDecision } from "./readiness/model";
import { servicePlan } from "./servicePlan";

import { currentTask, deadline, ownerName, type FollowUp } from "./followUp";
import { FollowUpPanel, TaskFields } from "./FollowUpPanel";
const insightViews = {
  Police: {
    name: "Desk timing",
    View: lazy(() => import("./insights/DeskTimes")),
  },
  CID: {
    name: "Custody ledger",
    View: lazy(() => import("./insights/Custody")),
  },
  Defence: {
    name: "Bay planner",
    View: lazy(() => import("./insights/Workshop")),
  },
};
const Relief = lazy(() => import("./relief/Relief"));
const Tracker = lazy(() => import("./actions/Tracker"));
const Studio = lazy(() => import("./briefings/Studio"));
const Planner = lazy(() => import("./readiness/Planner"));
const Handovers = lazy(() => import("./handovers/Handovers"));
const Inbox = lazy(() => import("./alerts/Inbox"));
const Review = lazy(() => import("./review/Review"));
const Copilot = lazy(() => import("./copilot/Copilot"));
const ShiftBrief = lazy(() => import("./ShiftBrief"));
const FieldReview = lazy(() => import("./field/FieldReview"));

export type AgencyName = Exclude<Portal, "Logistics">;
export const profiles = {
  Police: {
    icon: ShieldCheck,
    color: "#76baff",
    heading: "Incident desk",
    description:
      "Log public reports, assign a desk and pass work to the next shift.",
    noun: "incident",
  },
  CID: {
    icon: FolderSearch,
    color: "#bdabff",
    heading: "Case files",
    description:
      "Review case notes, register sealed exhibits and confirm custody transfers.",
    noun: "case file",
  },
  Defence: {
    icon: Layers3,
    color: "#55dbc4",
    heading: "Equipment readiness",
    description:
      "Assess relief equipment, model workshop capacity and track service history.",
    noun: "unit",
  },
  Logistics: {
    icon: Boxes,
    color: "#8dbaf0",
    heading: "Inventory intelligence",
    description: "Explore warehouses, stock levels and supply networks.",
    noun: "record",
  },
};
const tone = (p: Portal) =>
  ({ "--agency": profiles[p].color }) as CSSProperties;
export function ChooseInterface({
  brand,
  choose,
}: {
  brand: ReactNode;
  choose: (p: Portal) => void;
}) {
  return (
    <main className="login gateway">
      <div className="gate-shell">
        <header className="row">
          {brand}
          <small className="row right">
            <LockKeyhole size={14} />
            Training environment
          </small>
        </header>
        <div className="gate-heading">
          <h1>Choose your interface</h1>
          <p>Sign in to the workspace assigned to your team.</p>
        </div>
        <div className="gate-grid">
          {(["Police", "CID", "Defence"] as const).map((p, i) => {
            const { icon: Icon, heading, description } = profiles[p];
            return (
              <button
                key={p}
                aria-label={p}
                className="gate"
                style={tone(p)}
                onClick={() => choose(p)}
              >
                <span className="gate-art" aria-hidden="true">
                  <svg viewBox="0 0 320 140" fill="none" stroke="currentColor">
                    {Array.from({ length: 12 }, (_, n) =>
                      p === "CID" ? (
                        <ellipse
                          key={n}
                          cx="160"
                          cy="70"
                          rx={46 + n * 9}
                          ry={36 + n * 4}
                          transform={"rotate(" + n * 7 + " 160 70)"}
                        />
                      ) : p === "Police" ? (
                        <circle key={n} cx="160" cy="70" r={39 + n * 9} />
                      ) : (
                        <path
                          key={n}
                          d={
                            "M" +
                            (120 - n * 9) +
                            " 70l" +
                            (40 + n * 9) +
                            " -" +
                            (32 + n * 5) +
                            " " +
                            (40 + n * 9) +
                            " " +
                            (32 + n * 5) +
                            " -" +
                            (40 + n * 9) +
                            " " +
                            (32 + n * 5) +
                            "Z"
                          }
                        />
                      ),
                    )}
                  </svg>
                  <span>
                    <Icon size={37} strokeWidth={1.65} />
                  </span>
                </span>
                <span className="gate-name">
                  {p}
                  <ArrowRight size={21} />
                </span>
                <b>{heading}</b>
                <span className="gate-desc">{description}</span>
                <span className="gate-base">
                  0{i + 1} / {p.toUpperCase()}
                </span>
              </button>
            );
          })}
        </div>
        <footer className="row wrap">
          <small>Use fictional data only</small>
          <button aria-label="Logistics" onClick={() => choose("Logistics")}>
            <Boxes size={17} />
            Logistics <ChevronRight size={15} />
          </button>
        </footer>
      </div>
    </main>
  );
}
type Exhibit = {
  seal: string;
  description: string;
  holder: string;
  pending?: string;
};
type MediaCue = { time_ms: number; source: string; tag: string };
export type Entry = {
  id: string;
  stream_id: string;
  title: string;
  revision: number;
  created_at: string;
  body: {
    state: string;
    action: string;
    by: string;
    note: string;
    desk?: string;
    category?: string;
    priority?: string;
    family?: string;
    hours?: number;
    exhibits?: Exhibit[];
    last_seal?: string;
    media?: MediaCue;
    follow_up?: FollowUp;
  };
};
export type Book = {
  items: Entry[];
  member: string;
  owners: { id: string; label: string }[];
  partial: boolean;
  desks: string[];
  categories: string[];
  families: string[];
  custodians: { id: string; label: string }[];
  watermark: number;
};
type Edit = { action: string; row?: Entry; seal?: string; watermark: number };
export type Launch = (action: string, row?: Entry, seal?: string) => void;
type Select = (row: Entry) => void;
const ref = (r: Entry) => r.stream_id.slice(0, 8).toUpperCase();
const stamp = (r: Entry) =>
  new Date(r.created_at).toISOString().slice(0, 16).replace("T", " ") + " UTC";
const exhibits = (r: Entry) => r.body.exhibits || [];
function Metrics({ items }: { items: [string, number | string][] }) {
  return (
    <div className="agency-metrics panel">
      {items.map(([title, value]) => (
        <div key={title}>
          <small>{title}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}
function Police({ rows, pick }: { rows: Entry[]; pick: Select }) {
  const [urgent, only] = useState(false);
  return (
    <>
      <div className="agency-section row wrap">
        <h2>Shift handover</h2>
        <label className="row right">
          <input
            type="checkbox"
            checked={urgent}
            onChange={() => only(!urgent)}
          />
          Urgent only
        </label>
      </div>
      <div className="incident-grid">
        {["New", "Assigned", "Resolved"].map((state) => {
          const group = rows
            .filter(
              (r) =>
                r.body.state === state &&
                (!urgent || r.body.priority === "Urgent"),
            )
            .sort(
              (a, b) =>
                Number(b.body.priority === "Urgent") -
                Number(a.body.priority === "Urgent"),
            );
          return (
            <section key={state} className="incident-lane">
              <h3>
                <i />
                {state} <small className="right">{group.length}</small>
              </h3>
              {!group.length && <p>No matching incidents</p>}
              {group.map((r) => (
                <button
                  className="agency-tile"
                  key={r.id}
                  onClick={() => pick(r)}
                >
                  <span className="row">
                    <small>INC · {ref(r)}</small>
                    <span className={"right tag " + r.body.priority}>
                      {r.body.priority}
                    </span>
                  </span>
                  <b>{r.title}</b>
                  <small>{r.body.category}</small>
                  <span className="row tile-foot">
                    <ClipboardCheck size={15} />
                    {r.body.desk}
                    <ChevronRight className="right" size={15} />
                  </span>
                </button>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}
function Cases({
  rows,
  pick,
  book,
}: {
  rows: Entry[];
  pick: Select;
  book: Book;
}) {
  const [filter, set] = useState("All files");
  const waiting = rows.filter((r) => exhibits(r).some((e) => e.pending));
  const visible = rows.filter(
    (r) =>
      filter === "All files" ||
      (filter === "Transfers" && waiting.includes(r)) ||
      r.body.state === filter,
  );
  return (
    <div className="agency-split">
      <section className="panel">
        <div className="sectionbar">
          <FolderSearch />
          <h2>File register</h2>
          <select
            aria-label="File status"
            className="right"
            value={filter}
            onChange={(e) => set(e.target.value)}
          >
            {["All files", "Open", "Transfers", "Closed"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        {!visible.length && <p className="pad">No matching files</p>}
        {visible.map((r) => (
          <button className="file-line" onClick={() => pick(r)} key={r.id}>
            <FileText size={20} />
            <span>
              <small>
                CID · {ref(r)} · r{r.revision}
              </small>
              <b>{r.title}</b>
              <small>
                {exhibits(r).length}{" "}
                {exhibits(r).length === 1 ? "exhibit" : "exhibits"} · {stamp(r)}
              </small>
            </span>
            <span className="right tag">{r.body.state}</span>
            <ChevronRight size={16} />
          </button>
        ))}
      </section>
      <section className="panel">
        <div className="sectionbar">
          <LockKeyhole />
          <h2>Custody receipts</h2>
        </div>
        {waiting.length === 0 && <p className="pad">No pending transfers</p>}
        {waiting.map((r) =>
          exhibits(r)
            .filter((e) => e.pending)
            .map((e) => (
              <button
                className="file-line"
                key={r.id + e.seal}
                onClick={() => pick(r)}
              >
                <span>
                  <small>SEAL · {e.seal}</small>
                  <b>{e.description}</b>
                  <small>{r.title}</small>
                  <span className="receipt">
                    {e.pending === book.member
                      ? "Awaiting your receipt"
                      : "Awaiting recipient"}
                  </span>
                </span>
                <ArrowRight size={16} className="right" />
              </button>
            )),
        )}
        <p className="pad">
          Custody changes only after the named recipient confirms receipt.
        </p>
      </section>
    </div>
  );
}
function Defence({
  book,
  rows,
  pick,
}: {
  book: Book;
  rows: Entry[];
  pick: Select;
}) {
  const [budget, set] = useState(12);
  const [priority, prefer] = useState("");
  const [filter, limit] = useState("All units");
  const jobs = book.items
    .filter((r) => r.body.state === "Service")
    .map((r) => ({
      id: r.id,
      title: r.title,
      family: r.body.family!,
      hours: r.body.hours!,
    }));
  const plan = servicePlan(jobs, budget, priority);
  const base = servicePlan(jobs, budget);
  const selected = new Set(plan.selected.map((j) => j.id));
  const ready = book.items.length - jobs.length;
  const list = rows.filter(
    (r) =>
      filter === "All units" ||
      filter === r.body.state ||
      r.body.family === filter,
  );
  return (
    <>
      {!book.partial && (
        <div className="agency-split">
          <section className="panel">
            <div className="sectionbar">
              <Activity />
              <h2>Relief fleet</h2>
              <small className="right">Ready / total</small>
            </div>
            <div className="capacity">
              {book.families.map((f) => {
                const family = book.items.filter((r) => r.body.family === f);
                const existing = family.filter(
                  (r) => r.body.state === "Ready",
                ).length;
                const restored = family.filter((r) =>
                  selected.has(r.id),
                ).length;
                return (
                  <button
                    key={f}
                    onClick={() => limit(f)}
                    aria-pressed={filter === f}
                  >
                    <span className="row">
                      <b>{f}</b>
                      <span className="right">
                        {existing} / {family.length}{" "}
                        <strong>+{restored}</strong>
                      </span>
                    </span>
                    <span className="capacity-track">
                      <i
                        style={{
                          width: (100 * existing) / (family.length || 1) + "%",
                        }}
                      />
                      <i
                        style={{
                          width: (100 * restored) / (family.length || 1) + "%",
                        }}
                      />
                    </span>
                  </button>
                );
              })}
              <div className="row wrap capacity-key">
                <span>Ready now</span>
                <span>After service</span>
                <span>Outstanding</span>
              </div>
            </div>
          </section>
          <section className="panel">
            <div className="sectionbar">
              <Wrench />
              <h2>Workshop simulator</h2>
              <small className="right">What if</small>
            </div>
            <div className="simulator">
              <label>
                Workshop hours · {budget} h
                <input
                  type="range"
                  min={0}
                  max={72}
                  value={budget}
                  onChange={(e) => set(Number(e.target.value))}
                />
              </label>
              <label className="row wrap">
                Priority
                <select
                  aria-label="Service priority"
                  className="right"
                  value={priority}
                  onChange={(e) => prefer(e.target.value)}
                >
                  <option value="">Most units</option>
                  {book.families.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </label>
              <div role="status">
                <strong>
                  {ready} → {ready + selected.size} ready
                </strong>
                <p>
                  {plan.used} of {budget} hours used ·{" "}
                  {base.selected.length - plan.selected.length} fewer repairs
                  than maximum
                </p>
              </div>
              <details>
                <summary>Simulated jobs ({selected.size})</summary>
                {plan.selected.map((j) => (
                  <button
                    key={j.id}
                    onClick={() => pick(book.items.find((r) => r.id === j.id)!)}
                  >
                    {j.title} · {j.hours} h
                  </button>
                ))}
                <p>
                  Shortest jobs first within your preferred family, then across
                  others. One workshop, whole jobs, parts available. No changes
                  are saved.
                </p>
              </details>
            </div>
          </section>
        </div>
      )}
      <div className="row wrap agency-section">
        <h2>Equipment register</h2>
        <select
          className="right"
          aria-label="Equipment filter"
          value={filter}
          onChange={(e) => limit(e.target.value)}
        >
          {["All units", "Ready", "Service", ...book.families].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <div className="fleet-grid">
        {!list.length && <p>No matching equipment</p>}
        {list.map((r) => (
          <button className="agency-tile" key={r.id} onClick={() => pick(r)}>
            <span className="row">
              <small>{r.body.family}</small>
              <span className={"tag right " + r.body.state}>
                {r.body.state}
              </span>
            </span>
            <b>{r.title}</b>
            <small>
              {r.body.hours
                ? r.body.hours +
                  " h service" +
                  (!book.partial && selected.has(r.id)
                    ? " · In simulation"
                    : "")
                : "No service scheduled"}
            </small>
          </button>
        ))}
      </div>
    </>
  );
}
function RecordPanel({
  review,
  replay,
  row,
  portal,
  book,
  close,
  launch,
  canEdit,
  publisher,
  canExport,
}: {
  row: Entry;
  portal: AgencyName;
  book: Book;
  close: () => void;
  launch: Launch;
  canEdit: boolean;
  publisher: boolean;
  canExport: boolean;
  replay: (cue: MediaCue) => void;
  review: (stream: string) => void;
}) {
  const b = row.body;
  const history = useQuery({
    queryKey: ["agency-history", book.member, row.stream_id, row.revision],
    queryFn: () => api<Entry[]>("agency/" + row.stream_id + "/history"),
  });
  const owner = (id: string) =>
    id === book.member
      ? "You"
      : book.custodians.find((c) => c.id === id)?.label || "Unavailable member";
  const action = (name: string, seal?: string) =>
    canEdit && <button onClick={() => launch(name, row, seal)}>{name}</button>;
  return (
    <Modal drawer title={row.title} close={close}>
      <div className="agency-record">
        <p>
          {portal} · {ref(row)} · Revision {row.revision}
        </p>
        <div className="row wrap">
          <span className="tag">{b.state}</span>
          {b.desk || b.family}
          {b.priority && " · " + b.priority}
          {b.hours && " · " + b.hours + " service hours"}
        </div>
        <button onClick={() => review(row.stream_id)}>
          <Network size={16} />
          Explore connections
        </button>
        {portal === "Police" && (
          <div className="row wrap">
            {b.state === "New"
              ? action("Assign")
              : b.state === "Assigned" && (
                  <>
                    {action("Hand over")}
                    {!currentTask(row) && action("Resolve")}
                  </>
                )}
          </div>
        )}
        {portal === "Defence" &&
          action(b.state === "Ready" ? "Schedule service" : "Complete service")}
        {portal === "CID" && (
          <>
            <h3>Exhibits</h3>
            {!exhibits(row).length && <p>No exhibits registered</p>}
            {exhibits(row).map((e) => (
              <section className="pad panel" key={e.seal}>
                <small>Seal · {e.seal}</small>
                <h3>{e.description}</h3>
                <p>Holder · {owner(e.holder)}</p>
                {e.pending && <p>Offered to {owner(e.pending)}</p>}
                {b.state === "Open" && (
                  <div className="row wrap">
                    {e.holder === book.member &&
                      action(
                        e.pending ? "Cancel transfer" : "Offer transfer",
                        e.seal,
                      )}
                    {e.pending === book.member &&
                      action("Accept transfer", e.seal)}
                  </div>
                )}
              </section>
            ))}
            {b.state === "Open" && (
              <div className="row wrap">
                {exhibits(row).length < 50 && action("Register exhibit")}
                {publisher &&
                  !currentTask(row) &&
                  !exhibits(row).some((e) => e.pending) &&
                  action("Close file")}
              </div>
            )}
          </>
        )}
        <FollowUpPanel
          row={row}
          book={book}
          launch={launch}
          publisher={publisher}
          canEdit={canEdit}
          canExport={canExport}
        />
        <h3>
          <Clock3 size={16} />
          Record history
        </h3>
        {history.error && <p role="alert">History unavailable</p>}
        {history.data?.map((v) => (
          <article key={v.id}>
            <b>
              {v.body.action}
              {v.body.last_seal && " · " + v.body.last_seal}
              {v.body.desk && " · " + v.body.desk}
              {v.body.hours && " · " + v.body.hours + " h"}
            </b>
            {v.body.media && (
              <p style={{ overflowWrap: "anywhere" }}>
                {v.body.media.tag} · {(v.body.media.time_ms / 1000).toFixed(3)}{" "}
                s ·{" "}
                {v.body.media.source === "training-flight-v1"
                  ? "Training flight 01"
                  : "SHA-256 " + v.body.media.source}
              </p>
            )}
            {v.body.follow_up && v.body.action.endsWith("follow-up") && (
              <small>
                {v.body.follow_up.subject} ·{" "}
                {ownerName(v.body.follow_up.owner, book)} ·{" "}
                {deadline(v.body.follow_up.due)}
              </small>
            )}
            <p>{v.body.note}</p>
            {v.body.media && (
              <button onClick={() => replay(v.body.media!)}>
                Replay observation
              </button>
            )}
            <small>
              {stamp(v)} · {v.body.by} · r{v.revision}
            </small>
          </article>
        ))}
        {row.revision > 50 && <small>Latest 50 revisions shown</small>}
      </div>
    </Modal>
  );
}

function EditRecord({
  edit,
  book,
  portal,
  close,
  saved,
}: {
  edit: Edit;
  book: Book;
  portal: AgencyName;
  close: () => void;
  saved: (id: string) => void;
}) {
  const { action, row, seal } = edit;
  const [error, fail] = useState("");
  const [busy, setBusy] = useState(false);
  const [command, changeKey] = useState(() => crypto.randomUUID());
  const options = (label: string, name: string, values: string[]) => (
    <label>
      {label}
      <select name={name} required>
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
  const stale = book.watermark !== edit.watermark;
  return (
    <Modal title={action} close={busy ? () => {} : close}>
      <form
        className="agency-edit"
        onChange={() => changeKey(crypto.randomUUID())}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || stale) return;
          const payload = Object.fromEntries(new FormData(e.currentTarget));
          setBusy(true);
          fail("");
          try {
            const result = await api<{ id: string }>(
              "agency" + (row ? "/" + row.id : ""),
              {
                ...payload,
                due: payload.due
                  ? new Date(String(payload.due)).toISOString()
                  : undefined,
                operation: action,
                seal: seal || payload.seal,
                hours: payload.hours ? Number(payload.hours) : undefined,
              },
              edit.watermark,
              "POST",
              command,
            );
            saved(result.id);
          } catch (e) {
            fail((e as Error).message);
            setBusy(false);
          }
        }}
      >
        <p>
          {row?.title || "Fictional training records only."}{" "}
          {seal && " · Seal " + seal}
        </p>
        {!row && (
          <>
            <label>
              Title
              <input name="title" data-initial-focus required maxLength={100} />
            </label>
            {portal === "Police" && (
              <>
                {options("Category", "category", book.categories)}
                {options("Priority", "priority", ["Routine", "Urgent"])}
              </>
            )}
            {portal === "Defence" &&
              options("Equipment family", "family", book.families)}
          </>
        )}
        {(action === "Assign" || action === "Hand over") &&
          options(
            "Receiving desk",
            "desk",
            book.desks.filter((d) => d !== "Intake" && d !== row?.body.desk),
          )}
        {(action === "Add follow-up" || action === "Reassign follow-up") && (
          <TaskFields book={book} task={row && currentTask(row)} />
        )}
        {action === "Register exhibit" && (
          <>
            <label>
              Seal reference
              <input
                name="seal"
                maxLength={32}
                pattern="[A-Za-z0-9\-]+"
                required
              />
            </label>
            <label>
              Exhibit description
              <input name="description" maxLength={100} required />
            </label>
          </>
        )}
        {action === "Offer transfer" && (
          <label>
            Recipient
            <select name="recipient" required>
              <option value="">Choose a custodian</option>
              {book.custodians
                .filter((c) => c.id !== book.member)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
            </select>
          </label>
        )}
        {action === "Accept transfer" && (
          <label className="row">
            <input type="checkbox" required />I checked the seal and received
            this training exhibit.
          </label>
        )}
        {action === "Schedule service" && (
          <label>
            Service hours
            <input type="number" name="hours" min="1" max="72" required />
          </label>
        )}
        <label>
          Record note
          <textarea name="note" required rows={3} maxLength={500} />
        </label>
        {stale && (
          <p role="alert">
            Records changed. Review your note and reopen this action.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy || stale}>
            <Check size={15} />
            {busy ? "Saving…" : "Save record"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}

export function Agency({
  account,
  portal,
  brand,
}: {
  account: Account;
  portal: AgencyName;
  brand: ReactNode;
}) {
  const p = profiles[portal];
  const [term, search] = useState("");
  const [view, setView] = useState<
    | "register"
    | "brief"
    | "insights"
    | "copilot"
    | "review"
    | "alerts"
    | "handovers"
    | "planner"
    | "studio"
    | "relief"
    | "actions"
  >("register");
  const [stream, focus] = useState("");
  const [seedDecision, seedBriefing] = useState<ReadinessDecision>();
  const [assignment, prepare] = useState<Assignment>();
  const relief = view === "relief" && portal === "Defence";
  const tracking = view === "actions";
  const studio = view === "studio";
  const planning = view === "planner";
  const [briefId, targetBrief] = useState("");
  const handovers = view === "handovers";
  const alerts = view === "alerts";
  const reviewing = view === "review";
  function review(id: string) {
    focus(id);
    pick("");
    setView("review");
    announce("");
  }
  const copilot = view === "copilot";
  const brief = view === "brief";
  const insights = view === "insights";
  const { name: insightName, View } = insightViews[portal];
  const [field, openField] = useState<boolean | MediaCue>(false);
  const [selected, pick] = useState("");
  const [edit, setEdit] = useState<Edit>();
  const [error, fail] = useState("");
  const [notice, announce] = useState("");
  const canEdit = ["analyst", "publisher"].includes(account.role);
  const query = useQuery({
    queryKey: ["agency", account.workspace, account.epoch],
    queryFn: () => api<Book>("agency"),
    refetchInterval: 15000,
    retry: false,
  });
  const book = query.data;
  const rows = book?.items || [];
  const active = rows.find((r) => r.stream_id === selected);
  const visible = rows.filter((r) =>
    [
      r.title,
      ref(r),
      r.body.category,
      r.body.follow_up?.subject,
      r.body.desk,
      r.body.family,
      ...exhibits(r).map((e) => e.seal),
    ]
      .join(" ")
      .toLowerCase()
      .includes(term.trim().toLowerCase()),
  );
  const launch: Launch = (action, row, seal) => {
    announce("");
    setEdit({ action, row, seal, watermark: book!.watermark });
  };
  async function saved(id: string) {
    setEdit(undefined);
    const next = await query.refetch();
    const record = next.data?.items.find((r) => r.id === id);
    pick(record?.stream_id || "");
    announce(
      record ? "Record saved" : "Saved. Refresh to see the latest revision.",
    );
  }
  async function leave(workspace?: string) {
    try {
      if (workspace) await api("workspace-switches", { workspace });
      else await api("session", undefined, undefined, "DELETE");
      location.replace(workspace ? "/home" : "/sign-in");
    } catch (e) {
      fail((e as Error).message);
    }
  }
  const state = (key: string) =>
    rows.filter((r) => r.body.state === key).length;
  const choose: Select = (r) => {
    announce("");
    pick(r.stream_id);
  };
  const seals = rows.flatMap(exhibits);
  const status: [string, number | string][] =
    portal === "Police"
      ? [
          ["New reports", state("New")],
          ["Assigned", state("Assigned")],
          [
            "Urgent open",
            rows.filter(
              (r) =>
                r.body.priority === "Urgent" && r.body.state !== "Resolved",
            ).length,
          ],
          ["Resolved", state("Resolved")],
        ]
      : portal === "CID"
        ? [
            ["Open files", state("Open")],
            ["Exhibits", seals.length],
            ["Pending transfers", seals.filter((e) => e.pending).length],
            ["Closed files", state("Closed")],
          ]
        : [
            [
              "Readiness",
              rows.length
                ? Math.round((state("Ready") / rows.length) * 100) + "%"
                : "—",
            ],
            ["Ready units", state("Ready")],
            ["In service", state("Service")],
            [
              "Workshop backlog",
              rows.reduce((sum, r) => sum + (r.body.hours || 0), 0) + " h",
            ],
          ];
  return (
    <main className="agency-app layout night" style={tone(portal)}>
      <header className="agency-bar row wrap">
        {brand}
        <span className="row agency-mark">
          <p.icon size={19} />
          {portal}
        </span>
        <div className="row right">
          <small>{account.role}</small>
          <select
            aria-label="Workspace"
            value={account.workspace}
            onChange={(e) => leave(e.target.value)}
          >
            {account.workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.portal === "Logistics" ? "Logistics · " : ""}
                {w.name}
              </option>
            ))}
          </select>
          <button
            aria-label="Sign out"
            title="Sign out"
            onClick={() => leave()}
          >
            <LogOut size={16} />
          </button>
        </div>
      </header>
      {field && book && !query.error ? (
        <Suspense fallback={<p className="pad">Opening field review…</p>}>
          <FieldReview
            cue={typeof field === "object" ? field : undefined}
            rows={rows}
            portal={portal}
            canEdit={canEdit}
            watermark={book.watermark}
            refresh={() => query.refetch()}
            back={() => openField(false)}
          />
        </Suspense>
      ) : (
        <div className="agency-page">
          <div className="row wrap agency-head">
            <div>
              <small className="mono">{portal} / Training workspace</small>
              <h1>
                {relief
                  ? "Relief exercise"
                  : tracking
                    ? "Action tracker"
                    : studio
                      ? "Briefing studio"
                      : planning
                        ? "Readiness planner"
                        : handovers
                          ? "Shift handovers"
                          : alerts
                            ? "Alerts"
                            : reviewing
                              ? "Record review"
                              : copilot
                                ? "ATLAS AI Copilot"
                                : brief
                                  ? "Shift brief"
                                  : insights
                                    ? insightName
                                    : p.heading}
              </h1>
            </div>
            <div className="row right wrap">
              <button
                aria-pressed={copilot}
                onClick={() => {
                  setView(copilot ? "register" : "copilot");
                  announce("");
                }}
              >
                <Sparkles size={16} />
                {copilot ? "Back to register" : "AI Copilot"}
              </button>
              <button
                aria-pressed={reviewing}
                onClick={() =>
                  reviewing
                    ? setView("register")
                    : review(book?.items[0]?.stream_id ?? "")
                }
              >
                <Network size={16} />
                {reviewing ? "Back to register" : "Record review"}
              </button>
              <button
                aria-pressed={alerts}
                onClick={() => {
                  setView(alerts ? "register" : "alerts");
                  announce("");
                  pick("");
                }}
              >
                <Bell size={16} />
                {alerts ? "Back to register" : "Alerts"}
              </button>
              <button
                aria-pressed={brief}
                onClick={() => {
                  setView(brief ? "register" : "brief");
                  announce("");
                }}
              >
                <ClipboardList size={16} />
                {brief ? "Back to register" : "Shift brief"}
              </button>
              <button
                aria-pressed={insights}
                onClick={() => {
                  setView(insights ? "register" : "insights");
                  announce("");
                }}
              >
                <ChartNoAxesCombined size={17} />
                {insights ? "Back to register" : insightName}
              </button>
              {portal === "Defence" && (
                <button
                  aria-pressed={relief}
                  onClick={() => {
                    setView(relief ? "register" : "relief");
                    announce("");
                    pick("");
                  }}
                >
                  <Droplets size={16} />
                  {relief ? "Back to register" : "Relief exercise"}
                </button>
              )}
              <button
                aria-label="Refresh records"
                onClick={() => query.refetch()}
              >
                <RefreshCw size={16} />
              </button>
              {book && !query.error && (
                <button
                  onClick={() => {
                    announce("");
                    openField(true);
                  }}
                >
                  <ScanLine size={17} />
                  Field review
                </button>
              )}
              {canEdit && book && !query.error && (
                <button
                  className="agency-primary"
                  onClick={() => launch("New " + p.noun)}
                >
                  <Plus size={16} />
                  New {p.noun}
                </button>
              )}
            </div>
          </div>
          {error && <p role="alert">{error}</p>}
          {notice && <p role="status">{notice}</p>}
          {query.error ? (
            <p role="alert">{query.error.message} Refresh to retry.</p>
          ) : !book ? (
            <p>Opening workspace…</p>
          ) : (
            <>
              {book.partial &&
                !relief &&
                !copilot &&
                !alerts &&
                !handovers &&
                !tracking &&
                !studio &&
                !planning && (
                  <p role="alert">
                    Showing up to 500 records, active follow-ups first. Register
                    and queue counts cover these records only.
                    {brief && " Activity includes the full workspace."}
                    {portal === "Defence" && " Simulation unavailable."}
                  </p>
                )}
              {(alerts ||
                brief ||
                handovers ||
                planning ||
                studio ||
                tracking) && (
                <div className="row wrap agency-handover-nav">
                  <button
                    onClick={() => {
                      targetBrief("");
                      setView(handovers ? "register" : "handovers");
                      pick("");
                      announce("");
                    }}
                  >
                    <ClipboardList size={16} />
                    {handovers ? "Back to register" : "Handovers"}
                  </button>
                  <button
                    onClick={() => {
                      setView(planning ? "register" : "planner");
                      pick("");
                      announce("");
                    }}
                  >
                    <ChartNoAxesCombined size={16} />
                    {planning ? "Back to register" : "Readiness planner"}
                  </button>
                  <button
                    onClick={() => {
                      seedBriefing(undefined);
                      setView(studio ? "register" : "studio");
                      pick("");
                      announce("");
                    }}
                  >
                    <Presentation size={16} />
                    {studio ? "Back to register" : "Briefing studio"}
                  </button>
                  {canEdit && (
                    <button
                      onClick={() => {
                        prepare(undefined);
                        setView(tracking ? "register" : "actions");
                        pick("");
                        announce("");
                      }}
                    >
                      <ClipboardCheck size={16} />
                      {tracking ? "Back to register" : "Action tracker"}
                    </button>
                  )}
                </div>
              )}
              {relief ? (
                <Suspense fallback={<p>Opening exercise…</p>}>
                  <Relief
                    book={book}
                    canEdit={canEdit}
                    canExport={account.can_export}
                    pick={choose}
                    review={review}
                    refresh={() => void query.refetch()}
                  />
                </Suspense>
              ) : tracking && canEdit ? (
                <Suspense fallback={<p>Opening action tracker…</p>}>
                  <Tracker
                    book={book}
                    initial={assignment}
                    publisher={account.role === "publisher"}
                    portal={portal}
                    refresh={() => void query.refetch()}
                    studio={() => {
                      seedBriefing(undefined);
                      setView("studio");
                    }}
                  />
                </Suspense>
              ) : studio ? (
                <Suspense fallback={<p>Opening briefing studio…</p>}>
                  <Studio
                    assign={(item) => {
                      prepare(item);
                      setView("actions");
                      window.scrollTo(0, 0);
                    }}
                    initial={seedDecision}
                    book={book}
                    canEdit={canEdit}
                    publisher={account.role === "publisher"}
                    canExport={account.can_export}
                    refresh={() => void query.refetch()}
                    portal={portal}
                  />
                </Suspense>
              ) : planning ? (
                <Suspense fallback={<p>Opening planner…</p>}>
                  <Planner
                    createBriefing={(entry) => {
                      seedBriefing(entry);
                      setView("studio");
                      window.scrollTo(0, 0);
                    }}
                    book={book}
                    portal={portal}
                    canEdit={canEdit}
                    canExport={account.can_export}
                    pick={choose}
                    review={review}
                    handover={(id) => {
                      targetBrief(id);
                      setView("handovers");
                    }}
                    refresh={() => void query.refetch()}
                  />
                </Suspense>
              ) : handovers ? (
                <Suspense fallback={<p>Loading handovers…</p>}>
                  <Handovers
                    initialId={briefId}
                    book={book}
                    portal={portal}
                    canEdit={canEdit}
                    canExport={account.can_export}
                    review={review}
                    pick={choose}
                    refresh={() => void query.refetch()}
                  />
                </Suspense>
              ) : alerts ? (
                <Suspense fallback={<p>Opening alerts…</p>}>
                  <Inbox
                    book={book}
                    role={account.role}
                    portal={portal}
                    canExport={account.can_export}
                    pick={choose}
                    review={review}
                    refresh={() => void query.refetch()}
                  />
                </Suspense>
              ) : reviewing ? (
                <Suspense fallback={<p>Opening record review…</p>}>
                  <Review
                    book={book}
                    portal={portal}
                    canEdit={canEdit}
                    canExport={account.can_export}
                    pick={choose}
                    stream={stream}
                    focus={focus}
                    refresh={() => void query.refetch()}
                  />
                </Suspense>
              ) : copilot ? (
                <Suspense fallback={<p>Opening Copilot…</p>}>
                  <Copilot
                    review={review}
                    canExport={account.can_export}
                    book={book}
                    canEdit={canEdit}
                    pick={choose}
                    portal={portal}
                    refresh={() => void query.refetch()}
                  />
                </Suspense>
              ) : insights ? (
                <Suspense fallback={<p>Opening {insightName}…</p>}>
                  <View book={book} pick={choose} />
                </Suspense>
              ) : brief ? (
                <Suspense fallback={<p>Loading shift brief…</p>}>
                  <ShiftBrief
                    book={book}
                    portal={portal}
                    pick={choose}
                    canEdit={canEdit}
                    launch={launch}
                  />
                </Suspense>
              ) : (
                <>
                  <Metrics items={status} />
                  <div className="row wrap agency-tools">
                    <label className="row">
                      <Search size={16} />
                      <input
                        aria-label="Search register"
                        placeholder={
                          portal === "CID"
                            ? "Search title, file ID or seal"
                            : "Search " + p.noun + "s"
                        }
                        value={term}
                        onChange={(e) => search(e.target.value)}
                      />
                    </label>
                    <small className="right">
                      {visible.length} of {rows.length} records · r
                      {book.watermark}
                      {!canEdit ? " · Read only" : ""}
                    </small>
                  </div>
                  {portal === "Police" ? (
                    <Police rows={visible} pick={choose} />
                  ) : portal === "CID" ? (
                    <Cases rows={visible} pick={choose} book={book} />
                  ) : (
                    <Defence rows={visible} pick={choose} book={book} />
                  )}
                </>
              )}
              {edit ? (
                <EditRecord
                  edit={edit}
                  book={book}
                  portal={portal}
                  close={() => setEdit(undefined)}
                  saved={saved}
                />
              ) : (
                active && (
                  <RecordPanel
                    review={review}
                    replay={openField}
                    row={active}
                    book={book}
                    portal={portal}
                    launch={launch}
                    canEdit={canEdit}
                    publisher={account.role === "publisher"}
                    canExport={account.can_export}
                    close={() => pick("")}
                  />
                )
              )}
              <small className="agency-disclaimer">
                Fictional data · {portal} training tenant · Register refreshes
                every 15 seconds
                {brief && " · Activity refreshes every minute"}
              </small>
            </>
          )}
        </div>
      )}
    </main>
  );
}
