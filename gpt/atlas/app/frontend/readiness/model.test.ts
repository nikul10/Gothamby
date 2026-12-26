import { describe, it, expect } from "vitest";
import { assumptions, defaults, difference, duration } from "./model";
const original = {
  ...defaults[0],
  minutes: 125,
  finish: 125,
  remaining: 2,
  completed: 2,
  missed: 1,
  hourly: [2],
};
describe("Readiness projections", () => {
  it("replays only the saved assumptions", () => {
    expect(assumptions(original)).toEqual(defaults[0]);
    expect(assumptions(original)).not.toBe(original);
  });
  it("reports equal totals separately from faster clearance", () => {
    expect(difference(original, { ...original, finish: 60 })).toBe(
      "Same completion count · 1h 5m earlier to clear the queue",
    );
    expect(difference(original, { ...original, completed: 1 })).toContain(
      "1 fewer completed",
    );
    expect([0, 45, 60, 125].map(duration)).toEqual([
      "0m",
      "45m",
      "1h",
      "2h 5m",
    ]);
  });
});
