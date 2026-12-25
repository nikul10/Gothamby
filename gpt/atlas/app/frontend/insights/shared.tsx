import type { Book, Entry } from "../agency";
import { ChevronLeft, ChevronRight } from "lucide-react";
export type Props = { book: Book; pick: (row: Entry) => void };
export const short = (row: Entry) => row.stream_id.slice(0, 8).toUpperCase();
export const utc = (time: string) =>
  time.slice(0, 19).replace("T", " ") + " UTC";
export function Facts({
  items,
}: {
  items: [string, number | string, string][];
}) {
  return (
    <div className="agency-metrics panel ins-facts">
      {items.map(([name, value, caption]) => (
        <div key={name}>
          <small>{name}</small>
          <strong>{value}</strong>
          <small>{caption}</small>
        </div>
      ))}
    </div>
  );
}
export const pageSize = 12;
export function Pages({
  count,
  offset,
  set,
}: {
  count: number;
  offset: number;
  set: (v: number) => void;
}) {
  if (count <= pageSize) return null;
  return (
    <div className="row ins-pages">
      <button
        aria-label="Previous results"
        disabled={!offset}
        onClick={() => set(offset - pageSize)}
      >
        <ChevronLeft size={16} />
      </button>
      <small>
        {offset + 1}–{Math.min(count, offset + pageSize)} of {count}
      </small>
      <button
        aria-label="Next results"
        disabled={offset + pageSize >= count}
        onClick={() => set(offset + pageSize)}
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
export const clampPage = (count: number, offset: number) =>
  Math.min(offset, Math.floor(Math.max(0, count - 1) / pageSize) * pageSize);
