import { useState, useEffect, useRef, useMemo } from "react";
import {
  FileUp,
  ChevronLeft,
  ChevronRight,
  ScanText,
  FileText,
  CheckCheck,
} from "lucide-react";
import type { Book, AgencyName } from "../agency";
import { api } from "../api";
import { checkText, extract, maxChars, type Reviewed } from "./analysis";

const samples = {
  Police: [
    "Public counter note",
    "Reference PC-2041. Logged 2026-01-12. A training visitor reported a lost travel bag at reception. The property desk requested a handover receipt by 2026-01-14.",
  ],
  CID: [
    "Exhibit intake sheet",
    "Training file CID-108. On 2026-01-14 the records desk received envelope ARC-014. The intake sheet lists the seal as intact. Check the seal against the file before acknowledging receipt.",
  ],
  Defence: [
    "Workshop inspection",
    "Job WO-2307. The water filter inspection on 2026-01-15 found a worn valve. A replacement valve is due 2026-01-19. Return the filter to service only after a workshop check.",
  ],
};
export function Pages({
  pages,
  start = 0,
  edit,
}: {
  pages: string[];
  start?: number;
  edit?: (next: string[]) => void;
}) {
  const [page, go] = useState(start);
  const [marked, mark] = useState("");
  const facts = useMemo(() => extract(pages), [pages]);
  const content = pages[page] ?? "";
  const index = marked ? content.indexOf(marked) : -1;
  const jump = (p: number, text = "") => {
    go(p);
    mark(text);
  };
  return (
    <div className="cp-pages">
      <section className="panel cp-box">
        <div className="row wrap">
          <FileText size={16} />
          <h3>{edit ? "Review text" : "Source text"}</h3>
          <div className="row right">
            <button
              type="button"
              aria-label="Previous page"
              disabled={!page}
              onClick={() => jump(page - 1)}
            >
              <ChevronLeft size={15} />
            </button>
            <small>
              Page {page + 1} of {pages.length}
            </small>
            <button
              type="button"
              aria-label="Next page"
              disabled={page + 1 >= pages.length}
              onClick={() => jump(page + 1)}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
        {edit ? (
          <textarea
            key={page}
            aria-label="Document text"
            maxLength={maxChars}
            value={content}
            onChange={(e) => {
              mark("");
              edit(pages.map((p, i) => (i === page ? e.target.value : p)));
            }}
            placeholder="Paste plain text here or choose a file above."
          />
        ) : (
          <div key={page} className="cp-paper">
            {index < 0 ? (
              content || "Blank page"
            ) : (
              <>
                {content.slice(0, index)}
                <mark>{marked}</mark>
                {content.slice(index + marked.length)}
              </>
            )}
          </div>
        )}
        {edit && (
          <small>
            {pages.join("").length.toLocaleString()} / 60,000 characters ·
            Review each page for OCR errors.
          </small>
        )}
      </section>
      <section className="panel cp-box">
        <div className="row">
          <ScanText size={17} />
          <h3>Document intelligence</h3>
        </div>
        <small>Suggested references and dates · Select to visit the page</small>
        <div className="row wrap">
          {[...facts.refs, ...facts.dates].map(([v, i]) => (
            <button type="button" key={v} onClick={() => jump(i, v)}>
              {v}
              <small>p{1 + i}</small>
            </button>
          ))}
          {!facts.refs.length && !facts.dates.length && (
            <small>No dates or reference codes detected</small>
          )}
        </div>
        <b>Key passages</b>
        {facts.highlights.map((p) => (
          <button
            type="button"
            className="cp-quote"
            key={p.text}
            onClick={() => jump(p.page, p.text)}
          >
            <small>p{1 + p.page}</small>
            {p.text}
          </button>
        ))}
        {!facts.highlights.length && (
          <small>Longer sentences will appear here.</small>
        )}
        {facts.keywords.length > 0 && (
          <small>
            Terms · {facts.keywords.map(([key]) => key).join(" · ")}
          </small>
        )}
      </section>
    </div>
  );
}

