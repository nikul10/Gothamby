import { useState } from "react";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Network,
  FileText,
  Video,
  Layers,
  ClipboardCheck,
  Link2,
  FolderOpen,
} from "lucide-react";
import { layout, keyOf, type ReviewData, type Open } from "./model";
const icons: Record<string, typeof FileText> = {
  Record: FolderOpen,
  Video,
  Document: FileText,
  Task: ClipboardCheck,
  Exhibit: Layers,
};
export default function Graph({
  data,
  open,
  follow,
}: {
  data: ReviewData;
  open: Open;
  follow: Open;
}) {
  const [text, search] = useState("");
  const [filter, set] = useState("All");
  const [page, go] = useState(0);
  const [key, select] = useState("");
  const { record, connections } = data;
  const matches = connections.filter(
    (c) =>
      (filter === "All" || filter === c.type) &&
      [c.label, c.relation, c.detail, c.type]
        .join(" ")
        .toLowerCase()
        .includes(text.trim().toLowerCase()),
  );
  const max = Math.max(0, Math.ceil(matches.length / 6) - 1);
  const current = Math.min(max, page);
  const shown = matches.slice(current * 6, current * 6 + 6);
  const active = shown.find((e) => keyOf(e) === key) ?? shown[0];
  const nodes = layout(shown);
  return (
    <div className="rv-split">
      <section className="panel rv-panel">
        <header>
          <Network size={18} />
          <h2>Knowledge graph</h2>
          <small>{matches.length} links</small>
          <input
            type="search"
            className="rv-node-search"
            aria-label="Find connections"
            value={text}
            onChange={(e) => {
              search(e.target.value);
              go(0);
              select("");
            }}
            placeholder="Find connections"
          />
          <select
            aria-label="Relationship type"
            className="right"
            value={filter}
            onChange={(e) => {
              set(e.target.value);
              go(0);
              select("");
            }}
          >
            {["All", ...new Set(connections.map((x) => x.type))].map((type) => (
              <option key={type} value={type}>
                {type === "All" ? "All links" : type}
              </option>
            ))}
          </select>
        </header>
        <div className="rv-network">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {nodes.map(({ edge, path }) => (
              <path
                key={keyOf(edge)}
                className={edge === active ? "selected" : ""}
                d={path}
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
          <button className="rv-node rv-root" onClick={() => open(record.id)}>
            <small>
              <Network size={14} />
              Focus · r{record.revision}
            </small>
            <b>{record.title}</b>
            <small>{record.stream_id.slice(0, 8).toUpperCase()}</small>
          </button>
          {nodes.map(({ edge, x, y }) => {
            const Icon = icons[edge.type] ?? Link2;
            return (
              <button
                key={keyOf(edge)}
                className="rv-node"
                style={{ top: y + "%", left: x + "%" }}
                aria-pressed={edge === active}
                onClick={() => select(keyOf(edge))}
              >
                <small>
                  <Icon size={14} />
                  {edge.type}
                </small>
                <b>{edge.label}</b>
                <small>{edge.relation}</small>
              </button>
            );
          })}
        </div>
        <footer className="row wrap">
          <small>Choose a node to inspect the link.</small>
          {max > 0 && (
            <div className="row right">
              <button
                disabled={!current}
                aria-label="Previous links"
                onClick={() => go(current - 1)}
              >
                <ChevronLeft size={14} />
              </button>
              <small>
                {current + 1} / {max + 1}
              </small>
              <button
                disabled={current === max}
                aria-label="Next links"
                onClick={() => go(current + 1)}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </footer>
      </section>
      <section className="panel rv-panel rv-side">
        <header>
          <Link2 size={16} />
          <h2>Link details</h2>
        </header>
        {active ? (
          <div className="rv-block">
            <small className="mono">
              {active.type} / {active.relation}
            </small>
            <h3>{active.label}</h3>
            <p>{active.detail}</p>
            <small>
              {active.stream_id.slice(0, 8).toUpperCase()} · Revision{" "}
              {active.revision}
            </small>
            {active.type === "Record" && (
              <>
                <p>
                  These records share a field value. Verify any relationship
                  separately.
                </p>
                <button
                  className="agency-primary"
                  onClick={() => follow(active.stream_id)}
                >
                  Follow record <ArrowUpRight size={14} />
                </button>
              </>
            )}
            <button onClick={() => open(active.id)}>
              Inspect source <ArrowUpRight size={14} />
            </button>
          </div>
        ) : (
          <p>No matching links. Clear the search or choose All links.</p>
        )}
        <details>
          <summary>Which links appear?</summary>
          <p>
            Current fields, the latest follow-up, up to 12 pinned documents, six
            video notes and 12 current records with a matching category, desk,
            seal label or equipment family. A repeated label does not establish
            shared custody.
          </p>
        </details>
      </section>
    </div>
  );
}
