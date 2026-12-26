import { it, expect } from "vitest";
import { move, newSlide, sourceFor, changes } from "./model";
it("moves a slide with its notes and leaves the original version alone", () => {
  const before = [
    { ...newSlide(), notes: "Only here" },
    newSlide("comparison"),
    newSlide("stress"),
  ];
  const after = move(before, 0, 2);
  expect(after[2].notes).toBe("Only here");
  expect(before[0].notes).toBe("Only here");
  expect(move(before, 0, -1)).toBe(before);
  expect(move(before, 2, 3)).toBe(before);
});
it("keeps the decision note and author out of the preview source", () => {
  const source = sourceFor({
    id: "saved",
    actor: "private",
    choice: "A",
    created_at: "today",
    note: "private",
    snapshot: {
      roster: null,
      at: "today",
      watermark: 2,
      plans: [],
      counts: { total: 3, reviews: 2, handovers: 1, escalated: 0, overdue: 1 },
    },
  });
  expect(source).toEqual({
    id: "saved",
    choice: "A",
    at: "today",
    offline: true,
    total: 3,
    plans: [],
  });
});
it("compares each visible field by position and handles added slides", () => {
  const a = {
    title: "Shift",
    state: "Draft" as const,
    slides: [newSlide()],
    source: null,
  };
  const b = {
    ...a,
    slides: [{ ...a.slides[0], content: "Update" }, newSlide("comparison")],
  };
  expect(changes(a, b).map((d) => d.label)).toEqual([
    "Slide 1 · Audience text",
    "Slide 2 · Heading",
    "Slide 2 · Layout",
  ]);
  expect(changes(a, a)).toEqual([]);
});
