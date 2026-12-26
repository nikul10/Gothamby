import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  Download,
  Play,
  Plus,
  Presentation,
  MessageSquare,
  History,
} from "lucide-react";
import type { Assignment } from "../actions/model";
import type { Saved } from "../readiness/model";
import type { Book } from "../agency";
import { api, briefingDownload } from "../api";
import { ownerName } from "../followUp";
import Changes from "./Changes";
import { utc, Pages, pageSize } from "../insights/shared";
import { path, revisions, type Detail, type Summary } from "./model";
import { SlideView, Controls } from "./SlideView";
import Editor from "./Editor";
import Present from "./Present";
import "../review/review.css";
import "./studio.css";

type Props = {
  assign: (item: Assignment) => void;
  initial?: Saved;
  book: Book;
  portal: string;
  canEdit: boolean;
  publisher: boolean;
  canExport: boolean;
  refresh: () => void;
};
type Actions = { select: (id: string) => void; edit: (deck: Detail) => void };

function Review({
  id,
  book,
  portal,
  canEdit,
  publisher,
  assign,
  canExport,
  select,
  edit,
  refresh,
}: Props & Actions & { id: string }) {
  const [index, go] = useState(0);
  const [show, present] = useState(false);
  const [reviewed, approve] = useState(false);
  const [note, write] = useState("");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [key, renew] = useState(() => crypto.randomUUID());
  const url = path + "/" + id;
  const query = useQuery({
    queryKey: ["agency-briefing", book.member, id],
    queryFn: () => api<Detail>(url),
    refetchInterval: 15000,
    retry: false,
  });
  const data = query.data;
  if (query.isError) return <p role="alert">{query.error.message}</p>;
  if (!data) return <p>Loading briefing…</p>;
  const deck = data,
    latest = deck.history[0].id === id,
    slide = deck.slides[index],
    published = deck.state === "Published";
  async function submit(action: "publish" | "comments") {
    if (busy) return;
    fail("");
    wait(true);
    try {
      const result = await api<{ id: string }>(
        url + "/" + action,
        action === "publish" ? { reviewed } : { position: index + 1, note },
        deck.watermark,
        "POST",
        key,
      );
      renew(crypto.randomUUID());
      write("");
      approve(false);
      if (action === "publish") select(result.id);
      refresh();
    } catch (e) {
      fail((e as Error).message);
      approve(false);
    } finally {
      await query.refetch();
      wait(false);
    }
  }
  const comments = deck.comments.filter((c) => c.position === index + 1);
  return (
    <div className="rv-stack">
      <section className="panel rv-panel">
        <header>
          <History size={17} />
          <h2>{deck.title}</h2>
          <select
            className="right"
            aria-label="Briefing revision"
            disabled={busy}
            value={id}
            onChange={(e) => select(e.target.value)}
          >
            {revisions(deck).map((r) => (
              <option key={r.id} value={r.id}>
                v{r.revision} · {r.state}
              </option>
            ))}
          </select>
        </header>
        <div className="rv-block">
          <Changes deck={deck} member={book.member} />
          <SlideView
            slide={slide}
            source={deck.source}
            index={index}
            count={deck.count}
            portal={portal}
          />
          <div className="row wrap">
            <Controls
              index={index}
              count={deck.count}
              go={(i) => {
                go(i);
                write("");
                renew(crypto.randomUUID());
              }}
            />
            <button
              className="right"
              onClick={() => {
                select(id);
                present(true);
              }}
            >
              <Play size={14} />
              {published ? "Present" : "Audience preview"}
            </button>
            {canEdit && (
              <button disabled={busy} onClick={() => edit(deck)}>
                {latest ? "Edit briefing" : "Copy to new briefing"}
              </button>
            )}
            {published &&
              canEdit &&
              deck.history.find((r) => r.state === "Published")?.id ===
                deck.id && (
                <button
                  className="agency-primary"
                  onClick={() =>
                    assign({
                      briefing: id,
                      position: index + 1,
                      heading: slide.heading,
                      version: deck.revision,
                      deck: deck.title,
                    })
                  }
                >
                  Create action
                </button>
              )}
            {published && canExport && (
              <button
                onClick={() =>
                  briefingDownload(id).catch((e) => fail(e.message))
                }
              >
                <Download size={14} />
                Download HTML
              </button>
            )}
          </div>
          <small>
            v{deck.revision} · {ownerName(deck.actor, book)} ·{" "}
            {utc(deck.created_at)}
            {deck.source && " · Decision " + deck.source.id}
          </small>
          {error && <p role="alert">{error}</p>}
          {canEdit && slide.notes && (
            <p className="bs-note">
              <b>Speaker notes · editors only</b>
              <br />
              {slide.notes}
            </p>
          )}
          {publisher && !published && latest && (
            <div className="row wrap">
              <label className="row">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={reviewed}
                  onChange={(e) => {
                    approve(e.target.checked);
                    renew(crypto.randomUUID());
                  }}
                />
                I reviewed all {deck.count} slides for this workspace.
              </label>
              <button
                className="agency-primary right"
                disabled={busy || !reviewed}
                onClick={() => submit("publish")}
              >
                Publish briefing
              </button>
            </div>
          )}
        </div>
      </section>
      {canEdit && (
        <section className="panel rv-panel">
          <header>
            <MessageSquare size={16} />
            <h2>Editor feedback</h2>
            <small>
              v{deck.revision} · Slide {index + 1}
            </small>
          </header>
          <div className="rv-block">
            <small>
              Comments stay on this exact revision and slide. The latest 50
              comments per revision are available.
            </small>
            {comments.map((c) => (
              <div key={c.id}>
                <small>
                  {ownerName(c.actor, book)} · {utc(c.created_at)}
                </small>
                <p className="bs-note">{c.note}</p>
              </div>
            ))}
            <textarea
              aria-label="Slide feedback"
              disabled={busy}
              placeholder="Leave feedback for the editors"
              maxLength={500}
              value={note}
              onChange={(e) => {
                write(e.target.value);
                renew(crypto.randomUUID());
              }}
            />
            <button
              disabled={busy || !note.trim()}
              className="right"
              onClick={() => submit("comments")}
            >
              Add comment
            </button>
          </div>
        </section>
      )}
      {show && (
        <Present
          member={book.member}
          deck={deck}
          portal={portal}
          publisher={publisher}
          start={index}
          close={() => present(false)}
          refresh={refresh}
        />
      )}
    </div>
  );
}

