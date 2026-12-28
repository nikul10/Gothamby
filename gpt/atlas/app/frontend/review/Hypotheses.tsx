import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Columns3,
  History,
  Scale,
  Plus,
  X,
  ScanSearch,
} from "lucide-react";
import type { AgencyName, Book } from "../agency";
import { api } from "../api";
import { ownerName } from "../followUp";
import { Pages, pageSize, utc } from "../insights/shared";
import {
  reviewPath,
  type ReviewData,
  type TimelineData,
  type Open,
} from "./model";
import {
  blank,
  compare,
  sensitivity,
  complete,
  ratings,
  type Rating,
  type Draft,
  type Evidence,
  type Saved,
} from "./hypotheses";
import "./hypotheses.css";

type Props = {
  data: ReviewData;
  portal: AgencyName;
  book: Book;
  open: Open;
  canEdit: boolean;
  refresh: () => void;
};
type Archive = { items: Saved[]; total: number; page: number };
function Sources({
  data,
  member,
  open,
  rows,
  add,
}: {
  data: ReviewData;
  member: string;
  open: Open;
  rows: Evidence[];
  add: (e: TimelineData["events"][number]) => void;
}) {
  const [page, go] = useState(1);
  const [q, search] = useState("");
  const path =
    reviewPath(data.record.stream_id) +
    "/timeline?" +
    new URLSearchParams({ page: String(page), q });
  const query = useQuery({
    queryKey: ["agency-timeline", member, data.watermark, path],
    queryFn: () => api<TimelineData>(path),
  });
  const feed = query.data;
  return (
    <div className="hx-sources rv-block">
      <form
        className="row wrap"
        onSubmit={(e) => {
          e.preventDefault();
          go(1);
          search(String(new FormData(e.currentTarget).get("q")).trim());
        }}
      >
        <input
          type="search"
          name="q"
          aria-label="Search source history"
          maxLength={120}
          placeholder="Search notes and document text"
        />
        <button>Find sources</button>
      </form>
      <small>
        Choose record revisions or linked documents. Generated reports cannot be
        used as evidence.
      </small>
      {query.isError ? (
        <p role="alert">{query.error.message}</p>
      ) : !feed ? (
        <p>Reading history…</p>
      ) : (
        <>
          {feed.events.length === 0 && <p>No matches in this record.</p>}
          {feed.events.map((r) => {
            const used = rows.some((row) => row.id === r.id);
            return (
              <div className="row wrap hx-source" key={r.id}>
                <button type="button" onClick={() => open(r.id)}>
                  {r.document ? r.title : r.action + " · r" + r.revision}
                  <ArrowUpRight size={14} />
                </button>
                <small>
                  {utc(r.created_at)} · {r.detail.slice(0, 150)}
                </small>
                <button
                  type="button"
                  disabled={
                    used || rows.length >= 12 || r.action === "ATLAS report"
                  }
                  onClick={() => add(r)}
                >
                  {used ? "Added" : "Add source"}
                </button>
              </div>
            );
          })}
          <Pages
            count={feed.total}
            offset={(feed.page - 1) * pageSize}
            set={(n) => go(n / pageSize + 1)}
          />
        </>
      )}
    </div>
  );
}

