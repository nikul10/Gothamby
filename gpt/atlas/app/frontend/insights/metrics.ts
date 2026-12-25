import type { Book, Entry } from "../agency";

export type DeskReport = {
  now: string;
  times: {
    stream_id: string;
    opened: string;
    assigned: string | null;
    moves: number;
    revision: number;
  }[];
};

export function deskStats(rows: Entry[], data: DeskReport, minutes: number) {
  const facts = new Map(data.times.map((f) => [f.stream_id, f]));
  const target = minutes * 60000;
  const records = rows.map((row) => {
    const f = facts.get(row.stream_id);
    if (!f || f.revision !== row.revision) return null;
    const wait = Math.max(
      0,
      Date.parse(f.assigned ?? data.now) - Date.parse(f.opened),
    );
    return {
      row,
      wait,
      late: wait > target,
      waiting: !f.assigned,
      moves: f.moves,
      opened: f.opened,
    };
  });
  if (records.some((r) => !r)) return null;
  const sorted = records
    .filter((r) => r !== null)
    .sort(
      (a, b) =>
        Number(b.waiting) - Number(a.waiting) ||
        b.wait - a.wait ||
        a.row.id.localeCompare(b.row.id),
    );
  const times = sorted
    .filter((a) => !a.waiting)
    .map((a) => a.wait)
    .sort((a, b) => a - b);
  const mid = Math.floor(times.length / 2);
  return {
    sorted,
    median: !times.length
      ? null
      : times.length % 2
        ? times[mid]
        : (times[mid] + times[mid - 1]) / 2,
    p90: times.length ? times[Math.ceil(times.length * 0.9) - 1] : null,
    assigned: times.length,
    met: times.filter((t) => t <= target).length,
    overdue: sorted.filter((a) => a.waiting && a.late).length,
  };
}
export function duration(ms: number | null) {
  if (ms === null) return "—";
  if (ms < 1000) return "<1 s";
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return seconds + " s";
  const min = Math.floor(seconds / 60);
  if (min < 60) return min + " min";
  if (min < 1440) return Math.floor(min / 60) + " h " + (min % 60) + " m";
  return Math.floor(min / 1440) + " d " + Math.floor((min % 1440) / 60) + " h";
}

export function inventory(book: Book) {
  const names = new Map(
    book.custodians.map((c) => [
      c.id,
      c.id === book.member ? "you" : c.label.toLowerCase(),
    ]),
  );
  const seals = new Map<string, number>();
  for (const row of book.items)
    for (const e of row.body.exhibits ?? [])
      seals.set(e.seal, (seals.get(e.seal) ?? 0) + 1);
  const list = book.items.flatMap((row) => {
    const file = (row.title + " " + row.stream_id).toLowerCase();
    return (row.body.exhibits ?? []).map((e, position) => {
      const holder = names.get(e.holder);
      const recipient = e.pending ? names.get(e.pending) : "";
      return {
        ...e,
        row,
        position,
        key: row.stream_id + "/" + position,
        unavailable: holder === undefined || recipient === undefined,
        repeated: seals.get(e.seal)! > 1,
        file,
        label: (e.seal + " " + e.description).toLowerCase(),
        parties:
          (holder ?? "unavailable member") +
          " " +
          (recipient ?? "unavailable member"),
      };
    });
  });
  return list.sort(
    (a, b) =>
      Number(!!b.pending) - Number(!!a.pending) ||
      a.seal.localeCompare(b.seal) ||
      a.key.localeCompare(b.key),
  );
}

export function findExhibits(
  all: ReturnType<typeof inventory>,
  member: string,
  filter: string,
  term: string,
) {
  const q = term.trim().toLowerCase();
  if (!q && filter === "All seals") return all;
  return all.filter(
    (x) =>
      (filter === "All seals" ||
        (filter === "My receipts" && x.pending === member) ||
        (filter === "In transfer" && x.pending) ||
        (filter === "Repeated labels" && x.repeated) ||
        (filter === "Unavailable member" && x.unavailable) ||
        (filter === "Held by me" && x.holder === member)) &&
      (!q ||
        x.label.includes(q) ||
        x.file.includes(q) ||
        x.parties.includes(q)),
  );
}