export default function Documents({
  portal,
  book,
  canEdit,
  saved,
}: {
  portal: AgencyName;
  book: Book;
  canEdit: boolean;
  saved: (id: string) => void;
}) {
  const [title, name] = useState("");
  const [doc, set] = useState<Reviewed>({ pages: [""], format: "Text" });
  const [record, link] = useState("");
  const [checked, review] = useState(false);
  const [busy, status] = useState("");
  const [error, fail] = useState("");
  const [saving, save] = useState(false);
  const [version, change] = useState(0);
  const [key, renew] = useState(() => crypto.randomUUID());
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  function dirty() {
    review(false);
    renew(crypto.randomUUID());
    fail("");
  }
  function replace(label: string, next: Reviewed) {
    dirty();
    name(label);
    set(next);
    link("");
    change((v) => v + 1);
  }
  async function read(file: File) {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    fail("");
    status("Reading on this device…");
    const timer = setTimeout(() => {
      if (controller.current === current) {
        current.abort();
        fail("Reading timed out. Try a smaller file.");
        status("");
      }
    }, 120000);
    try {
      const { readFile } = await import("./read");
      const next = await readFile(file, current.signal, (s) => {
        if (!current.signal.aborted) status(s);
      });
      if (!current.signal.aborted)
        replace(file.name.replace(/\.[^.]+$/, "").slice(0, 120), next);
    } catch (e) {
      if (!current.signal.aborted)
        fail(
          e instanceof Error && /^(Choose|Use |Only |No text)/.test(e.message)
            ? e.message
            : "Cannot read this file. Use a clear image, UTF-8 text or an unlocked PDF.",
        );
    } finally {
      clearTimeout(timer);
      if (controller.current === current) {
        status("");
        controller.current = null;
      }
    }
  }
  async function submit() {
    if (!checked || !canEdit || saving || busy) return;
    save(true);
    fail("");
    try {
      checkText(doc.pages);
      const data = await api<{ id: string }>(
        "agency/documents",
        { title, ...doc, record_id: record || undefined, reviewed: true },
        book.watermark,
        "POST",
        key,
      );
      saved(data.id);
    } catch (e) {
      fail((e as Error).message);
      save(false);
    }
  }
  return (
    <div className="cp-stack">
      <section className="panel cp-box">
        <div className="row wrap">
          <FileUp size={19} />
          <h2>Read a document</h2>
          <small className="right">On-device extraction · English OCR</small>
        </div>
        <small>
          Use fictional files only. PDF, PNG, JPEG or UTF-8 TXT · 10 MB · up to
          12 pages. Only approved text, title, format and optional link are
          saved. Leaving this tab discards the draft.
        </small>
        <div className="row wrap cp-file">
          <input
            aria-label="Choose document"
            type="file"
            disabled={!!busy || saving}
            accept=".pdf,.png,.jpg,.jpeg,.txt"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void read(f);
              e.target.value = "";
            }}
          />
          <button
            disabled={!!busy || saving}
            onClick={() => {
              const [t, text] = samples[portal];
              replace(t, { pages: [text], format: "Text" });
            }}
          >
            Try sample
          </button>
          <button
            disabled={!!busy || saving}
            onClick={() => replace("", { pages: [""], format: "Text" })}
          >
            Clear
          </button>
          {busy && (
            <>
              <span role="status">{busy}</span>
              <button
                onClick={() => {
                  controller.current?.abort();
                  status("");
                }}
              >
                Cancel reading
              </button>
            </>
          )}
        </div>
      </section>
      <fieldset disabled={saving || !!busy} className="cp-stack">
        <div className="cp-pair">
          <label>
            Document title
            <input
              maxLength={120}
              value={title}
              onChange={(e) => {
                dirty();
                name(e.target.value);
              }}
              placeholder="Enter a short title"
            />
          </label>
          <label>
            Link to a record
            <select
              value={record}
              onChange={(e) => {
                dirty();
                link(e.target.value);
              }}
            >
              <option value="">No record link</option>
              {book.items.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} · r{r.revision} · {r.stream_id.slice(0, 8)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Pages
          key={version}
          pages={doc.pages}
          edit={(pages) => {
            dirty();
            set({ ...doc, pages });
          }}
        />
        {canEdit ? (
          <div className="panel cp-box">
            <div className="row wrap">
              <label className="row">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => review(e.target.checked)}
                />
                I reviewed the text and approve sharing it with this workspace.
              </label>
              <button
                className="agency-primary right"
                disabled={
                  !checked ||
                  !title.trim() ||
                  !doc.pages.some((p) => p.trim()) ||
                  (!!record && !book.items.some((r) => r.id === record))
                }
                onClick={submit}
              >
                <CheckCheck size={16} />
                {saving ? "Saving…" : "Save reviewed document"}
              </button>
            </div>
            {record && !book.items.some((r) => r.id === record) && (
              <p role="alert">
                The linked record changed. Select its current revision.
              </p>
            )}
            <small>
              {doc.format} · Saving creates a permanent training entry in the{" "}
              {portal} document library.
            </small>
          </div>
        ) : (
          <small>
            Read-only membership · You can inspect documents locally. Analysts
            and publishers can share reviewed text.
          </small>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
