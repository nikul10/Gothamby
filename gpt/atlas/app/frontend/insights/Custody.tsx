import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, History, ScanBarcode, Search } from "lucide-react";
import { api } from "../api";
import { ownerName } from "../followUp";
import { inventory, findExhibits } from "./metrics";
import {
  Facts,
  Pages,
  short,
  utc,
  pageSize,
  clampPage,
  type Props,
} from "./shared";

type Exhibit = ReturnType<typeof inventory>[number];
type Ledger = {
  seal: string;
  more: boolean;
  events: {
    at: string;
    action: string;
    actor: string;
    holder: string;
    pending: string | null;
    note: string;
    revision: number;
  }[];
};

function Trail({ exhibit: x, book, pick }: Props & { exhibit: Exhibit }) {
  const [cursors, move] = useState<number[]>([]);
  const before = cursors.at(-1);
  const result = useQuery({
    queryKey: ["custody", book.member, x.row.id, x.position, before ?? null],
    queryFn: () =>
      api<Ledger>(
        "agency/" +
          x.row.id +
          "/custody?position=" +
          x.position +
          (before ? "&before=" + before : ""),
      ),
    retry: false,
  });
  const history = result.data;
  return (
    <section className="panel ins-pane">
      <header>
        <History size={18} />
        <h2>Seal history</h2>
        <button className="right" onClick={() => pick(x.row)}>
          Open file <ArrowUpRight size={15} />
        </button>
      </header>
      <div className="ins-highlight">
        <div className="row wrap">
          <strong>{x.seal}</strong>
          <small>
            {short(x.row)} · r{x.row.revision} · {x.row.body.state}
          </small>
        </div>
        <b>{x.description}</b>
        <span>Held by {ownerName(x.holder, book)}</span>
        {x.pending && (
          <span className="ins-warning">
            Awaiting receipt by {ownerName(x.pending, book)}
          </span>
        )}
        {x.repeated && (
          <small>
            Same label on another file. Check the file reference before acting.
          </small>
        )}
        {x.unavailable && (
          <small>
            An involved member is unavailable. Review workspace access.
          </small>
        )}
      </div>
      {result.isError || (history && history.seal !== x.seal) ? (
        <p role="alert">
          History unavailable. Refresh records and reopen the seal.
        </p>
      ) : !history ? (
        <p>Reading custody events…</p>
      ) : (
        <>
          <div className="row wrap ins-sub">
            <small>Newest first · Page {cursors.length + 1}</small>
            {!!cursors.length && (
              <button onClick={() => move(cursors.slice(0, -1))}>Newer</button>
            )}
            {history.more && (
              <button
                onClick={() =>
                  move([...cursors, history.events.at(-1)!.revision])
                }
              >
                Older
              </button>
            )}
          </div>
          {history.events.map((event) => (
            <article className="ins-event" key={event.revision}>
              <div className="row wrap">
                <b>{event.action}</b>
                <small>
                  r{event.revision} · {utc(event.at)}
                </small>
              </div>
              <small>Recorded by {event.actor}</small>
              <p>{event.note}</p>
              <small>
                Holder · {ownerName(event.holder, book)}
                {event.pending &&
                  " → offered to " + ownerName(event.pending, book)}
              </small>
            </article>
          ))}
          {!history.events.length && (
            <p>No recorded custody events for this seal.</p>
          )}
        </>
      )}
    </section>
  );
}

export default function Custody({ book, pick }: Props) {
  const [term, search] = useState("");
  const [filter, select] = useState("All seals");
  const [selected, focus] = useState("");
  const [page, setPage] = useState(0);
  const all = useMemo(() => inventory(book), [book]);
  const filtered = useMemo(
    () => findExhibits(all, book.member, filter, term),
    [all, book.member, filter, term],
  );
  const counts = useMemo(
    () => ({
      files: new Set(all.map((x) => x.row.id)).size,
      pending: all.filter((x) => x.pending).length,
      mine: all.filter((x) => x.pending === book.member).length,
      repeated: new Set(all.filter((x) => x.repeated).map((x) => x.seal)).size,
      unavailable: all.filter((x) => x.unavailable).length,
    }),
    [book.member, all],
  );
  const offset = clampPage(filtered.length, page);
  const visible = filtered.slice(offset, offset + pageSize);
  const active = visible.find((e) => e.key === selected) ?? visible[0];
  return (
    <div className="ins">
      <Facts
        items={[
          [
            "Registered seals",
            all.length,
            counts.files + " files with exhibits",
          ],
          ["In transfer", counts.pending, counts.mine + " awaiting you"],
          ["Repeated labels", counts.repeated, "Across different files"],
          ["Access checks", counts.unavailable, "Unavailable members involved"],
        ]}
      />
      <div className="ins-split ins-cid">
        <section className="panel ins-pane">
          <header>
            <ScanBarcode size={19} />
            <h2>Exhibit index</h2>
            <small className="right">{filtered.length} matches</small>
          </header>
          <div className="ins-search row wrap">
            <label className="row">
              <Search size={16} />
              <input
                type="search"
                aria-label="Find exhibits"
                placeholder="Seal, file, holder or description"
                value={term}
                onChange={(e) => {
                  search(e.target.value);
                  setPage(0);
                  focus("");
                }}
              />
            </label>
            <select
              aria-label="Custody filter"
              value={filter}
              onChange={(e) => {
                select(e.target.value);
                setPage(0);
                focus("");
              }}
            >
              {[
                "All seals",
                "My receipts",
                "In transfer",
                "Held by me",
                "Repeated labels",
                "Unavailable member",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </div>
          {visible.map((x) => (
            <button
              className="ins-item"
              aria-pressed={active?.key === x.key}
              key={x.key}
              onClick={() => focus(x.key)}
            >
              <span className="ins-text">
                <b>{x.seal}</b>
                <span>{x.description}</span>
                <small>
                  {short(x.row)} · {x.row.title}
                </small>
              </span>
              <span className="ins-value">
                <small className={x.pending ? "ins-warning" : ""}>
                  {x.pending === book.member
                    ? "Your receipt"
                    : x.pending
                      ? "In transfer"
                      : "Held"}
                </small>
                <small>{ownerName(x.holder, book)}</small>
                {(x.unavailable || x.repeated) && (
                  <small className="ins-warning">Check details</small>
                )}
              </span>
            </button>
          ))}
          {!visible.length && (
            <p role="status">
              No exhibits match. Try another seal or clear the filter.
            </p>
          )}
          <Pages
            count={filtered.length}
            offset={offset}
            set={(v) => {
              setPage(v);
              focus("");
            }}
          />
          <p>
            Labels are unique within a file. A repeat across files is a prompt
            to check the references. The holder changes only after acceptance.
          </p>
        </section>
        {active && (
          <Trail
            book={book}
            pick={pick}
            exhibit={active}
            key={active.row.id + "/" + active.position}
          />
        )}
      </div>
    </div>
  );
}