export default function Studio(props: Props) {
  const { book, portal, canEdit } = props;
  const [id, select] = useState("");
  const [editor, open] = useState<
    { base?: Detail; initial?: Saved } | undefined
  >(() => (props.initial && canEdit ? { initial: props.initial } : undefined));
  const [term, type] = useState("");
  const [q, search] = useState("");
  const [group, filter] = useState("current");
  const [page, go] = useState(1);
  const url =
    path + "/library?" + new URLSearchParams({ q, group, page: String(page) });
  const list = useQuery({
    queryKey: ["agency-library", book.member, book.watermark, url],
    queryFn: () => api<{ total: number; page: number; items: Summary[] }>(url),
    retry: false,
  });
  const active = id || list.data?.items[0]?.id;
  function reset() {
    select("");
    go(1);
  }
  function refresh() {
    void list.refetch();
    props.refresh();
  }
  return (
    <div className="bs rv rv-stack">
      {editor ? (
        <Editor
          book={book}
          portal={portal}
          initial={editor.initial}
          base={editor.base}
          saved={(next) => {
            select(next);
            open(undefined);
            refresh();
          }}
          cancel={() => open(undefined)}
        />
      ) : (
        <div className="bs-workspace">
          <section className="panel rv-panel">
            <header>
              <BookOpen size={17} />
              <h2>Briefings</h2>
              {canEdit && (
                <button
                  className="agency-primary right"
                  onClick={() => open({})}
                >
                  <Plus size={14} />
                  New briefing
                </button>
              )}
            </header>
            <form
              className="rv-block bs-search"
              onSubmit={(e) => {
                e.preventDefault();
                search(term.trim());
                reset();
              }}
            >
              <select
                aria-label="Library view"
                value={group}
                onChange={(e) => {
                  filter(e.target.value);
                  reset();
                }}
              >
                <option value="current">Current versions</option>
                <option value="published">Latest publications</option>
                {canEdit && <option value="drafts">Current drafts</option>}
                <option value="history">All revisions</option>
              </select>
              <div>
                <input
                  type="search"
                  aria-label="Search briefings"
                  value={term}
                  maxLength={100}
                  placeholder="Title or slide text"
                  onChange={(e) => type(e.target.value)}
                />
                <button>Search</button>
              </div>
            </form>
            <div className="rv-block bs-library">
              {list.isError ? (
                <p role="alert">{list.error.message}</p>
              ) : list.isPending ? (
                <p>Opening library…</p>
              ) : list.data.items.length ? (
                <>
                  <small>
                    {list.data.total} results ·{" "}
                    {canEdit ? "Drafts and publications" : "Published"}
                  </small>
                  {list.data.items.map((item) => (
                    <button
                      key={item.id}
                      aria-pressed={item.id === active}
                      onClick={() => select(item.id)}
                    >
                      <b>{item.title}</b>
                      <small>
                        {item.state} · v{item.revision} · {item.count} slides
                      </small>
                      <small>{utc(item.created_at)}</small>
                    </button>
                  ))}
                </>
              ) : (
                <small>
                  {q || group !== "current"
                    ? "No matching briefings."
                    : canEdit
                      ? "No briefings yet."
                      : "No published briefings yet."}
                </small>
              )}
            </div>
            {list.data && (
              <Pages
                count={list.data.total}
                offset={(list.data.page - 1) * pageSize}
                set={(offset) => {
                  select("");
                  go(1 + offset / pageSize);
                }}
              />
            )}
          </section>
          {active ? (
            <Review
              key={active}
              {...props}
              id={active}
              select={select}
              edit={(deck) =>
                open({
                  base:
                    deck.history[0].id === deck.id ? deck : { ...deck, id: "" },
                })
              }
              refresh={refresh}
            />
          ) : (
            <section className="panel rv-block bs-empty">
              <Presentation size={36} />
              <h2>Shift briefings for {portal}</h2>
              <p>
                {canEdit
                  ? "Build a slide deck from a saved decision or start with a written update. Editors can review each slide before a publisher shares it."
                  : "Published slides will appear here. Open a briefing to read at your pace or follow a presenter."}
              </p>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
