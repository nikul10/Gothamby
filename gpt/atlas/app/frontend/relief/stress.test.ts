import { it, expect } from "vitest";
import { defaults } from "./model";
import { compare, intervals } from "./stress";

const full = { unmet: 0, shortage_hours: 0, gaps: [], overflow: 12 };
const short = { unmet: 5, shortage_hours: 1, gaps: [2], overflow: 0 };
const grid = [
  { outage: 6, delay: 0, original: full, contingency: full },
  { outage: 12, delay: 0, original: short, contingency: full },
  { outage: 24, delay: 0, original: short, contingency: short },
];
it("counts fully covered cases and selects the correct boundary when timing exceeds the horizon", () => {
  const result = compare(grid, {
    ...defaults,
    hours: 24,
    outage: 72,
    delay: 72,
    arrival: 24,
  });
  expect(result.covered).toBe(2);
  expect(result.original).toBe(1);
  expect(result.focus).toBe(grid[2]);
  expect(result.worst).toBe(grid[2]);
  expect(result.delays).toEqual([0]);
  expect(compare(grid, { ...defaults, delivery: 0 }).focus).toBe(grid[1]);
});
it("uses half-open shortage intervals through the last hour", () => {
  expect(intervals([0, 1, 2, 4, 8, 9, 71])).toBe(
    "+0 to +3 h, +4 to +5 h, +8 to +10 h, +71 to +72 h",
  );
  expect(intervals([])).toBe("");
});
