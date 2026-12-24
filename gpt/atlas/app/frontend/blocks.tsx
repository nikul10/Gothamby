import { useEffect, useState, useRef } from "react";
import { api } from "./api";

export type Block = {
  id: string;
  kind: "heading" | "list" | "paragraph" | "citation";
  text: string;
  version: string;
  edited_at: string;
};
type Pending = {
  text: string;
  version: string;
  command: ReturnType<typeof crypto.randomUUID>;
};

function Preview({ block }: { block: Block }) {
  if (block.kind === "heading") return <h3>{block.text}</h3>;
  if (block.kind === "list")
    return (
      <ul>
        {block.text.split("\n").map((line, index) => (
          <li key={index}>{line}</li>
        ))}
      </ul>
    );
  if (block.kind === "citation")
    return (
      <p>
        <cite>{block.text}</cite>
      </p>
    );
  return <p className="prose">{block.text}</p>;
}

export function DocumentBlock({
  block,
  stream,
  editable,
  refresh,
}: {
  block: Block;
  stream: string;
  editable: boolean;
  refresh: () => void;
}) {
  const [draft, edit] = useState<Pending>();
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const [saved, remember] = useState("");
  const latest = useRef(refresh);
  useEffect(() => {
    latest.current = refresh;
  }, [refresh]);
  const conflict = !!draft && draft.version !== block.version;
  useEffect(() => {
    if (!draft || conflict || !editable || busy || error || !draft.text.trim())
      return;
    const timer = setTimeout(async () => {
      setBusy(true);
      try {
        await api(
          "studio/" + stream + "/blocks/" + block.id,
          { text: draft.text },
          draft.version,
          "POST",
          draft.command,
        );
        remember(draft.text.trim());
        edit(undefined);
      } catch (e) {
        fail((e as Error).message);
      } finally {
        setBusy(false);
        latest.current();
      }
    }, 1200);
    return () => clearTimeout(timer);
  }, [draft, conflict, editable, error, busy, stream, block.id]);
  useEffect(() => {
    if (!draft) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draft]);
  function update(text: string, version: string) {
    fail("");
    remember("");
    edit({ text, version, command: crypto.randomUUID() });
  }
  return (
    <section className="doc-block">
      <Preview block={block} />
      {(editable || draft) && (
        <details>
          <summary>Edit {block.kind}</summary>
          <label>
            Your text
            <textarea
              aria-label="Your text"
              rows={4}
              maxLength={8000}
              readOnly={busy || !editable}
              value={draft?.text ?? block.text}
              onChange={(e) =>
                update(e.target.value, draft?.version ?? block.version)
              }
            />
          </label>
          {draft && (!editable || conflict) ? (
            <div className="card pad">
              <p className="warn">
                The shared version changed. Your draft is still above.
              </p>
              <strong>Current text</strong>
              <p className="prose">{block.text}</p>
              {editable && (
                <button
                  disabled={busy}
                  onClick={() => update(draft.text, block.version)}
                >
                  Use my text on this version
                </button>
              )}
            </div>
          ) : error ? (
            <p role="alert">
              {error} <button onClick={() => fail("")}>Retry</button>
            </p>
          ) : (
            <small role="status">
              {busy
                ? "Saving…"
                : draft
                  ? draft.text.trim()
                    ? "Waiting to save…"
                    : "Enter text to save"
                  : saved && saved === block.text
                    ? "Block saved"
                    : "Changes save after a short pause"}
            </small>
          )}
          {draft && !busy && (
            <button
              onClick={() => {
                if (
                  confirm("Discard your unsaved " + block.kind + " changes?")
                ) {
                  edit(undefined);
                  fail("");
                }
              }}
            >
              Discard my changes
            </button>
          )}
        </details>
      )}
    </section>
  );
}
