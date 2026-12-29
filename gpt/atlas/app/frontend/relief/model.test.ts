import { expect, it } from "vitest";
import { defaults, events, firstGap, pathFor, timeAt } from "./model";
const point = { stock: 0, production: 0, missing: 0, delivered: 0, ready: 1 };
const forecast = {
  points: [
    point,
    { ...point, missing: 5 },
    { ...point, delivered: 16, ready: 2 },
  ],
  unmet: 5,
  shortage_hours: 1,
  overflow: 0,
};
it("distinguishes exact depletion from missed demand and reports simultaneous changes", () => {
  expect(firstGap(forecast)).toBe(1);
  expect(firstGap({ ...forecast, points: [point] })).toBe(-1);
  expect(
    events({
      at: "",
      watermark: 0,
      settings: { ...defaults, outage: 2 },
      equipment: [],
      baseline: forecast,
      disruption: forecast,
    }),
  ).toEqual([
    { hour: 1, label: "Shortfall begins" },
    { hour: 2, label: "Delivery · 16 L" },
    { hour: 2, label: "Power restored" },
    { hour: 2, label: "Water units returned · 1" },
    { hour: 2, label: "Demand met again" },
  ]);
});
it("preserves elapsed time at the spring clock change and supports fractional offsets", () => {
  const at = "2026-03-08T06:00:00Z";
  expect(timeAt(at, 0, "America/New_York")).toContain("01:00");
  expect(timeAt(at, 1, "America/New_York")).toContain("03:00");
  expect(timeAt(at, 1, "Asia/Kathmandu")).toContain("12:45");
});
it("draws the starting level before the first interval and plots the final stock", () => {
  expect(pathFor([point, { ...point, stock: 100 }], 50, 100)).toEqual(
    "M0 100 L500 200 L1000 0",
  );
});
