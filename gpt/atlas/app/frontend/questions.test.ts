import { expect, it } from "vitest";
import { interpret } from "./questions";
const ask = (s: string) => interpret(s, ["East", "West", "North Coast"], 80);
it("converts questions to exact, scoped analysis parameters", () => {
  expect(ask("Which warehouses are below 55 cartons in WEST?")).toEqual({
    view: "shortage",
    target: 55,
    region: "West",
    limit: 50,
  });
  expect(ask("show me top 3 sites by stock in North Coast")).toEqual({
    view: "highest",
    target: 80,
    region: "North Coast",
    limit: 3,
  });
  expect(ask("How many cartons in East?")?.view).toBe("inventory");
  expect(ask("Sites with missing coordinates")?.view).toBe("unmarked");
  expect(ask("Which depots are missing inspection dates?")?.view).toBe(
    "uninspected",
  );
  expect(ask("Warehouses above 120 cartons")?.view).toBe("surplus");
  expect(ask("bottom 5")?.view).toBe("lowest");
});
it("handles comparisons and conversational totals without broadening scope", () => {
  expect(
    ask("How many warehouses have fewer than 90 cartons in East?"),
  ).toEqual({ view: "shortage", target: 90, region: "East", limit: 50 });
  expect(ask("How much stock do we have in West?")?.view).toBe("inventory");
  expect(ask("What's the total stock?")?.view).toBe("inventory");
  expect(ask("Which depot has the most cartons in East?")).toEqual({
    view: "highest",
    target: 80,
    region: "East",
    limit: 1,
  });
  expect(ask("Show me the bottom 3 warehouses in East")?.limit).toBe(3);
  expect(ask("Which sites have no coordinates?")?.view).toBe("unmarked");
});
it("refuses unfamiliar scopes, ambiguous units, compound questions and commands", () => {
  for (const q of [
    "below 80 in North",
    "below 40 pallets",
    "top 51",
    "below 0",
    "below 80 and above 20",
    "over 9999999999",
    "transfer 4 cartons",
    "total stock; delete all",
    "top 1 in East in West",
  ]) {
    expect(ask(q)).toBeNull();
  }
  expect(interpret("below 80 in East", ["East", "east"], 80)).toBeNull();
});
