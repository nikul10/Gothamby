import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, type Dataset } from "./api";
import { Operation, type Entry, type ToolProps } from "./tools";

type Result = {
  citations: { id: string; answer: string; revision: number; row: number }[];
  remote: { status: string; as_of: string }[];
  warning?: string;
};
type Clip = Entry<{
  start: number;
  finish: number;
  expires: string;
  source: string;
}> & { kind: string };
export function Research({ account }: ToolProps) {
  const [result, show] = useState<Result>();
  const [token, save] = useState("");
  const [status, report] = useState("");
  const [error, fail] = useState("");
  return (
    <>
      <h1>Source lookup</h1>
      <p>
        Deterministic warehouse search. No external model or source is
        connected.
      </p>
      <div className="workgrid">
        <section className="card pad flow">
          <form
            className="flow"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              try {
                show(
                  await api<Result>("lookup", {
                    term: form.get("term"),
                    offline: form.has("offline"),
                  }),
                );
                fail("");
              } catch (e) {
                show(undefined);
                fail((e as Error).message);
              }
            }}
          >
            <label>
              Warehouse name or code
              <input required name="term" defaultValue="W01" />
            </label>
            <label className="row">
              <input type="checkbox" name="offline" />
              Simulate training source timeout
            </label>
            <button className="primary">Search sources</button>
          </form>
          {result?.warning && <p role="alert">{result.warning}</p>}
          {result?.citations.length === 0 && (
            <p>No supporting evidence found.</p>
          )}
          {result?.citations.map((c) => (
            <div key={c.id}>
              {c.answer}
              <Link to={"/objects/" + c.id}>
                Review v{c.revision} {c.row ? "· input row " + c.row : ""}
              </Link>
            </div>
          ))}
          {result?.remote.map((r) => (
            <p key={r.status}>
              Training source · {r.status} · {r.as_of}
            </p>
          ))}
        </section>
        {account.can_export && (
          <section className="card pad flow">
            <h2>Offline rehearsal</h2>
            <p>
              Encrypted training manifest for up to 100 warehouses. Expires
              after 15 minutes. Reconnect checks current records without
              applying edits.
            </p>
            <form
              className="flow"
              onSubmit={async (e) => {
                e.preventDefault();
                const device = new FormData(e.currentTarget).get("device");
                try {
                  if (!token) {
                    save(
                      (await api<{ token: string }>("offline", { device }))
                        .token,
                    );
                    report("Manifest created in memory.");
                  } else {
                    const res = await api<{
                      reviewed: number;
                      conflicts: number;
                    }>("offline", { device, token });
                    report(
                      res.reviewed +
                        " checked · " +
                        res.conflicts +
                        " conflicts",
                    );
                  }
                  fail("");
                } catch (e) {
                  fail((e as Error).message);
                }
              }}
            >
              <label>
                Device label
                <input name="device" required defaultValue="training-device" />
              </label>
              <button>{token ? "Check reconnect" : "Build manifest"}</button>
            </form>
            {status && <p>{status}</p>}
            {token && (
              <button
                onClick={() => {
                  save("");
                  report("");
                }}
              >
                Discard manifest
              </button>
            )}
          </section>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export function Media(props: ToolProps) {
  const { account, revision } = props;
  const [source, setSource] = useState("");
  const [error, setError] = useState("");
  const records = useQuery({
    queryKey: ["data", account.workspace],
    queryFn: () => api<Dataset>("objects"),
  });
  const clips = useQuery({
    queryKey: ["studio", account.workspace, revision],
    queryFn: () => api<Clip[]>("studio"),
  });
  async function load(id?: string) {
    const response = await fetch("/api/v1/media" + (id ? "/" + id : ""), {
      headers: { "X-Workspace": account.workspace },
    });
    if (!response.ok) throw Error("Media unavailable, expired or restricted.");
    return URL.createObjectURL(await response.blob());
  }
  useEffect(() => {
    let closed = false,
      url = "";
    load()
      .then((value) => {
        if (closed) URL.revokeObjectURL(value);
        else {
          url = value;
          setSource(url);
        }
      })
      .catch((e) => setError(e.message));
    return () => {
      closed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [account.workspace]);
  return (
    <>
      <h1>Media review</h1>
      <p>Generated signal test · 10 seconds · silent · whole-second segments</p>
      {error && <p role="alert">{error}</p>}
      <div className="studio">
        <section className="flow">
          {source && (
            <video
              aria-label="Generated moving test pattern"
              width="100%"
              src={source}
              controls
              controlsList="nodownload"
            />
          )}
          {clips.data
            ?.filter((c) => c.kind === "clip")
            .map((c) => (
              <div className="card pad flow" key={c.id}>
                <h3>{c.title}</h3>
                <Link to={"/objects/" + c.body.source}>
                  {c.body.start}–{c.body.finish} s · Linked evidence
                </Link>
                {account.can_export && (
                  <button
                    onClick={async () => {
                      try {
                        const a = document.createElement("a");
                        a.href = await load(c.id);
                        a.download = "segment.mp4";
                        a.click();
                        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  >
                    Download segment
                  </button>
                )}
                <small>
                  Export expires {new Date(c.body.expires).toLocaleString()}
                </small>
              </div>
            ))}
        </section>
        {source && ["analyst", "publisher"].includes(account.role) && (
          <section className="card pad">
            <Operation {...props} path="media" submit="Save segment">
              <label>
                Observation
                <input name="title" required />
              </label>
              <label>
                Start (s)
                <input
                  type="number"
                  name="start"
                  min={0}
                  max={9}
                  defaultValue="0"
                  required
                />
              </label>
              <label>
                End (s)
                <input
                  type="number"
                  name="finish"
                  min={1}
                  max={10}
                  defaultValue="3"
                  required
                />
              </label>
              <label>
                Evidence
                <select name="source" required>
                  {records.data?.objects.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.code} · {o.name}
                    </option>
                  ))}
                </select>
              </label>
            </Operation>
          </section>
        )}
      </div>
    </>
  );
}
