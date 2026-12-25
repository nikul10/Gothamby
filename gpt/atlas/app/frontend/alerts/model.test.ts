import { expect, it } from "vitest";
import { actions } from "./model";
it("limits review decisions to the current claimant", () => {
  const item = { state: "Claimed" as const, owner: "a" };
  expect(actions(item, "a", "analyst")).toEqual(["Review", "Release"]);
  expect(actions(item, "b", "analyst")).toEqual([]);
  expect(actions(item, "b", "publisher")).toEqual(["Release"]);
  expect(actions(item, "a", "reader")).toEqual([]);
});
it("keeps reader, steward and administrator access read-only", () => {
  for (const state of ["Unclaimed", "Reviewed"] as const) {
    for (const role of ["reader", "steward", "administrator"])
      expect(actions({ state, owner: null }, "a", role)).toEqual([]);
    expect(actions({ state, owner: null }, "a", "analyst")).toEqual([
      state === "Unclaimed" ? "Claim" : "Reopen",
    ]);
  }
});
