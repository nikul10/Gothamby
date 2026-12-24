import { Operation } from "./tools";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, type Account } from "./api";

type Schema = {
  metadata?: Record<string, Record<string, string | boolean>>;
  types: Record<string, Record<string, string>>;
  links: Record<string, string[]>;
};
type Grant = {
  id: string;
  email: string;
  active: boolean;
  role: string;
  denied: boolean;
  can_export: boolean;
  finance: boolean;
  expires_at: string | null;
  epoch: number;
  effective: boolean;
  self: boolean;
};
type Audit = {
  release?: string;
  actor: string;
  id: string;
  action: string;
  watermark: number;
  created_at: string;
};

export function Access({ account }: { account: Account }) {
  if (account.role === "auditor") return <AuditHistory account={account} />;
  return <Administration account={account} />;
}

function AuditHistory({ account }: { account: Account }) {
  const [query, apply] = useState("");
  const [pages, page] = useState<string[]>([]);
  const anchor = pages.at(-1) ?? "";
  const { data, error, refetch } = useQuery({
    queryKey: ["events", account.workspace, query, anchor],
    refetchOnWindowFocus: false,
    queryFn: () =>
      api<{ rows: Audit[]; more: boolean }>(
        "audit-events?" + query + "&before=" + encodeURIComponent(anchor),
      ),
  });
  return (
    <>
      <h1>Audit history</h1>
      <p>
        Committed workspace activity · Actor codes replace personal details.
        Opening the log records an audit event.
      </p>
      <form
        className="row wrap card pad"
        onSubmit={(e) => {
          e.preventDefault();
          const params = new URLSearchParams(
            Object.fromEntries(new FormData(e.currentTarget)) as Record<
              string,
              string
            >,
          ).toString();
          if (params === query && !anchor) refetch();
          apply(params);
          page([]);
        }}
      >
        <label>
          Actor code
          <input name="actor" maxLength={8} />
        </label>
        <label>
          Operation
          <input name="action_name" placeholder="stock.corrected" />
        </label>
        <label>
          From (UTC)
          <input type="date" name="from" />
        </label>
        <label>
          Through (UTC)
          <input type="date" name="to" />
        </label>
        <button className="primary">Apply filters</button>
      </form>
      {error && <p role="alert">{error.message}</p>}
      {data && (
        <section className="card">
          <div
            className="scroll"
            tabIndex={0}
            role="region"
            aria-label="Audit entries"
          >
            <table>
              <thead>
                <tr>
                  <th>Revision</th>
                  <th>Actor</th>
                  <th>Operation</th>
                  <th>Recorded (UTC)</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((e) => (
                  <tr key={e.id}>
                    <td>{e.watermark}</td>
                    <td>
                      <code>{e.actor}</code>
                    </td>
                    <td>
                      {e.action}
                      {e.release && (
                        <span>
                          {" "}
                          · <code>{e.release}</code>
                        </span>
                      )}
                    </td>
                    <td>{new Date(e.created_at).toISOString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!data.rows.length && <p className="pad">No matching events.</p>}
          <div className="row pad">
            <button disabled={!anchor} onClick={() => page(pages.slice(0, -1))}>
              Newer
            </button>
            Page {pages.length + 1}
            <button
              disabled={!data.more}
              onClick={() => page([...pages, data.rows.at(-1)!.id])}
            >
              Older
            </button>
          </div>
        </section>
      )}
    </>
  );
}
function Administration({ account }: { account: Account }) {
  const { data, error, refetch } = useQuery({
    queryKey: ["access", account.workspace, account.role],
    queryFn: () => api<{ members: Grant[]; watermark: number }>("access"),
    refetchInterval: 5000,
  });
  const [failure, setFailure] = useState("");
  if (error || !data) return <p>{error?.message || "Checking permissions…"}</p>;
  return (
    <>
      <h1>Workspace access</h1>
      <Operations
        account={account}
        revision={data.watermark}
        refresh={refetch}
      />
      <p>
        Denial overrides membership and grants. Changes apply on the next
        request.
      </p>
      {failure && <p role="alert">{failure}</p>}
      <div className="workgrid">
        {data.members.map((m) => (
          <form
            key={m.id + m.epoch}
            className="card pad flow"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const expiry = String(form.get("expiry") || "");
              const grant = {
                active: form.has("active"),
                finance: form.has("finance"),
                can_export: form.has("can_export"),
                denied: form.has("denied"),
                expires_at: expiry
                  ? new Date(expiry + "Z").toISOString()
                  : null,
              };
              if (
                !confirm(
                  "Apply new access to " +
                    m.email +
                    "? Open sessions will recheck permissions.",
                )
              )
                return;
              try {
                await api("access/" + m.id, { grant }, data.watermark);
                setFailure("");
                refetch();
              } catch (e) {
                setFailure((e as Error).message);
              }
            }}
          >
            <h3>{m.email}</h3>
            <small>
              {m.role} · {m.effective ? "Active" : "Blocked"} · v{m.epoch}
            </small>
            <fieldset disabled={m.self || m.role === "administrator"}>
              {(["active", "finance", "can_export", "denied"] as const).map(
                (key, i) => (
                  <label className="row" key={key}>
                    <input type="checkbox" name={key} defaultChecked={m[key]} />
                    {
                      [
                        "Membership active",
                        "Finance evidence",
                        "Export reports",
                        "Deny access",
                      ][i]
                    }
                  </label>
                ),
              )}
              <label>
                Expires at (UTC)
                <input
                  type="datetime-local"
                  name="expiry"
                  defaultValue={m.expires_at?.slice(0, 16)}
                />
              </label>
              <button>Apply changes</button>
            </fieldset>
          </form>
        ))}
      </div>
    </>
  );
}
export function Catalog({
  account,
  revision,
  refresh,
}: {
  account: Account;
  revision: number;
  refresh: () => void;
}) {
  const { data, error } = useQuery({
    queryKey: ["catalog", revision],
    queryFn: () => api<Schema>("catalog"),
  });
  const history = useQuery({
    queryKey: ["history", revision],
    queryFn: () =>
      api<{ id: string; revision: number; body: Schema }[]>("schema-revisions"),
  });
  const [change, setChange] = useState<{
    fields: Record<string, FormDataEntryValue>;
    addition: string;
    affected: number;
    version: number;
  }>();
  const [failure, setFailure] = useState("");
  if (!data) return <p>{error?.message || "Loading catalog…"}</p>;
  return (
    <>
      <h1>Data catalog</h1>
      <p>
        Stable keys and relationship directions. Added fields start with unknown
        values.
      </p>
      <div className="workgrid">
        {Object.entries(data.types).map(([type, fields]) => (
          <section key={type} className="card pad">
            <h3>{type}</h3>
            <dl>
              {Object.entries(fields).map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>
                    {[
                      value,
                      ...Object.values(
                        data.metadata?.["types." + type + "." + key] ?? {},
                      ).map((v) => (v === true ? "retired" : v)),
                    ].join(" · ")}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <section className="card pad">
          <h3>Links</h3>
          {Object.entries(data.links).map(([k, v]) => (
            <p key={k}>
              {k} · {v.join(" → ")}{" "}
              {Object.values(data.metadata?.["links." + k] ?? {}).join(" · ")}
            </p>
          ))}
        </section>
      </div>
      {account.role === "steward" && (
        <form
          className="card pad flow"
          onChange={() => setChange(undefined)}
          onSubmit={async (e) => {
            e.preventDefault();
            const fields = Object.fromEntries(new FormData(e.currentTarget));
            try {
              if (!change) {
                const preview = await api<{
                  addition: string;
                  affected: number;
                }>("schema-revisions/preview", fields);
                setChange({
                  fields,
                  addition: preview.addition,
                  affected: preview.affected,
                  version: revision,
                });
              } else {
                await api("schema-revisions", change.fields, change.version);
                setChange(undefined);
                refresh();
              }
              setFailure("");
            } catch (e) {
              setFailure((e as Error).message);
            }
          }}
        >
          <h2>New revision</h2>
          <div className="mapping">
            <label>
              Object type
              <input name="type" required defaultValue="warehouse" />
            </label>
            <label>
              Field or link key
              <input name="key" required placeholder="capacity" />
            </label>
            <label>
              Type
              <select name="data_type" aria-label="Property type">
                {[
                  "text",
                  "integer",
                  "date",
                  "decimal",
                  "boolean",
                  "geometry",
                  "link",
                  "retire",
                ].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              Units for numeric fields
              <input name="unit" maxLength={32} placeholder="cartons" />
            </label>
            <label>
              Classification
              <select name="sensitivity">
                <option value="workspace">Workspace</option>
                <option value="finance">Finance</option>
              </select>
            </label>
            <label>
              Link cardinality
              <select name="cardinality">
                {[
                  "many_to_many",
                  "one_to_many",
                  "one_to_one",
                  "many_to_one",
                ].map((c) => (
                  <option key={c} value={c}>
                    {c.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Destination for links
              <select name="target">
                {Object.keys(data.types).map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          </div>
          {change && (
            <p>
              <strong>{change.addition}</strong>
              <br />
              {change.affected} existing records affected. Existing fields are
              preserved.
            </p>
          )}
          {failure && <p role="alert">{failure}</p>}
          <button className="primary">
            {change ? "Publish revision" : "Preview impact"}
          </button>
        </form>
      )}
      {history.data?.map((h) => (
        <details key={h.id}>
          <summary>Revision {h.revision}</summary>
          <pre>{JSON.stringify(h.body, null, 2)}</pre>
        </details>
      ))}
    </>
  );
}

function Operations({
  account,
  revision,
  refresh,
}: {
  account: Account;
  revision: number;
  refresh: () => void;
}) {
  const { data, error, refetch } = useQuery({
    queryKey: ["operations", account.workspace],
    queryFn: () =>
      api<{
        inventory: {
          category: string;
          revisions: number;
          overdue: number;
          dependencies: number;
        }[];
        hold: boolean;
        days: number;
        cutoff: string;
        failed: number;
        restore: { completed: string } | null;
        worker: string | null;
      }>("operations"),
    refetchInterval: 15000,
  });
  const [message, setMessage] = useState("");
  if (!data || error) return <p>{error?.message || "Checking worker…"}</p>;
  const props = {
    revision,
    refresh: () => {
      refresh();
      refetch();
    },
  };
  return (
    <>
      {message && <p role="status">{message}</p>}
      <div className="workgrid">
        <section className="card pad flow">
          <h3>Invite a new account</h3>
          <Operation
            {...props}
            path="invitations"
            submit="Issue invitation"
            done={() =>
              setMessage(
                "Code saved in the private local mail preview. It expires in 15 minutes.",
              )
            }
          >
            <label>
              Email address
              <input
                required
                name="email"
                type="email"
                placeholder="person@example.invalid"
              />
            </label>
            <label>
              Role
              <select name="role">
                {["reader", "analyst", "steward", "publisher", "auditor"].map(
                  (role) => (
                    <option key={role}>{role}</option>
                  ),
                )}
              </select>
            </label>
          </Operation>
        </section>
        <section className="card pad flow">
          <h3>Retention preview</h3>
          <p>
            {data.hold ? "On hold" : "Review before " + data.cutoff} · No
            automatic deletion
          </p>
          {data.inventory.length > 0 ? (
            <div style={{ overflowX: "auto" }}>
              <table>
                <caption>Workspace revision counts</caption>
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Total</th>
                    <th>Past cutoff</th>
                    <th>References</th>
                  </tr>
                </thead>
                <tbody>
                  {data.inventory.map((row) => (
                    <tr key={row.category}>
                      <th scope="row">{row.category}</th>
                      <td>{row.revisions}</td>
                      <td>{row.overdue}</td>
                      <td>{row.dependencies}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>No saved revisions.</p>
          )}
          <small>
            References count linked sources, saved rows, scenes, graph
            positions, attachments and revision links. Multiple references may
            point to the same record. Holds preserve every revision.
          </small>
          <Operation
            {...props}
            key={String(data.hold) + data.days}
            path="retention"
            submit="Save policy"
            prepare={(fields) => ({ ...fields, hold: fields.hold === "on" })}
            done={() => setMessage("Retention policy updated.")}
          >
            <label>
              Days
              <input
                required
                type="number"
                min="1"
                max="3650"
                name="days"
                defaultValue={data.days}
              />
            </label>
            <label className="row">
              <input type="checkbox" name="hold" defaultChecked={data.hold} />
              Legal hold
            </label>
          </Operation>
        </section>
        <section className="card pad flow">
          <h3>Service health</h3>
          <p>
            Last worker heartbeat ·{" "}
            {data.worker
              ? new Date(data.worker).toLocaleString()
              : "Unavailable"}
          </p>
          <p>
            Last test restore ·{" "}
            {data.restore
              ? new Date(data.restore.completed).toLocaleString()
              : "Unavailable"}
          </p>
          <p>{data.failed} failed reconciliation jobs</p>
          {data.failed > 0 && (
            <Operation
              {...props}
              path="operations/retry"
              submit="Retry up to 10 jobs"
            />
          )}
        </section>
      </div>
    </>
  );
}
