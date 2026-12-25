import { HtmlExport } from "./export";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Operation } from "./tools";
import { useQuery } from "@tanstack/react-query";
import {
  X,
  FileUp,
  ArrowRight,
  LockKeyhole,
  FileText,
  Database,
  Download,
} from "lucide-react";
import {
  api,
  number,
  total,
  type Evidence,
  type Item,
  type Dataset,
  type Preview,
  type Receipt,
  type Report,
} from "./api";

export function Modal({
  drawer = false,
  children,
  close,
  title,
}: {
  drawer?: boolean;
  children: ReactNode;
  close: () => void;
  title: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.querySelector<HTMLElement>("[data-initial-focus]")?.focus();
    return () => el.close();
  }, []);
  return (
    <dialog
      className={drawer ? "record-drawer" : undefined}
      ref={ref}
      onCancel={close}
      aria-label={title}
    >
      <header className="row spread">
        <h2>{title}</h2>
        <button onClick={close} aria-label="Close">
          <X size={16} />
        </button>
      </header>
      {children}
    </dialog>
  );
}

type Rejection = { row: number; message: string };
type Validation = {
  added: number;
  corrected: number;
  unchanged: number;
  warnings: { row: number; field: string }[];
  rejects: Rejection[];
};
type Mapping = {
  id: string;
  revision: number;
  title: string;
  body: Pick<Preview, "mapping" | "headers">;
};

function RejectList({ rows }: { rows: Rejection[] }) {
  if (!rows.length) return null;
  function download() {
    // Only server-generated reason codes and source ordinals are exported.
    const csv = [
      "Source row,Reason",
      ...rows.map((r) => r.row + ',"' + r.message.replaceAll('"', '""') + '"'),
    ].join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    link.download = "rejected-rows.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <details open>
      <summary>{rows.length} rejected · Batch blocked</summary>
      <button type="button" onClick={download}>
        <Download size={15} /> Download all rejected rows
      </button>
      {rows.slice(0, 25).map((r) => (
        <p key={r.row}>
          Row {r.row} · {r.message}
        </p>
      ))}
      {rows.length > 25 && <p>Download the CSV to see the remaining rows.</p>}
    </details>
  );
}

