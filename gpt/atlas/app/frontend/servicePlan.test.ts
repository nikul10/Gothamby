import { it, expect } from "vitest";
import { servicePlan } from "./servicePlan";
const jobs = [7, 3, 4, 1].map((hours, i) => ({
  hours,
  id: String(i),
  title: "Unit " + i,
  family: i === 0 ? "Medical" : "Power",
}));
it("maximizes whole units without spending beyond the selected hours", () => {
  for (let budget = 0; budget <= 15; budget++) {
    const { used, selected } = servicePlan(jobs, budget);
    const counts = Array.from({ length: 16 }, (_, mask) =>
      jobs.filter((_, i) => mask & (1 << i)),
    )
      .filter((items) => items.reduce((n, r) => n + r.hours, 0) <= budget)
      .map((r) => r.length);
    expect(selected.length).toBe(Math.max(...counts));
    expect(used).toBeLessThanOrEqual(budget);
  }
});
it("prioritizes a family, uses spare hours, skips unaffordable work and leaves inputs untouched", () => {
  expect(servicePlan(jobs, 8, "Medical").selected.map((j) => j.hours)).toEqual([
    7, 1,
  ]);
  expect(servicePlan(jobs, 6, "Medical").selected.map((j) => j.hours)).toEqual([
    1, 3,
  ]);
  expect(servicePlan(jobs, 8).selected.map((j) => j.hours)).toEqual([1, 3, 4]);
  expect(jobs.map((j) => j.hours)).toEqual([7, 3, 4, 1]);
  expect(() => servicePlan(jobs, -2)).toThrow();
});
