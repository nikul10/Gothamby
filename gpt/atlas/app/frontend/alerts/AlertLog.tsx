import { useQuery } from "@tanstack/react-query";
import { History, ArrowUpRight } from "lucide-react";
import { api } from "../api";
import type { Book } from "../agency";
import { ownerName } from "../followUp";
import { utc } from "../insights/shared";
import { type Decision, rules } from "./model";
export default function AlertLog({
  book,
  stream,
  open,
  watermark,
}: {
  book: Book;
  stream: string;
  open: (id: string) => void;
  watermark: number;
}) {
  const log = useQuery({
    queryKey: ["agency-alert-log", book.member, stream, watermark],
    queryFn: () =>
      api<Decision[]>(
        "agency/alerts/" + encodeURIComponent(stream) + "/history",
      ),
  });
  return (
    <section className="panel rv-panel">
      <header>
        <History size={17} />
        <h2>Alert history</h2>
        <small>Latest 30 actions</small>
      </header>
      {log.isError ? (
        <p role="alert">
          Could not load alert history.{" "}
          <button onClick={() => log.refetch()}>Retry</button>
        </p>
      ) : !log.data ? (
        <p>Loading history…</p>
      ) : log.data.length === 0 ? (
        <p>No alert actions for this record yet.</p>
      ) : (
        <div className="rv-block">
          {log.data.map((e) => (
            <button
              className="rv-stack"
              key={e.id}
              onClick={() => open(e.source)}
            >
              <b>
                {e.action} · {ownerName(e.actor, book)}
                {e.action === "Assign" &&
                  e.owner &&
                  " → " + ownerName(e.owner, book)}{" "}
                · r{e.revision} <ArrowUpRight size={13} />
              </b>
              <small>
                {utc(e.at)} · {e.rules.map((r) => rules[r]).join(" / ")}
              </small>
              {e.note && <span>{e.note}</span>}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
