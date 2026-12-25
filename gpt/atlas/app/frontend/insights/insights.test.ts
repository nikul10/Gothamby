import { it, expect } from "vitest";
import { findExhibits, deskStats, inventory, duration } from "./metrics";
import { schedule, type Rule } from "./planner";
import type { Book, Entry } from "../agency";

const now = Date.UTC(2026, 0, 1, 12);
const stamp = (minutes: number) =>
  new Date(now + minutes * 60000).toISOString();
const files = ["a", "b", "c"].map((id): Entry => ({
  id,
  stream_id: id,
  title: id,
  created_at: stamp(0),
  revision: 3,
  body: { state: "Open", action: "Register exhibit", note: "", by: "me" },
}));
const times = files.map((f, i) => ({
  stream_id: f.id,
  opened: stamp(-40),
  assigned: i < 2 ? stamp(-30 + 10 * i) : null,
  revision: f.revision,
  moves: 1,
}));
const data = { now: stamp(0), times };
it("counts the target boundary and excludes pending waits from completed times", () => {
  const stats = deskStats(files, data, 10)!;
  expect(stats).toMatchObject({
    met: 1,
    assigned: 2,
    median: 15 * 60000,
    p90: 20 * 60000,
    overdue: 1,
  });
  expect(stats.sorted.map((s) => s.row.id)).toEqual(["c", "b", "a"]);
  expect(duration(stats.sorted[0].wait)).toBe("40 min");
  expect(deskStats(files.slice(2), data, 60)).toMatchObject({
    median: null,
    p90: null,
    overdue: 0,
  });
});
it("does not combine register and timing data from different revisions", () => {
  expect(deskStats(files, { ...data, times: times.slice(1) }, 10)).toBeNull();
  expect(deskStats([{ ...files[0], revision: 4 }], data, 10)).toBeNull();
});
it("flags repeated labels without mixing file references or changing holder", () => {
  const items = files.map((r, i) => ({
    ...r,
    body: {
      ...r.body,
      exhibits: [
        {
          seal: i === 2 ? "Y" : "X",
          description: "Training",
          holder: "a",
          pending: i === 1 ? "gone" : undefined,
        },
      ],
    },
  }));
  const book: Book = {
    items,
    member: "a",
    custodians: [{ id: "a", label: "A" }],
    owners: [],
    categories: [],
    desks: [],
    families: [],
    partial: false,
    watermark: 4,
  };
  const index = inventory(book);
  expect(index.map((x) => x.key)).toEqual(["b/0", "a/0", "c/0"]);
  expect(index.filter((x) => x.repeated)).toHaveLength(2);
  expect(index[0]).toMatchObject({
    unavailable: true,
    holder: "a",
    pending: "gone",
  });
  expect(index[2].unavailable).toBe(false);
  expect(findExhibits(index, "a", "Repeated labels", " x ").length).toBe(2);
  expect(
    findExhibits(index, "a", "All seals", "UNAVAILABLE").map((x) => x.key),
  ).toEqual(["b/0"]);
  expect(findExhibits(index, "a", "My receipts", "")).toHaveLength(0);
});

const jobs = [7, 3, 4, 2, 8, 1].map((hours, i) => ({
  id: String(i),
  hours,
  title: "Unit " + i,
  family: i === 0 ? "Transport" : "Water",
}));
it("schedules whole repairs only once in non-overlapping slots across multiple bays", () => {
  const rules: Rule[] = ["Quick returns", "Long jobs first", "Family first"];
  for (const rule of rules)
    for (const hours of [1, 5, 8, 12, 72])
      for (const bays of [1, 2, 6]) {
        const plan = schedule(
          jobs,
          bays,
          hours,
          rule,
          "Transport",
          new Set(["2"]),
        );
        const ends = Array(bays).fill(0);
        for (const s of plan.slots) {
          expect(s.start).toEqual(ends[s.bay]);
          expect(s.end - s.start).toBe(s.hours);
          expect(s.end).toBeLessThanOrEqual(hours);
          expect(s.id).not.toBe("2");
          ends[s.bay] = s.end;
        }
        expect(plan.used).toBe(ends.reduce((a, b) => a + b));
        expect(
          [
            ...plan.slots.map((s) => s.id),
            ...plan.remaining.map((s) => s.job.id),
          ].sort(),
        ).toEqual(jobs.map((j) => j.id));
      }
});
it("shows when family priority trades returns for focus and leaves source jobs untouched", () => {
  const quick = schedule(jobs, 1, 8, "Quick returns", "Transport", new Set());
  const focus = schedule(jobs, 1, 8, "Family first", "Transport", new Set());
  expect(quick.slots.map((s) => s.hours)).toEqual([1, 2, 3]);
  expect(focus.slots.map((s) => s.hours)).toEqual([7, 1]);
  expect(focus.focus).toBe(1);
  expect(focus.utilization).toBe(100);
  expect(jobs.map((j) => j.hours)).toEqual([7, 3, 4, 2, 8, 1]);
});
it("rejects duplicated jobs and impossible workshop inputs", () => {
  expect(() =>
    schedule([...jobs, jobs[0]], 2, 8, "Quick returns", "Water", new Set()),
  ).toThrow();
  expect(() =>
    schedule(jobs, 0, 72, "Quick returns", "Water", new Set()),
  ).toThrow();
  expect(() =>
    schedule(jobs, 2, 73, "Quick returns", "Water", new Set()),
  ).toThrow();
  expect(
    schedule([], 1, 8, "Quick returns", "Water", new Set()).utilization,
  ).toBe(0);
});
