import { it, expect } from "vitest";
import { bounds, percent, duration } from "./metrics";

it("separates missing outcomes from zero on time and very fast completions", () => {
  expect(percent(0, 0)).toBe("—");
  expect(percent(0, 12)).toBe("0%");
  expect(percent(2, 3)).toBe("66.7%");
  expect(duration(null)).toBe("—");
  expect(duration(0)).toBe("<1 min");
  expect(duration(90)).toBe("1.5 h");
  expect(duration(2160)).toBe("1.5 d");
});
it("keeps UTC cutoffs adjacent over daylight savings and leap days", () => {
  const now = "2024-03-12T12:34:56.432Z";
  expect(bounds(now, 14)).toEqual(["2024-02-27T12:34:56.432Z", now]);
  expect(bounds(now, 14, true)[1]).toBe(bounds(now, 14)[0]);
});
