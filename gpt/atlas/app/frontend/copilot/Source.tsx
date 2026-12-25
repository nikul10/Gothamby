import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { Modal } from "../panels";
import { useState } from "react";
import { api, reportDownload } from "../api";
import type { Book, Entry } from "../agency";
import { ownerName, deadline } from "../followUp";
import { utc } from "../insights/shared";
import { Pages } from "./Documents";

export type Ref = { id: string; page?: number | null };
type Source = Entry & {
  kind: string;
  body: Entry["body"] & {
    pages?: string[];
    format?: string;
    references?: { id: string; label: string; title: string }[];
  };
  linked: null | Pick<Entry, "id" | "stream_id" | "title" | "revision">;
};
export default function Citation({
  book,
  source,
  close,
  pick,
  open,
  review,
  canExport,
}: {
  book: Book;
  source: Ref;
  close: () => void;
  pick: (row: Entry) => void;
  open: (r: Ref) => void;
  review: (stream: string) => void;
  canExport: boolean;
}) {
  const [message, notify] = useState("");
  const query = useQuery({
    queryKey: ["agency-source", book.member, source.id, book.watermark],
    queryFn: () => api<Source>("agency/sources/" + source.id),
    retry: false,
  });
  const row = query.data;
  const current = row && book.items.find((r) => r.stream_id === row.stream_id);
  const body = row?.body;
  return (
    <Modal drawer title="Source details" close={close}>
      {query.isError ? (
        <p role="alert">Source unavailable. Check your workspace access.</p>
      ) : !row || !body ? (
        <p>Checking source…</p>
      ) : (
        <div className="cp cp-stack cp-source">
          <div className="cp-stack">
            <small>
              {body.format ?? body.action} ·{" "}
              {row.stream_id.slice(0, 8).toUpperCase()} · r{row.revision} ·{" "}
              {utc(row.created_at)}
            </small>
            <h2>{row.title}</h2>
          </div>
          {(!body.pages || row.linked) && (
            <button
              onClick={() => {
                close();
                review(row.linked?.stream_id ?? row.stream_id);
              }}
            >
              Explore current connections <ArrowUpRight size={15} />
            </button>
          )}
          {body.format === "ATLAS report" && (
            <>
              {canExport && (
                <button
                  onClick={async () => {
                    try {
                      await reportDownload(row.id);
                      notify("Report downloaded.");
                    } catch (e) {
                      notify((e as Error).message);
                    }
                  }}
                >
                  Download PDF
                </button>
              )}
              {message && <p role="status">{message}</p>}
              <details>
                <summary>Report citations · {body.references?.length}</summary>
                <div className="cp-stack">
                  {body.references?.map((r) => (
                    <button key={r.id} onClick={() => open({ id: r.id })}>
                      [{r.label}] {r.title}
                    </button>
                  ))}
                </div>
              </details>
            </>
          )}
          {body.pages ? (
            <>
              {row.linked && (
                <button onClick={() => open({ id: row.linked!.id })}>
                  Linked source · {row.linked.title} · r{row.linked.revision}
                  <ArrowUpRight size={15} />
                </button>
              )}
              <Pages pages={body.pages} start={(source.page ?? 1) - 1} />
            </>
          ) : (
            <>
              <div className="panel cp-box">
                <b>
                  {[
                    body.state,
                    body.priority,
                    body.category,
                    body.desk,
                    body.family,
                    body.hours && body.hours + " h",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </b>
                <small>Recorded by {body.by}</small>
                <p className="cp-paper">{body.note}</p>
                {body.media && (
                  <small>
                    {body.media.tag} · {body.media.time_ms / 1000} seconds
                  </small>
                )}
                {body.follow_up && (
                  <p>
                    {body.follow_up.subject} · {body.follow_up.state} ·{" "}
                    {ownerName(body.follow_up.owner, book)} ·{" "}
                    {deadline(body.follow_up.due)}
                  </p>
                )}
                {body.exhibits?.map((e) => (
                  <div key={e.seal}>
                    <b>{e.seal}</b> · {e.description}
                    <br />
                    <small>
                      Held by {ownerName(e.holder, book)}
                      {e.pending &&
                        " · Offered to " + ownerName(e.pending, book)}
                    </small>
                  </div>
                ))}
              </div>
              {current ? (
                <button
                  onClick={() => {
                    close();
                    pick(current);
                  }}
                >
                  Open current record · r{current.revision}
                  <ArrowUpRight size={15} />
                </button>
              ) : (
                <small>Current record outside the loaded register.</small>
              )}
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
