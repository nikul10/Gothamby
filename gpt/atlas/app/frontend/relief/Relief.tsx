import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Globe2, Play, SlidersHorizontal, ClipboardCheck } from "lucide-react";
import type { Book, Entry } from "../agency";
import { api } from "../api";
import { ownerName } from "../followUp";
import Citation, { type Ref } from "../copilot/Source";
import {
  endpoint,
  defaults,
  safeguards,
  timeAt,
  type Settings,
  type Result,
  type HistoryItem,
} from "./model";
import StressLab from "./StressLab";
import Projection from "./Projection";
import "../copilot/copilot.css";
import "../review/review.css";
import "./relief.css";

// Some browser time zone lists still expose legacy names. Include current
// spellings when supported, while retaining the system zone verbatim.
const systemZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const aliases = [
  "Asia/Kolkata",
  "Asia/Kathmandu",
  "Europe/Kyiv",
  "Pacific/Chuuk",
].filter((zone) => {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: zone });
    return true;
  } catch {
    return false;
  }
});
const zones = [
  "UTC",
  ...Array.from(
    new Set([
      systemZone,
      ...aliases,
      ...(Intl.supportedValuesOf?.("timeZone") ?? []),
    ]),
  )
    .filter((zone) => zone !== "UTC")
    .sort(),
];
const fields = [
  ["people", "People", 1, 100000],
  ["litres", "L / person / day", 1, 100],
  ["capacity", "Tank capacity (L)", 1, 10000000],
  ["stock", "Starting stock (L)", 0, 10000000],
  ["output", "L / unit / hour", 0, 10000],
  ["bays", "Water repair bays", 0, 6],
  ["delivery", "Delivery (L)", 0, 10000000],
  ["arrival", "Due after (h)", 1, 72],
  ["outage", "Power outage (h)", 0, 72],
  ["delay", "Delivery delay (h)", 0, 72],
] as const;
function SettingsForm({
  settings,
  run,
  change,
  locked,
}: {
  settings: Settings;
  run: (s: Settings) => void;
  change: () => void;
  locked: boolean;
}) {
  const [error, fail] = useState("");
  return (
    <section className="panel rv-panel">
      <header>
        <SlidersHorizontal size={16} />
        <h2>Exercise inputs</h2>
      </header>
      <form
        className="rv-block"
        onChange={() => {
          change();
          fail("");
        }}
        onSubmit={(e) => {
          e.preventDefault();
          const s = Object.fromEntries(
            Array.from(new FormData(e.currentTarget).entries(), ([key, v]) => [
              key,
              Number(v),
            ]),
          ) as Settings;
          if (s.stock > s.capacity) {
            fail("Starting stock exceeds tank capacity.");
            return;
          }
          if (s.stock + (s.buffer ?? 0) > s.capacity) {
            fail("Starting stock plus extra stock exceeds tank capacity.");
            return;
          }
          run(s);
        }}
      >
        <label>
          Duration
          <select disabled={locked} name="hours" defaultValue={settings.hours}>
            {[24, 48, 72].map((v) => (
              <option key={v} value={v}>
                {v} hours
              </option>
            ))}
          </select>
        </label>
        <div className="rc-grid">
          {fields.map(([key, label, min, max]) => (
            <label key={key}>
              {label}
              <input
                required
                disabled={locked}
                name={key}
                type="number"
                min={min}
                max={max}
                step={1}
                defaultValue={settings[key]}
              />
            </label>
          ))}
        </div>
        {(!locked || settings.step !== undefined) && (
          <div className="rv-stack sl-inputs">
            <b>Stress lab safeguards</b>
            <div className="rc-grid">
              <label>
                Backup power (h)
                <input
                  name="backup"
                  type="number"
                  min={0}
                  max={72}
                  required
                  disabled={locked}
                  defaultValue={settings.backup ?? safeguards.backup}
                />
              </label>
              <label>
                Extra stock (L)
                <input
                  name="buffer"
                  type="number"
                  min={0}
                  max={10000000}
                  required
                  disabled={locked}
                  defaultValue={settings.buffer ?? safeguards.buffer}
                />
              </label>
            </div>
            <label>
              Timing step
              <select
                name="step"
                defaultValue={settings.step ?? safeguards.step}
                disabled={locked}
              >
                {[2, 4, 6, 12].map((n) => (
                  <option value={n} key={n}>
                    {n} hours
                  </option>
                ))}
              </select>
            </label>
            <small>
              These safeguards affect only the stress lab comparison.
            </small>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {!locked && (
          <button className="agency-primary">
            <Play size={15} />
            Run comparison
          </button>
        )}
        <small>
          Training assumptions only. Confirm the example values against your
          exercise. Water units share the same assumed output. This model does
          not assess water safety.
        </small>
      </form>
    </section>
  );
}
function Signoff({
  report,
  done,
  blocked,
  note,
  edit,
}: {
  note: string;
  edit: (note: string) => void;
  report: Result;
  done: (id: string) => void;
  blocked: boolean;
}) {
  const [approval, confirm] = useState<{
    token: string;
    key: ReturnType<typeof crypto.randomUUID>;
  }>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const approved = !!approval && approval.token === report.token && !blocked;
  async function submit() {
    if (!approved || !note.trim() || busy) return;
    wait(true);
    fail("");
    try {
      const result = await api<{ id: string }>(
        endpoint,
        { token: approval.token, reviewed: true, note },
        report.snapshot.watermark,
        "POST",
        approval.key,
      );
      done(result.id);
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  return (
    <section className="panel rv-panel">
      <header>
        <ClipboardCheck size={16} />
        <h2>Review exercise</h2>
      </header>
      <div className="rv-block">
        <label>
          Exercise note
          <textarea
            maxLength={800}
            disabled={busy}
            placeholder="Record assumptions and unresolved gaps"
            value={note}
            onChange={(e) => {
              edit(e.target.value);
              confirm(undefined);
            }}
          />
        </label>
        <small>
          Saved exercises are permanent and visible to Defence workspace
          readers.
        </small>
        <label className="row">
          <input
            type="checkbox"
            disabled={busy || blocked}
            checked={approved}
            onChange={(e) =>
              confirm(
                e.target.checked && report.token
                  ? { token: report.token, key: crypto.randomUUID() }
                  : undefined,
              )
            }
          />
          I reviewed both scenarios, the stress lab and the source records.
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy || !approved || !note.trim()} onClick={submit}>
          Save exercise
        </button>
      </div>
    </section>
  );
}
type Props = {
  book: Book;
  pick: (r: Entry) => void;
  review: (stream: string) => void;
  refresh: () => void;
  canEdit: boolean;
  canExport: boolean;
};
export default function Relief({
  book,
  pick,
  review,
  refresh,
  canEdit,
  canExport,
}: Props) {
  const [note, edit] = useState("");
  const [zone, setZone] = useState(systemZone);
  const [active, select] = useState("");
  const [request, run] = useState<{ settings: Settings; sequence: number }>({
    settings: defaults,
    sequence: 0,
  });
  const [lab, showLab] = useState(false);
  const [changed, dirty] = useState(false);
  const [source, inspect] = useState<Ref>();
  const history = useQuery({
    queryKey: ["relief-history", book.member, book.watermark],
    queryFn: () => api<HistoryItem[]>(endpoint),
  });
  const result = useQuery({
    queryKey: ["relief", book.member, active || request.sequence],
    queryFn: () =>
      active
        ? api<Result>(endpoint + "/" + active)
        : api<Result>(endpoint + "/preview", request.settings),
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const report = result.data;
  const stale =
    !active && !!report && report.snapshot.watermark !== book.watermark;
  function view(id: string) {
    select(id);
    dirty(false);
    inspect(undefined);
    if (!id) run({ ...request, sequence: request.sequence + 1 });
  }
  return (
    <div className="rv rv-stack rc">
      <div className="row wrap rc-toolbar">
        <b>Shelter water continuity</b>
        <label className="right">
          <Globe2 size={16} />
          <select
            value={zone}
            aria-label="Display time zone"
            onChange={(e) => setZone(e.target.value)}
          >
            {zones.map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
        </label>
        <select
          aria-label="Exercise history"
          value={active}
          onChange={(e) => view(e.target.value)}
        >
          <option value="">Working exercise</option>
          {active && !history.data?.some((h) => h.id === active) && (
            <option value={active}>Saved exercise</option>
          )}
          {history.data?.map((h) => (
            <option value={h.id} key={h.id}>
              {timeAt(h.created_at, 0, zone)} · {h.id.slice(0, 6)}
            </option>
          ))}
        </select>
        {active && (
          <button onClick={() => view("")}>Return to working exercise</button>
        )}
      </div>
      {history.isError && <p role="alert">{history.error.message}</p>}
      {report?.note && (
        <div className="panel rv-block">
          <b>Saved exercise · {ownerName(report.actor!, book)}</b>
          <p className="rc-note">{report.note}</p>
          <div>
            <button
              onClick={() => {
                edit("");
                run({
                  settings: { ...safeguards, ...report.snapshot.settings },
                  sequence: request.sequence + 1,
                });
                select("");
                dirty(false);
              }}
            >
              Recalculate with current equipment
            </button>
          </div>
        </div>
      )}
      {changed && (
        <p className="rc-warning" role="status">
          Inputs changed. Run comparison to update the displayed figures.
        </p>
      )}
      {stale && (
        <p className="rc-warning" role="status">
          Workspace version changed. Refresh records and run the comparison
          before saving.
        </p>
      )}
      <div className="rc-layout">
        <div className="rv-stack">
          {(!active || report) && (
            <SettingsForm
              key={active || "live"}
              locked={!!active}
              settings={active ? report!.snapshot.settings : request.settings}
              run={(settings) => {
                dirty(false);
                run({ settings, sequence: request.sequence + 1 });
                refresh();
              }}
              change={() => dirty(true)}
            />
          )}
          {canEdit && !active && report?.token && (
            <Signoff
              report={report}
              note={note}
              edit={edit}
              blocked={changed || stale || result.isFetching}
              done={(id) => {
                edit("");
                view(id);
                void history.refetch();
                refresh();
              }}
            />
          )}
        </div>
        <div className="rv-stack">
          {result.isError ? (
            <p role="alert">
              {result.error.message}{" "}
              <button onClick={() => void result.refetch()}>Retry</button>
            </p>
          ) : !report ? (
            <p role="status">Calculating hourly demand…</p>
          ) : (
            <>
              {report.snapshot.stress ? (
                <div className="row wrap rv-tabs">
                  <button aria-pressed={!lab} onClick={() => showLab(false)}>
                    Hourly forecast
                  </button>
                  <button aria-pressed={lab} onClick={() => showLab(true)}>
                    Stress lab · {report.snapshot.stress.length} cases
                  </button>
                </div>
              ) : (
                <small>
                  This saved exercise predates the stress lab. Recalculate to
                  test safeguards with current equipment.
                </small>
              )}
              <p>
                {report.snapshot.settings.hours} hours from{" "}
                {timeAt(report.snapshot.at, 0, zone)} ·{" "}
                {report.snapshot.settings.people.toLocaleString()} people ·{" "}
                {(
                  report.snapshot.settings.people *
                  report.snapshot.settings.litres
                ).toLocaleString()}{" "}
                L per day
              </p>
              {lab && report.snapshot.stress ? (
                <StressLab
                  key={active || request.sequence}
                  snapshot={report.snapshot}
                  grid={report.snapshot.stress}
                  zone={zone}
                />
              ) : (
                <Projection
                  snapshot={report.snapshot}
                  key={active || request.sequence}
                  zone={zone}
                  inspect={(id) => inspect({ id })}
                />
              )}
              <details className="panel rv-block">
                <summary>Model assumptions</summary>
                <p>
                  Demand is constant. The baseline has uninterrupted power and
                  an on-time delivery. In the disruption, production stops for
                  the initial outage and the delivery arrives later. Deliveries
                  enter the tank at the start of the hour. Excess spills before
                  demand is drawn. New production serves demand first, then
                  refills the tank. Later supply cannot undo earlier shortages.
                  Volumes are rounded for display.
                </p>
              </details>
            </>
          )}
        </div>
      </div>
      {source && (
        <Citation
          key={source.id}
          book={book}
          source={source}
          open={inspect}
          close={() => inspect(undefined)}
          pick={pick}
          review={review}
          canExport={canExport}
        />
      )}
    </div>
  );
}
