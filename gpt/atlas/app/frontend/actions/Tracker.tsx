import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ClipboardCheck,
  ChartNoAxesCombined,
  History,
  Presentation,
  RefreshCw,
  Search,
} from "lucide-react";
import type { Book } from "../agency";
import { api } from "../api";
import { ownerName, deadline } from "../followUp";
import { Pages, pageSize, utc } from "../insights/shared";
import { SlideView } from "../briefings/SlideView";
import { path as decks, type Detail as Deck } from "../briefings/model";
import {
  closed,
  groups,
  path,
  type Item,
  type Assignment,
  type Group,
  type Queue,
  type Detail,
} from "./model";
import { Create, Respond } from "./Forms";
import "../review/review.css";
import "../briefings/studio.css";
import "./tracker.css";
import { Review } from "./Review";

type Props = {
  book: Book;
  portal: string;
  initial?: Assignment;
  publisher: boolean;
  studio: () => void;
  refresh: () => void;
};
type Saved = (id: string, group: Group, message: string) => void;
function Source({
  source,
  portal,
  member,
}: {
  source: Assignment;
  portal: string;
  member: string;
}) {
  const query = useQuery({
    queryKey: ["agency-briefing", member, source.briefing],
    queryFn: () => api<Deck>(decks + "/" + source.briefing),
    retry: false,
  });
  if (query.isError) return <p role="alert">{query.error.message}</p>;
  if (!query.data) return <p>Opening publication…</p>;
  const deck = query.data;
  return (
    <SlideView
      slide={deck.slides[source.position - 1]}
      source={deck.source}
      index={source.position - 1}
      count={deck.count}
      portal={portal}
    />
  );
}
function State({ item }: { item: Item }) {
  return (
    <span className="ba-status" data-state={item.state} data-late={item.late}>
      {item.state}
      {item.late && (closed(item) ? " · Late" : " · Overdue")}
    </span>
  );
}
function Inspector({
  book,
  id,
  portal,
  publisher,
  saved,
}: Props & { id: string; saved: Saved }) {
  const [show, toggle] = useState(false);
  const query = useQuery({
    queryKey: ["action", book.member, id],
    queryFn: () => api<Detail>(path + "/" + id),
    retry: false,
    refetchInterval: 15000,
  });
  if (query.isError) return <p role="alert">{query.error.message}</p>;
  if (!query.data) return <p>Checking action history…</p>;
  const data = query.data,
    item = data.action,
    last = data.history[0];
  return (
    <div className="rv-stack">
      <section className="rv-panel panel">
        <header>
          <ClipboardCheck size={17} />
          <h2>{item.title}</h2>
          <State item={item} />
        </header>
        <div className="rv-block">
          <small>
            Owner · {ownerName(item.owner, book)}
            <br />
            Due · {deadline(item.due)}
          </small>
          <p className="ba-text">{data.instructions}</p>
          {last.revision > 1 && (
            <div className="ba-update">
              <small>
                {last.operation} · {ownerName(last.actor, book)}
              </small>
              <p className="ba-text">{last.note}</p>
            </div>
          )}
          <div className="row wrap">
            <small>
              {item.deck} · v{item.version} · Slide {item.position}
              <br />
              {item.heading}
            </small>
            <button
              className="right"
              aria-expanded={show}
              onClick={() => toggle(!show)}
            >
              <Presentation size={15} />
              {show ? "Hide slide" : "View original slide"}
            </button>
          </div>
          {data.latest > item.version && (
            <p className="ba-warning">
              A newer publication exists (v{data.latest}). This action still
              refers to v{item.version}.
            </p>
          )}
          {show && (
            <Source source={item} portal={portal} member={book.member} />
          )}
          {item.state === "Blocked" && (
            <p className="ba-warning">
              Work is blocked. The deadline is still running. The owner must
              record a resolution before submitting.
            </p>
          )}
          {!closed(item) && !data.owners.includes(item.owner) && (
            <p className="ba-warning">
              Check owner and reviewer eligibility before continuing.
            </p>
          )}
        </div>
        {!closed(item) && (
          <Respond
            key={item.id}
            data={data}
            book={book}
            owners={data.owners}
            publisher={publisher}
            watermark={data.watermark}
            saved={saved}
          />
        )}
      </section>
      <section className="rv-panel panel">
        <header>
          <History size={16} />
          <h2>Action history</h2>
          <small>{data.history.length} entries</small>
        </header>
        <div
          className="rv-block ba-history"
          role="region"
          aria-label="Action revisions"
          tabIndex={0}
        >
          {data.history.map((entry) => (
            <article key={entry.revision}>
              <b>
                {entry.state} · {ownerName(entry.actor, book)}
              </b>
              <small>
                {utc(entry.created_at)} · v{entry.revision}
              </small>
              {entry.state === "Assigned" && (
                <small>
                  Owner · {ownerName(entry.owner, book)} · Due{" "}
                  {deadline(entry.due)}
                </small>
              )}
              <p className="ba-text">{entry.note}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
export default function Tracker(props: Props) {
  const { book, publisher, initial, refresh, studio, portal } = props;
  const [reviewing, review] = useState(false);
  const [seed, prepare] = useState(initial);
  const [id, select] = useState("");
  const [group, filter] = useState<Group>("open");
  const [owner, assign] = useState("");
  const [order, sort] = useState("default");
  const [term, edit] = useState("");
  const [q, search] = useState("");
  const [page, go] = useState(1);
  const [message, announce] = useState("");
  const url =
    path +
    "?" +
    new URLSearchParams({ group, owner, order, q, page: String(page) });
  const list = useQuery({
    enabled: !reviewing,
    queryKey: ["action-queue", book.member, url],
    queryFn: () => api<Queue>(url),
    refetchInterval: 30000,
    retry: false,
  });
  const data = list.data;
  const active = id || data?.items[0]?.id;
  function reset() {
    go(1);
    select("");
    announce("");
  }
  function saved(next: string, view: Group, status: string) {
    review(false);
    prepare(undefined);
    select(next);
    filter(view);
    assign("");
    announce(status);
    edit("");
    search("");
    go(1);
    refresh();
    void list.refetch();
  }
  if (reviewing)
    return (
      <Review
        book={book}
        publisher={publisher}
        refresh={refresh}
        back={() => review(false)}
        inspect={(action) => (
          <Inspector key={action} {...props} id={action} saved={saved} />
        )}
      />
    );
  if (list.isError)
    return (
      <div role="alert">
        {list.error.message}{" "}
        <button onClick={() => void list.refetch()}>Retry</button>
      </div>
    );
  return (
    <div className="bs rv rv-stack ba">
      {seed ? (
        <div className="ba-assignment">
          {data && (
            <Create
              seed={seed}
              book={book}
              owners={data.owners}
              watermark={data.watermark}
              publisher={publisher}
              saved={saved}
              cancel={studio}
            />
          )}
          <Source source={seed} portal={portal} member={book.member} />
        </div>
      ) : (
        <>
          <div className="row wrap">
            <h2>Work queues</h2>
            <button className="right" onClick={() => review(true)}>
              <ChartNoAxesCombined size={16} />
              After-action review
            </button>
          </div>
          <div className="ba-stats">
            {(Object.keys(groups) as Group[]).map((k) => (
              <button
                key={k}
                data-group={k}
                aria-pressed={group === k}
                onClick={() => {
                  reset();
                  filter(k);
                }}
              >
                <small>{groups[k]}</small>
                <strong>{data?.counts[k] ?? "–"}</strong>
              </button>
            ))}
          </div>
          <form
            className="row wrap ba-search"
            onSubmit={(e) => {
              e.preventDefault();
              search(term.trim());
              reset();
            }}
          >
            <select
              aria-label="Filter by owner"
              value={owner}
              onChange={(e) => {
                assign(e.target.value);
                reset();
              }}
            >
              <option value="">All owners</option>
              {book.owners.map((m) => (
                <option key={m.id} value={m.id}>
                  {ownerName(m.id, book)}
                </option>
              ))}
            </select>
            <select
              aria-label="Sort actions"
              value={order}
              onChange={(e) => {
                sort(e.target.value);
                reset();
              }}
            >
              <option value="default">
                {group === "closed" ? "Latest closure" : "Earliest due"}
              </option>
              <option value="newest">Newest update</option>
              <option value="oldest">Oldest update</option>
            </select>
            <input
              type="search"
              aria-label="Search actions"
              value={term}
              onChange={(e) => edit(e.target.value)}
              maxLength={100}
              placeholder="Title, instructions, latest note or slide"
            />
            <button>
              <Search size={15} />
              Find actions
            </button>
            <button
              type="button"
              onClick={() => {
                reset();
                void list.refetch();
                refresh();
              }}
            >
              <RefreshCw size={15} />
              Refresh
            </button>
            <button
              type="button"
              className="agency-primary right"
              onClick={studio}
            >
              Choose a briefing
            </button>
          </form>
          {message && <p role="status">{message}</p>}
          <div className="ba-main">
            <section className="panel rv-panel">
              <header>
                <h2>
                  {groups[group]} · {data?.counts[group] ?? "…"}
                </h2>
              </header>
              <div className="rv-block ba-list">
                {!data ? (
                  <small>Loading actions…</small>
                ) : data.items.length ? (
                  data.items.map((row) => (
                    <button
                      key={row.id}
                      aria-pressed={active === row.id}
                      onClick={() => {
                        select(row.id);
                        announce("");
                      }}
                    >
                      <State item={row} />
                      <b>{row.title}</b>
                      <small>
                        {ownerName(row.owner, book)} · {deadline(row.due)}
                      </small>
                    </button>
                  ))
                ) : (
                  <p>No matching actions.</p>
                )}
                {data && (
                  <Pages
                    count={data.counts[group]}
                    offset={(data.page - 1) * pageSize}
                    set={(offset) => {
                      select("");
                      go(offset / pageSize + 1);
                    }}
                  />
                )}
              </div>
            </section>
            {active ? (
              <Inspector key={active} {...props} id={active} saved={saved} />
            ) : (
              <section className="panel rv-block bs-empty">
                <ClipboardCheck size={32} />
                <h2>Follow up on a published slide</h2>
                <p>
                  Choose a briefing and open a published slide. Select Create
                  action to set a deadline.{" "}
                  {publisher
                    ? "Assign a colleague or review submitted work."
                    : "You can take ownership of your own work."}
                </p>
                <small>
                  Actions and notes are shared with workspace analysts and
                  publishers.
                </small>
              </section>
            )}
          </div>
        </>
      )}
    </div>
  );
}