function Diagnostic({ draft }: { draft: Draft }) {
  const { rows, hypotheses } = draft;
  const n = hypotheses.length;
  const [exclude, set] = useState("");
  const tests = sensitivity(rows, n);
  const trial = tests.find((t) => t.stream === exclude);
  const baseline = compare(rows, n);
  const stats = trial?.outcome ?? baseline;
  return (
    <section className="panel rv-panel">
      <header>
        <Scale size={17} />
        <h2>Contradiction check</h2>
      </header>
      <div className="rv-block">
        <div className="hx-readout" aria-live="polite">
          <span className="mono">
            {trial ? "Without " + trial.labels : "Fewest conflicts"}
          </span>
          <strong>{stats.result}</strong>
          <small>
            {stats.sources} source groups compared · {stats.skipped} rows
            withheld
          </small>
        </div>
        {hypotheses.map((h, i) => (
          <div className="hx-score" key={i}>
            <div>
              <b>H{i + 1}</b> {h || "Untitled"}
            </div>
            <div className="row">
              <div className="hx-track">
                <div
                  style={{
                    width:
                      (100 * stats.conflicts[i]) / Math.max(1, stats.sources) +
                      "%",
                  }}
                />
              </div>
              <small>
                {stats.conflicts[i]} / {stats.sources}
              </small>
            </div>
          </div>
        ))}
        <small>
          Bars count conflicting sources. Revisions of one record count once.
          Unrated or unclear rows are withheld. Fewer conflicts do not establish
          truth or probability.
        </small>
      </div>
      <header>
        <ScanSearch size={17} />
        <h2>Sensitivity test</h2>
      </header>
      <div className="rv-block">
        <p>
          Exclude one source group to check whether the comparison changes. This
          test leaves the saved ratings unchanged.
        </p>
        <button aria-pressed={!trial} onClick={() => set("")}>
          All sources · {baseline.result}
        </button>
        {tests.map((t) => (
          <button
            key={t.stream}
            aria-pressed={t === trial}
            onClick={() => set(t === trial ? "" : t.stream)}
          >
            Without {t.labels} · {t.outcome.result}
            {t.changes && <span className="hx-flag">Changes</span>}
          </button>
        ))}
      </div>
    </section>
  );
}