export function Importer({
  steward,
  revision,
  refresh,
  close,
}: {
  steward: boolean;
  revision: number;
  refresh: () => void;
  close: () => void;
}) {
  const [replacement, change] = useState(false);
  const [reason, explain] = useState("");
  type Run = {
    id: string;
    status: string;
    created_at: string;
    failure?: string;
    receipt?: Receipt & { rejects?: Rejection[] };
  };
  const jobs = useQuery({
    queryKey: ["my-imports"],
    queryFn: () => api<{ watermark: number; runs: Run[] }>("runs"),
    refetchInterval: 2500,
  });
  const library = useQuery({
    queryKey: ["mapping-library", revision],
    queryFn: () => api<Mapping[]>("mappings"),
  });
  const [mappingName, nameMapping] = useState("");
  const [saved, status] = useState("");
  const [validation, review] = useState<Validation>();
  const [source, setSource] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<Preview>();
  const [receipt, setReceipt] = useState<Receipt>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(handler: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await handler();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function load(file?: File, extra = false) {
    change(false);
    review(undefined);
    status("");
    nameMapping("");
    explain("");
    run(async () => {
      if (file && file.size > 25 * 1024 * 1024)
        throw Error("File exceeds 25 MiB");
      let input: Record<string, string>;
      if (file) {
        const encoded = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(",")[1]);
          reader.onerror = () => reject(Error("Unable to read file"));
          reader.readAsDataURL(file);
        });
        input = {
          file: encoded,
          format_name: file.name.split(".").pop()!.toLowerCase(),
        };
      } else
        input = await api<{ csv: string }>(
          "fixture" + (extra ? "?extra=1" : ""),
        );
      setSource(input);
      setPreview(await api<Preview>("imports/preview", input));
    });
  }
  return (
    <Modal title="Import warehouses" close={close}>
      {receipt ? (
        <>
          <h3>Published successfully</h3>
          <p>
            {receipt.added} added · {receipt.unchanged} unchanged ·{" "}
            {receipt.warnings.length} warning
            {receipt.warnings.length === 1 ? "" : "s"}
          </p>
          {!!receipt.corrected && (
            <p>{receipt.corrected} stock counts corrected</p>
          )}
          {receipt.warnings.map((w) => (
            <p key={w.code}>
              {w.code} · Invalid {w.field} kept in source
            </p>
          ))}
          <button className="primary" onClick={close}>
            View inventory
          </button>
        </>
      ) : preview ? (
        <>
          <p>
            {preview.count} records · Previewing {preview.rows.length} rows
          </p>
          <div
            className="scroll sample"
            role="region"
            aria-label="Source data preview"
            tabIndex={0}
          >
            <table aria-label="Imported rows">
              <thead>
                <tr>
                  {preview.headers.map((h) => (
                    <th scope="col" key={h}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r, i) => (
                  <tr key={i}>
                    {preview.headers.map((h) => (
                      <td key={h}>{r[h]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3>Match source columns</h3>
          <div className="row wrap pad">
            <label>
              Private mappings
              <select
                disabled={busy}
                value=""
                onChange={(e) => {
                  const selected = library.data?.find(
                    (m) => m.id === e.target.value,
                  );
                  if (!selected) return;
                  nameMapping(selected.title);
                  status(
                    "Applied " + selected.title + " · v" + selected.revision,
                  );
                  review(undefined);
                  setPreview({ ...preview, mapping: selected.body.mapping });
                }}
              >
                <option value="">Choose a version</option>
                {library.data?.map((m) => (
                  <option
                    key={m.id}
                    value={m.id}
                    disabled={
                      !m.body.headers.every((h) => preview.headers.includes(h))
                    }
                  >
                    {m.title} · v{m.revision}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Mapping name
              <input
                value={mappingName}
                maxLength={80}
                onChange={(e) => nameMapping(e.target.value)}
              />
            </label>
            <button
              disabled={busy || !mappingName.trim()}
              onClick={() =>
                run(async () => {
                  const version = await api<{ revision: number }>(
                    "mappings",
                    { ...source, mapping: preview.mapping, title: mappingName },
                    revision,
                  );
                  status("Saved " + mappingName + " · v" + version.revision);
                  await library.refetch();
                  refresh();
                })
              }
            >
              Save version
            </button>
            {saved && <span role="status">{saved}</span>}
            {library.error && <span role="alert">{library.error.message}</span>}
          </div>
          <div className="mapping">
            {preview.fields.map((field, i) => (
              <label key={field}>
                {field}
                {i < 4 ? " *" : ""}
                <select
                  value={
                    preview.headers.includes(preview.mapping[field])
                      ? preview.mapping[field]
                      : ""
                  }
                  disabled={busy}
                  onChange={(e) => {
                    review(undefined);
                    status("");
                    setPreview({
                      ...preview,
                      mapping: {
                        ...preview.mapping,
                        [field]: e.target.value || field,
                      },
                    });
                  }}
                >
                  <option value="">Choose column</option>
                  {preview.headers.map((h) => (
                    <option key={h}>{h}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {steward && (
            <>
              <label className="row">
                <input
                  type="checkbox"
                  checked={replacement}
                  disabled={busy}
                  onChange={(e) => {
                    change(e.target.checked);
                    review(undefined);
                  }}
                />
                Replace existing stock counts effective today
              </label>
              {replacement && (
                <label>
                  Reason for replacing stock
                  <input
                    maxLength={350}
                    value={reason}
                    onChange={(e) => explain(e.target.value)}
                  />
                  Only existing codes with otherwise identical fields are
                  eligible. The original counts remain in history.
                </label>
              )}
            </>
          )}
          <div className="pad">
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  review(
                    await api<Validation>("imports/validate", {
                      ...source,
                      mapping: preview.mapping,
                      replace_stock: replacement,
                    }),
                  );
                })
              }
            >
              Validate all rows
            </button>
            {validation && (
              <>
                <p role="status">
                  {validation.added} new · {validation.corrected} corrections ·{" "}
                  {validation.unchanged} unchanged ·{" "}
                  {validation.warnings.length} warning
                  {validation.warnings.length === 1 ? "" : "s"}
                </p>
                <RejectList rows={validation.rejects} />
                {validation.warnings.slice(0, 10).map((w) => (
                  <p key={w.row}>
                    Row {w.row} · Check {w.field}
                  </p>
                ))}
              </>
            )}
          </div>
          <footer>
            <button disabled={busy} onClick={() => setPreview(undefined)}>
              Back
            </button>
            <button
              disabled={busy || replacement || !!validation?.rejects.length}
              onClick={() =>
                run(async () => {
                  await api(
                    "runs",
                    { ...source, mapping: preview.mapping },
                    revision,
                  );
                  setPreview(undefined);
                  jobs.refetch();
                  refresh();
                })
              }
            >
              Queue import
            </button>
            <button
              className="primary"
              disabled={busy || !!validation?.rejects.length}
              onClick={() =>
                run(async () => {
                  setReceipt(
                    await api<Receipt>(
                      "imports",
                      {
                        ...source,
                        mapping: preview.mapping,
                        replace_stock: replacement,
                        reason,
                      },
                      revision,
                    ),
                  );
                  refresh();
                })
              }
            >
              {replacement ? "Confirm stock replacement" : "Publish import"}
            </button>
          </footer>
        </>
      ) : (
        <>
          <p>
            Use generated CSV, JSON, GeoJSON points or single-sheet XLSX files.
            Maximum 25 MiB.
          </p>
          {jobs.error && <p role="alert">{jobs.error.message}</p>}
          {jobs.data?.runs.map((job) => (
            <div className="pad card flow" key={job.id}>
              <strong>
                {new Date(job.created_at).toLocaleString()} · {job.status}
              </strong>
              {job.failure && <p>{job.failure}</p>}
              {job.receipt?.rejects && (
                <RejectList rows={job.receipt.rejects} />
              )}
              {job.status === "published" && job.receipt && (
                <button
                  onClick={() => {
                    setReceipt(job.receipt);
                    refresh();
                  }}
                >
                  Review result
                </button>
              )}
              {job.failure && !job.receipt?.rejects && (
                <a
                  download="rejection.txt"
                  href={
                    "data:text/plain;charset=utf-8," +
                    encodeURIComponent(job.failure)
                  }
                >
                  Download rejection
                </a>
              )}
              {["queued", "rejected"].includes(job.status) && (
                <div className="row">
                  {["retry", "cancel"].map((operation) => (
                    <button
                      key={operation}
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await api(
                            "runs/" + job.id,
                            { operation },
                            jobs.data!.watermark,
                          );
                          jobs.refetch();
                          refresh();
                        })
                      }
                    >
                      {operation === "retry" ? "Retry job" : "Cancel job"}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          <label className="upload">
            <FileUp />
            Select data file
            <input
              disabled={busy}
              type="file"
              accept=".csv,.json,.geojson,.xlsx"
              onChange={(e) => load(e.target.files?.[0])}
            />
          </label>
          <p>
            Or try the Northstar examples. Map stock_cartons to inventory for
            the first batch.
          </p>
          <div className="row wrap">
            <button disabled={busy} onClick={() => load()}>
              20 warehouses
            </button>
            <button disabled={busy} onClick={() => load(undefined, true)}>
              Add W21
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Modal>
  );
}

type Property = {
  key: string;
  type: string;
  unit?: string;
  retired?: boolean;
  sensitivity?: string;
  history: {
    revision: number;
    created_at: string;
    body: {
      value: string | boolean | number | number[];
      reason: string;
      schema_revision: number;
    };
  }[];
};
function Properties({
  id,
  revision,
  steward,
  refresh,
}: {
  id: string;
  revision: number;
  steward: boolean;
  refresh: () => void;
}) {
  const fields = useQuery({
    queryKey: ["properties", id, revision],
    queryFn: () => api<Property[]>("objects/" + id + "/fields"),
  });
  if (fields.error) return <p role="alert">{fields.error.message}</p>;
  if (!fields.data?.length) return null;
  return (
    <section>
      <h3>Catalog properties</h3>
      {fields.data.map((field) => {
        const current = field.history[0];
        const value = (v: Property["history"][number]) =>
          String(v.body.value) + (field.unit ? " " + field.unit : "");
        return (
          <article key={field.key} className="card pad flow">
            <div className="row spread wrap">
              <b>{field.key}</b>
              <strong>{current ? value(current) : "Unknown"}</strong>
            </div>
            <small>
              {field.type} · {field.sensitivity || "workspace"}{" "}
              {field.retired && " · retired"}
            </small>
            {current && (
              <details>
                <summary>Value history · v{current.revision}</summary>
                {field.history.map((entry) => (
                  <p key={entry.revision}>
                    {value(entry)} · {entry.body.reason}
                    <br />
                    <small>
                      Schema v{entry.body.schema_revision} ·{" "}
                      {new Date(entry.created_at).toLocaleString()}
                    </small>
                  </p>
                ))}
                {current.revision > 10 && (
                  <small>Showing ten most recent versions</small>
                )}
              </details>
            )}
            {steward && !field.retired && (
              <details>
                <summary>Set {field.key}</summary>
                <Operation
                  path={"objects/" + id + "/fields"}
                  revision={revision}
                  refresh={refresh}
                  submit="Save property"
                  prepare={(f) => ({ ...f, key: field.key })}
                >
                  <label>
                    Value {field.unit && "(" + field.unit + ")"}
                    {field.type === "boolean" ? (
                      <select name="value" required defaultValue="">
                        <option value="" disabled>
                          Choose
                        </option>
                        <option value="true">True</option>
                        <option value="false">False</option>
                      </select>
                    ) : (
                      <input
                        type={field.type === "date" ? "date" : "text"}
                        name="value"
                        required
                        maxLength={1000}
                        placeholder={
                          field.type === "geometry"
                            ? "Longitude, latitude"
                            : field.type
                        }
                      />
                    )}
                  </label>
                  <label>
                    Source or correction reason
                    <input required name="reason" maxLength={300} />
                  </label>
                </Operation>
              </details>
            )}
          </article>
        );
      })}
    </section>
  );
}

type PastCount = {
  cartons: number;
  revision: number;
  effective_on: string;
  created_at: string;
  reason: string;
} | null;

function CountComparison({ id, revision }: { id: string; revision: number }) {
  const today = new Date().toISOString().slice(0, 10);
  const [dates, compare] = useState<{ effective: string; known: string }>();
  const result = useQuery({
    queryKey: ["counts", id, dates, revision],
    enabled: !!dates,
    queryFn: () =>
      api<{ then: PastCount; now: PastCount }>(
        "objects/" + id + "/count?" + new URLSearchParams(dates),
      ),
  });
  return (
    <details>
      <summary>Compare historical counts</summary>
      <p>
        Choose the stock date and a cutoff for the records available at that
        time. Dates use UTC.
      </p>
      <form
        className="row wrap"
        onChange={() => compare(undefined)}
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          compare({
            effective: String(form.get("effective")),
            known: String(form.get("known")),
          });
        }}
      >
        <label>
          Stock date
          <input
            type="date"
            required
            name="effective"
            max={today}
            defaultValue={today}
          />
        </label>
        <label>
          Known through
          <input
            type="date"
            required
            name="known"
            max={today}
            defaultValue={today}
          />
        </label>
        <button disabled={result.isFetching}>Compare counts</button>
      </form>
      {result.error && <p role="alert">{result.error.message}</p>}
      {dates && result.data && (
        <section aria-live="polite">
          <h3>Stock on {dates.effective}</h3>
          <div className="workgrid">
            {(["then", "now"] as const).map((key) => {
              const count = result.data[key];
              return (
                <article className="card pad" key={key}>
                  <small>
                    {key === "then"
                      ? "Known through " + dates.known
                      : "Reconstructed today"}
                  </small>
                  {count ? (
                    <>
                      <h3>{number(count.cartons)} cartons</h3>
                      <p>{count.reason}</p>
                      <small>
                        v{count.revision} · Effective {count.effective_on} ·
                        Recorded{" "}
                        {new Date(count.created_at).toISOString().slice(0, 10)}
                      </small>
                    </>
                  ) : (
                    <p>No recorded count</p>
                  )}
                </article>
              );
            })}
          </div>
          {result.data.then && result.data.now && (
            <p>
              Change from later evidence ·{" "}
              {number(result.data.now.cartons - result.data.then.cartons)}{" "}
              cartons
            </p>
          )}
        </section>
      )}
    </details>
  );
}

function RetentionReview({ id, revision }: { id: string; revision: number }) {
  const [open, toggle] = useState(false);
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["retention", id, revision],
    queryFn: () =>
      api<{
        hold: boolean;
        eligible_after: string;
        watermark: number;
        counts: number;
        links: number;
        shares_batch: boolean;
        dependencies: Record<string, number>;
        releases: number;
      }>("objects/" + id + "/retention"),
    enabled: open,
    refetchOnWindowFocus: false,
  });
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>Review retention and dependencies</summary>
      {error ? (
        <p role="alert">{error.message}</p>
      ) : isFetching ? (
        <p role="status">Checking sources…</p>
      ) : (
        data && (
          <div className="flow">
            <p className={data.hold ? "warn" : ""}>
              {data.hold
                ? "Legal hold · Preserve this record"
                : "Review date · " +
                  new Date(data.eligible_after).toISOString().slice(0, 10)}
            </p>
            <small>
              Visible references at workspace revision {data.watermark}. Private
              and restricted dependencies can be missing from this review.
            </small>
            <table>
              <caption>Evidence and related revisions</caption>
              <tbody>
                <tr>
                  <th scope="row">Stock counts</th>
                  <td>{data.counts}</td>
                </tr>
                <tr>
                  <th scope="row">Record links</th>
                  <td>{data.links}</td>
                </tr>
                {Object.entries(data.dependencies).map(([kind, count]) => (
                  <tr key={kind}>
                    <th scope="row">{kind.replaceAll("_", " ")}</th>
                    <td>{count}</td>
                  </tr>
                ))}
                <tr>
                  <th scope="row">Export requests released</th>
                  <td>{data.releases}</td>
                </tr>
              </tbody>
            </table>
            {data.shares_batch && (
              <p className="warn">
                Other warehouses use the same source file. Preserve the shared
                evidence.
              </p>
            )}
            <strong>Before any removal</strong>
            <ul>
              <li>
                Confirm holds and restricted references with the administrator.
              </li>
              <li>
                Review released files and media derivatives. Downloaded copies
                cannot be recalled.
              </li>
              <li>
                Confirm backup expiry and reapply revocations after a restore.
              </li>
            </ul>
            <small>This review is logged. It does not delete data.</small>
            <button type="button" onClick={() => refetch()}>
              Refresh review
            </button>
          </div>
        )
      )}
    </details>
  );
}

export function Profile({
  id,
  data,
  open,
  close,
  steward,
  contribute,
  refresh,
}: {
  contribute: boolean;
  steward: boolean;
  refresh: () => void;
  id: string;
  data: Dataset;
  open: (id: string) => void;
  close: () => void;
}) {
  const [failure, setFailure] = useState("");
  const { data: profile, error } = useQuery({
    queryKey: ["object", id, data.watermark],
    queryFn: () =>
      api<{
        object: Item;
        evidence?: Evidence;
        assertions: {
          id: string;
          title: string;
          author_id: string;
          created_at: string;
          body: { locator: string; cartons: number };
        }[];
        history: {
          id: string;
          cartons: number;
          reason: string;
          effective_on: string;
          created_at: string;
          revision: number;
        }[];
      }>("objects/" + id),
  });
  const record = profile?.object;
  const evidence = profile?.evidence;
  const edges = data.links.filter((e) =>
    [e.target_id, e.origin_id].includes(id),
  );
  return (
    <Modal drawer close={close} title={record?.name || "Record details"}>
      {error ? (
        <p role="alert">{error.message}</p>
      ) : !record ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="row">
            <span className="code">{record.code}</span>
            {record.kind} · revision {record.revision}
          </div>
          {record.kind === "warehouse" && (
            <h2>
              {record.cartons} cartons · {record.region}
            </h2>
          )}
          {profile.assertions.map((a) => (
            <p key={a.id}>
              <strong>{a.body.cartons} cartons</strong> ·{" "}
              {a.title.replace("_", " ")} · {a.body.locator}
              <br />
              <small>
                {new Date(a.created_at).toLocaleString()} · {a.author_id}
              </small>
            </p>
          ))}
          {contribute && record.kind === "warehouse" && (
            <details>
              <summary>Add count evidence</summary>
              <p>
                Evidence remains separate from the selected inventory count.
              </p>
              <Operation
                path={"objects/" + id + "/assertions"}
                revision={data.watermark}
                refresh={refresh}
                submit="Record evidence"
                prepare={(fields) => ({
                  ...fields,
                  finance: fields.finance === "on",
                })}
              >
                <label>
                  Source
                  <select name="kind">
                    <option value="sheet">Spreadsheet</option>
                    <option value="signed_count">Signed count</option>
                  </select>
                </label>
                <label>
                  Source locator
                  <input
                    name="locator"
                    maxLength={160}
                    placeholder="Sheet and cell or count reference"
                    required
                  />
                </label>
                <label>
                  Observed cartons
                  <input
                    name="cartons"
                    type="number"
                    min={0}
                    max={999999999}
                    required
                  />
                </label>
                <label className="row">
                  <input type="checkbox" name="finance" />
                  Restrict to Finance
                </label>
              </Operation>
            </details>
          )}
          {steward && record.kind === "warehouse" && (
            <RetentionReview id={id} revision={data.watermark} />
          )}
          {steward && record.kind === "warehouse" && (
            <details>
              <summary>Correct stock count</summary>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  try {
                    await api(
                      "objects/" + id + "/facts",
                      Object.fromEntries(new FormData(form)),
                      data.watermark,
                    );
                    setFailure("");
                    form.reset();
                    refresh();
                  } catch (e) {
                    setFailure((e as Error).message);
                  }
                }}
              >
                <div className="mapping">
                  <label>
                    Cartons
                    <input name="cartons" required type="number" min={0} />
                  </label>
                  <label>
                    Effective date
                    <input
                      name="effective_on"
                      required
                      type="date"
                      defaultValue={new Date().toISOString().slice(0, 10)}
                    />
                  </label>
                  <label>
                    Correction reason
                    <input required name="reason" maxLength={500} />
                  </label>
                  <button className="primary">Record correction</button>
                </div>
                {failure && <p role="alert">{failure}</p>}
              </form>
            </details>
          )}
          {record.kind === "warehouse" && (
            <CountComparison id={id} revision={data.watermark} />
          )}
          {profile.history.length > 0 && (
            <details>
              <summary>Count history ({profile.history.length})</summary>
              {profile.history.map((h) => (
                <p key={h.id}>
                  <b>{h.cartons} cartons</b> · {h.reason}
                  <br />
                  <small>
                    Effective {h.effective_on} · Recorded{" "}
                    {new Date(h.created_at).toLocaleString()} · v{h.revision}
                  </small>
                </p>
              ))}
            </details>
          )}
          <Properties
            id={id}
            revision={data.watermark}
            steward={steward}
            refresh={refresh}
          />
          <h3>Linked records</h3>
          {edges.length === 0 && <p>No linked records in this view.</p>}
          {edges.map((e) => {
            const other = data.objects.find(
              (r) => r.id === (e.target_id === id ? e.origin_id : e.target_id),
            )!;
            return (
              <button
                key={other.id}
                className="relation"
                onClick={() => open(other.id)}
              >
                {other.code} · {other.name}
                <small>{e.kind}</small>
                <ArrowRight size={16} />
              </button>
            );
          })}
          {evidence && (
            <>
              <h3>
                <Database size={16} /> Source evidence · row {evidence.row}
              </h3>
              {evidence.warnings.map((w) => (
                <p key={w.field} className="warn">
                  Invalid {w.field}. Original value preserved below.
                </p>
              ))}
              <dl>
                {Object.entries(evidence.cells).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v || "—"}</dd>
                  </div>
                ))}
              </dl>
              <small className="hash">
                {evidence.format.toUpperCase()} · SHA-256 · {evidence.digest}
              </small>
            </>
          )}
        </>
      )}
    </Modal>
  );
}

export function Publish({
  rows,
  revision,
  done,
  close,
}: {
  rows: Item[];
  revision: number;
  done: (id: string) => void;
  close: () => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal close={close} title="Prepare report">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const res = await api<{ id: string }>(
              "artifacts",
              {
                title: new FormData(e.currentTarget).get("title"),
                ids: rows.map((r) => r.id),
              },
              revision,
            );
            done(res.id);
          } catch (e) {
            setError((e as Error).message);
            setBusy(false);
          }
        }}
      >
        <label>
          Report title
          <input
            required
            maxLength={90}
            name="title"
            defaultValue={
              "Inventory · " + new Date().toISOString().slice(0, 10)
            }
          />
        </label>
        <p>
          {rows.length} warehouses · {number(total(rows))} cartons
        </p>
        <p className="row">
          <LockKeyhole size={16} />
          Frozen at revision {revision} for authorized workspace readers.
        </p>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button disabled={busy} className="primary">
            Submit snapshot for review
          </button>
        </footer>
      </form>
    </Modal>
  );
}

export function Snapshot({
  approved,
  revision,
  id,
  canExport,
  close,
  workspace,
}: {
  workspace: string;
  id: string;
  approved: (id: string) => void;
  revision: number;
  canExport: boolean;
  close: () => void;
}) {
  const { data, error } = useQuery({
    queryKey: ["report", id],
    queryFn: () => api<Report & { body: { rows: Item[] } }>("artifacts/" + id),
  });
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  async function approve() {
    setBusy(true);
    try {
      const result = await api<{ id: string }>(
        "artifacts/" + id + "/approve",
        {},
        revision,
      );
      approved(result.id);
    } catch (e) {
      setFailure((e as Error).message);
      setBusy(false);
    }
  }
  async function download() {
    try {
      const response = await fetch("/api/v1/artifacts/" + id + ".pdf", {
        headers: { "X-Workspace": workspace },
      });
      if (!response.ok) throw Error("Export unavailable");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "atlas-" + id + ".pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) {
      setFailure((e as Error).message);
    }
  }
  return (
    <Modal close={close} title={data?.title || "Report"}>
      {error ? (
        <p role="alert">{error.message}</p>
      ) : data ? (
        <>
          <p className="row">
            <FileText size={16} />
            Frozen · Revision {data.watermark} ·{" "}
            {new Date(data.created_at).toLocaleString()}
          </p>
          <h2>
            {data.body.rows.length} warehouses · {number(total(data.body.rows))}{" "}
            cartons
          </h2>
          <div className="bars">
            {Object.entries(
              data.body.rows.reduce<Record<string, number>>((a, r) => {
                const region = r.region || "Unknown";
                a[region] = (a[region] || 0) + r.cartons;
                return a;
              }, Object.create(null)),
            ).map(([name, n]) => (
              <div key={name}>
                <span>{name}</span>
                <meter
                  min={0}
                  max={Math.max(1, total(data.body.rows))}
                  value={n}
                  aria-label={name + " cartons"}
                />
                <strong>{number(n)}</strong>
              </div>
            ))}
          </div>
          <table>
            <thead>
              <tr>
                <th>Warehouse</th>
                <th>Region</th>
                <th>Cartons</th>
              </tr>
            </thead>
            <tbody>
              {data.body.rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    {r.code} · {r.name}
                    <br />
                    <small>
                      Record {r.id} · v{r.revision}
                    </small>
                  </td>
                  <td>{r.region}</td>
                  <td>{r.cartons}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.pending && (
            <footer>
              <p>
                In review · For workspace readers. Check the frozen rows and
                sources before publication.
              </p>
              {data.approvable ? (
                <button className="primary" disabled={busy} onClick={approve}>
                  Approve snapshot
                </button>
              ) : (
                <span>Awaiting a separate publisher</span>
              )}
            </footer>
          )}
          {!data.pending && canExport && (
            <footer>
              <HtmlExport workspace={workspace} id={id} />
              <button onClick={download}>
                <Download size={16} />
                Download PDF
              </button>
            </footer>
          )}
          {failure && <p role="alert">{failure}</p>}
        </>
      ) : (
        <p>Loading…</p>
      )}
    </Modal>
  );
}
