import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, type Account } from "./api";

type Schema = {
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
  id: string;
  action: string;
  watermark: number;
  created_at: string;
};

export function Access({ account }: { account: Account }) {
  const audit = account.role === "auditor";
  const { data, error, refetch } = useQuery({
    queryKey: ["access", account.workspace, account.role],
    queryFn: async () =>
      audit
        ? api<Audit[]>("audit-events")
        : api<{ members: Grant[]; watermark: number }>("access"),
    refetchInterval: 5000,
  });
  const [failure, setFailure] = useState("");
  if (error || !data) return <p>{error?.message || "Checking permissions…"}</p>;
  if (Array.isArray(data))
    return (
      <>
        <h1>Audit history</h1>
        <p>Latest 100 workspace events</p>
        <section className="card scroll">
          <table>
            <thead>
              <tr>
                <th>Revision</th>
                <th>Operation</th>
                <th>Recorded</th>
              </tr>
            </thead>
            <tbody>
              {data.map((e) => (
                <tr key={e.id}>
                  <td>{e.watermark}</td>
                  <td>{e.action}</td>
                  <td>{new Date(e.created_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </>
    );
  return (
    <>
      <h1>Workspace access</h1>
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
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <section className="card pad">
          <h3>Links</h3>
          {Object.entries(data.links).map(([k, v]) => (
            <p key={k}>
              {k} · {v.join(" → ")}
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
                const preview = await api<{ affected: number }>(
                  "schema-revisions/preview",
                  fields,
                );
                setChange({
                  fields,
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
              New key
              <input name="key" required placeholder="capacity" />
            </label>
            <label>
              Type
              <select name="data_type">
                {[
                  "text",
                  "integer",
                  "date",
                  "decimal",
                  "boolean",
                  "geometry",
                  "link",
                ].map((t) => (
                  <option key={t}>{t}</option>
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