export default function Hypotheses({
  data,
  portal,
  book,
  open,
  canEdit,
  refresh,
}: Props) {
  const { record, watermark } = data;
  const path = reviewPath(record.stream_id) + "/assessments";
  const [draft, edit] = useState(() => blank(portal, record));
  const [archivePage, go] = useState(1);
  const [snapshot, select] = useState<Saved>();
  const [picker, toggle] = useState(false);
  const [approval, confirm] = useState<{
    version: number;
    key: ReturnType<typeof crypto.randomUUID>;
  }>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [notice, announce] = useState("");
  const archive = useQuery({
    queryKey: ["assessments", book.member, path, watermark, archivePage],
    queryFn: () => api<Archive>(path + "?page=" + archivePage),
  });
  const history = archive.data;
  const current = snapshot?.body ?? draft;
  const { rows, hypotheses } = current;
  const locked = !!snapshot || !canEdit || busy;
  const approved =
    approval?.version === watermark && book.watermark === watermark;
  const pending = compare(rows, hypotheses.length).pending;
  function change(patch: Partial<Draft>) {
    edit({ ...draft, ...patch });
    confirm(undefined);
    fail("");
    announce("");
  }
  function patchRow(index: number, patch: Partial<Evidence>) {
    change({
      rows: rows.map((r, i) => (i === index ? { ...r, ...patch } : r)),
    });
  }
  function view(item?: Saved) {
    select(item);
    toggle(false);
    confirm(undefined);
    announce("");
    fail("");
  }
  async function save() {
    if (locked || !approved || !complete(draft) || !approval) return;
    wait(true);
    fail("");
    try {
      await api(
        path,
        {
          ...draft,
          rows: rows.map(({ id, note, ratings }) => ({ id, note, ratings })),
          reviewed: true,
        },
        watermark,
        "POST",
        approval.key,
      );
      confirm(undefined);
      go(1);
      announce("Assessment saved. Open the saved copy in Assessment history.");
      refresh();
      void archive.refetch();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="hx rv-stack">
      <div className="row wrap">
        <span className="mono">
          {snapshot
            ? "Saved assessment · r" + snapshot.body.revision
            : canEdit
              ? "Working assessment"
              : "Read only"}
        </span>
        {snapshot && (
          <button onClick={() => view()}>
            {canEdit ? "Back to draft" : "Close assessment"}
          </button>
        )}
        <button
          className="right"
          onClick={() => document.getElementById("hx-history")?.focus()}
        >
          <History size={15} />
          Assessment history · {history?.total ?? "…"}
        </button>
      </div>
      {current.record_id !== record.id && (
        <div className="panel rv-block">
          <b>The focus record has changed to r{record.revision}.</b>
          <p>
            Earlier citations stay pinned. Review the latest record before
            updating your assessment.
          </p>
          <div className="row wrap">
            <button onClick={() => open(record.id)}>
              Inspect latest revision
            </button>
            {!locked && (
              <button onClick={() => change({ record_id: record.id })}>
                Use current revision
              </button>
            )}
          </div>
        </div>
      )}
      {!canEdit && !snapshot ? (
        <p>
          Select a saved assessment below. Analysts and publishers can create
          assessments.
        </p>
      ) : (
        <div className="hx-layout">
          <div className="rv-stack">
            <section className="panel rv-panel">
              <header>
                <Columns3 size={17} />
                <h2>Competing hypotheses</h2>
                {!locked && (
                  <button
                    className="right"
                    disabled={hypotheses.length >= 4}
                    onClick={() =>
                      change({
                        hypotheses: [...hypotheses, ""],
                        rows: rows.map((r) => ({
                          ...r,
                          ratings: [...r.ratings, ""],
                        })),
                      })
                    }
                  >
                    <Plus size={15} />
                    Add hypothesis
                  </button>
                )}
              </header>
              <div className="rv-block">
                {snapshot ? (
                  <b>{current.question}</b>
                ) : (
                  <>
                    <label>
                      Analytical question
                      <input
                        maxLength={180}
                        disabled={locked}
                        value={draft.question}
                        onChange={(e) => change({ question: e.target.value })}
                      />
                    </label>
                    <small>
                      Edit the starter explanations for this record. Classify
                      each citation yourself. Save before leaving this record.
                    </small>
                  </>
                )}
                <div className="hx-names">
                  {hypotheses.map((h, i) => (
                    <div className="row" key={i}>
                      <b className="mono">H{i + 1}</b>
                      {snapshot ? (
                        <span>{h}</span>
                      ) : (
                        <input
                          aria-label={"Hypothesis " + (i + 1)}
                          disabled={locked}
                          maxLength={100}
                          value={h}
                          onChange={(e) =>
                            change({
                              hypotheses: hypotheses.map((v, j) =>
                                j === i ? e.target.value : v,
                              ),
                            })
                          }
                        />
                      )}
                      {!locked && hypotheses.length > 2 && (
                        <button
                          aria-label={"Remove hypothesis " + (i + 1)}
                          onClick={() =>
                            change({
                              hypotheses: hypotheses.filter((_, j) => j !== i),
                              rows: rows.map((r) => ({
                                ...r,
                                ratings: r.ratings.filter((_, j) => j !== i),
                              })),
                            })
                          }
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </section>
            <section className="panel rv-panel">
              <header>
                <h2>Evidence matrix</h2>
                <small>
                  {rows.length} / 12 sources · {pending} unrated
                </small>
                {!locked && (
                  <button
                    className="right"
                    aria-expanded={picker}
                    onClick={() => toggle(!picker)}
                  >
                    {picker ? "Close sources" : "Choose sources"}
                  </button>
                )}
              </header>
              {picker && !locked && (
                <Sources
                  data={data}
                  member={book.member}
                  open={open}
                  rows={rows}
                  add={(r) =>
                    change({
                      rows: [
                        ...rows,
                        {
                          id: r.id,
                          title: r.title,
                          revision: r.revision,
                          stream_id: r.stream_id,
                          document: r.document,
                          action: r.action,
                          note: "",
                          ratings: hypotheses.map(() => ""),
                        },
                      ],
                    })
                  }
                />
              )}
              {!rows.length && (
                <p>Choose at least one source from the timeline.</p>
              )}
              {rows.map((r, i) => (
                <article className="rv-block hx-evidence" key={r.id}>
                  <div className="row wrap">
                    <span className="mono">E{i + 1}</span>
                    <button onClick={() => open(r.id)}>
                      {r.document ? r.title : r.action + " · r" + r.revision}
                      <ArrowUpRight size={14} />
                    </button>
                    {!locked && (
                      <button
                        className="right"
                        aria-label={"Remove source " + (i + 1)}
                        onClick={() =>
                          change({
                            rows: rows.filter((item) => item.id !== r.id),
                          })
                        }
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>
                  <div className="hx-cells">
                    {r.ratings.map((v, j) => (
                      <label key={j}>
                        H{j + 1}
                        <select
                          aria-label={"E" + (i + 1) + " against H" + (j + 1)}
                          title={hypotheses[j]}
                          data-rating={v}
                          value={v}
                          disabled={locked}
                          onChange={(e) =>
                            patchRow(i, {
                              ratings: r.ratings.map((value, k) =>
                                k === j ? (e.target.value as Rating) : value,
                              ),
                            })
                          }
                        >
                          <option value="">Rate…</option>
                          {ratings.map((t) => (
                            <option key={t}>{t}</option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                  {snapshot ? (
                    <p>{r.note}</p>
                  ) : (
                    <input
                      aria-label={"Reason for E" + (i + 1)}
                      placeholder="Explain these ratings using the source"
                      value={r.note}
                      disabled={locked}
                      maxLength={400}
                      onChange={(e) => patchRow(i, { note: e.target.value })}
                    />
                  )}
                </article>
              ))}
            </section>
            <section className="panel rv-panel">
              <header>
                <h2>Analyst judgment</h2>
                {snapshot && <small>{current.confidence} confidence</small>}
              </header>
              <div className="rv-block">
                {snapshot ? (
                  <>
                    <p>{current.judgment}</p>
                    <b>Information gap</b>
                    <p>{current.gap}</p>
                  </>
                ) : (
                  <>
                    <label>
                      Assessment
                      <textarea
                        disabled={busy}
                        maxLength={1200}
                        value={draft.judgment}
                        placeholder="Explain which accounts remain plausible and why."
                        onChange={(e) => change({ judgment: e.target.value })}
                      />
                    </label>
                    <label>
                      Information gap
                      <textarea
                        disabled={busy}
                        maxLength={600}
                        value={draft.gap}
                        placeholder="What evidence could change this assessment?"
                        onChange={(e) => change({ gap: e.target.value })}
                      />
                    </label>
                    <label>
                      Confidence
                      <select
                        value={draft.confidence}
                        disabled={busy}
                        onChange={(e) => change({ confidence: e.target.value })}
                      >
                        <option value="">Select confidence</option>
                        {["Low", "Moderate", "High"].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                    <small>
                      Use distinct hypotheses and complete every field. Saved
                      copies are permanent and visible to workspace readers.
                    </small>
                    <label className="row">
                      <input
                        type="checkbox"
                        disabled={busy || book.watermark !== watermark}
                        checked={approved}
                        onChange={(e) =>
                          confirm(
                            e.target.checked
                              ? { version: watermark, key: crypto.randomUUID() }
                              : undefined,
                          )
                        }
                      />
                      I checked all citations and alternative explanations.
                    </label>
                    {error && <p role="alert">{error}</p>}
                    {notice && <p role="status">{notice}</p>}
                    <div>
                      <button
                        className="agency-primary"
                        disabled={
                          !approved ||
                          !complete(draft) ||
                          busy ||
                          draft.record_id !== record.id
                        }
                        onClick={save}
                      >
                        Save assessment
                      </button>
                    </div>
                  </>
                )}
              </div>
            </section>
          </div>
          <Diagnostic key={snapshot?.id ?? "draft"} draft={current} />
        </div>
      )}
      <section className="panel rv-panel" id="hx-history" tabIndex={-1}>
        <header>
          <History size={16} />
          <h2>Assessment history</h2>
        </header>
        <div className="rv-block">
          {archive.isError ? (
            <p role="alert">{archive.error.message}</p>
          ) : !history ? (
            <p>Loading assessments…</p>
          ) : (
            <>
              {!history.total && (
                <small>No saved assessments for this record.</small>
              )}
              {history.items.map((item) => (
                <button
                  className="row wrap"
                  key={item.id}
                  disabled={busy}
                  aria-pressed={item.id === snapshot?.id}
                  onClick={() => {
                    view(item);
                    document
                      .getElementById("hx-history")
                      ?.closest(".hx")
                      ?.scrollIntoView();
                  }}
                >
                  <b>{item.body.question}</b>
                  <small>
                    {item.body.confidence} confidence · r{item.body.revision} ·{" "}
                    {ownerName(item.body.actor, book)} · {utc(item.created_at)}
                  </small>
                </button>
              ))}
              <Pages
                count={history.total}
                offset={(history.page - 1) * pageSize}
                set={(n) => go(n / pageSize + 1)}
              />
            </>
          )}
        </div>
      </section>
    </div>
  );
}
