import { useState } from "react";
import { Modal } from "../panels";
import { api } from "../api";
export type RecordChoice = {
  id: string;
  stream_id: string;
  title: string;
  revision: number;
  body: { state: string };
};
export type ReviewProps = {
  cue?: { source: string; time_ms: number; tag: string };
  portal: string;
  rows: RecordChoice[];
  watermark: number;
  canEdit: boolean;
  back: () => void;
  refresh: () => Promise<unknown>;
};
export function stamp(t: number) {
  const ms = Math.floor(t * 1000 + 0.0001);
  return (
    [Math.floor(ms / 60000), Math.floor(ms / 1000) % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":") +
    "." +
    Math.floor((ms % 1000) / 100)
  );
}
export async function fingerprint(file: File) {
  if (file.size > 128 * 1024 ** 2) return "";
  const result = await crypto.subtle.digest(
    "SHA-256",
    await file.arrayBuffer(),
  );
  return Array.from(new Uint8Array(result), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
export function Observation({
  rows,
  watermark,
  source,
  time,
  close,
  done,
}: Pick<ReviewProps, "rows" | "watermark"> & {
  source: string;
  time: number;
  close: () => void;
  done: () => void;
}) {
  const [original] = useState(watermark);
  const [command, change] = useState(() => crypto.randomUUID());
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  const stale = original !== watermark;
  return (
    <Modal title="Attach observation" close={busy ? () => {} : close}>
      <form
        className="fr-form"
        onChange={() => change(crypto.randomUUID())}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || stale) return;
          const data = new FormData(e.currentTarget);
          set(true);
          fail("");
          try {
            await api(
              "agency/" + data.get("record"),
              {
                operation: "Video observation",
                time_ms: Math.round(time * 1000),
                source,
                tag: data.get("tag"),
                note: data.get("note"),
              },
              original,
              "POST",
              command,
            );
            done();
          } catch (err) {
            fail((err as Error).message);
            set(false);
          }
        }}
      >
        <p>
          Save a new record revision at {stamp(time)}. The timestamp, source
          reference, category and note are shared with this workspace. Video
          stays in the browser.
        </p>
        <code>
          {source === "training-flight-v1"
            ? "Training flight 01"
            : "Local file · SHA-256 " + source}
        </code>
        <label>
          Agency record
          <select required name="record" defaultValue="">
            <option value="">Choose an open record</option>
            {rows
              .filter((r) => !["Resolved", "Closed"].includes(r.body.state))
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} · {r.stream_id.slice(0, 8)} · r{r.revision}
                </option>
              ))}
          </select>
        </label>
        <label>
          Category
          <select name="tag">
            {["Review", "Condition", "Visibility", "Scene change"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          Observation
          <textarea name="note" maxLength={500} rows={4} required />
        </label>
        {stale && (
          <p role="alert">
            Records changed. Reopen the observation to review the current
            revision.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy || stale} className="agency-primary">
          {busy ? "Saving…" : "Save observation"}
        </button>
      </form>
    </Modal>
  );
}
