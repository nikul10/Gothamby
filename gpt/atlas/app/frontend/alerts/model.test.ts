import { expect, it } from "vitest";
import { actions } from "./model";
it("limits review decisions to the current claimant", () => {
  const item = { state: "Claimed" as const, owner: "a", escalation: null };
  expect(actions(item, "a", "analyst")).toEqual([
    "Review",
    "Release",
    "Escalate",
    "Assign",
  ]);
  expect(actions(item, "b", "analyst")).toEqual(["Escalate"]);
  expect(actions(item, "b", "publisher")).toEqual([
    "Release",
    "Escalate",
    "Assign",
  ]);
  expect(actions(item, "a", "reader")).toEqual([]);
});
it("keeps reader, steward and administrator access read-only", () => {
  for (const state of ["Unclaimed", "Reviewed"] as const) {
    for (const role of ["reader", "steward", "administrator"])
      expect(
        actions({ state, owner: null, escalation: null }, "a", role),
      ).toEqual([]);
    expect(
      actions({ state, owner: null, escalation: null }, "a", "analyst"),
    ).toEqual(
      state === "Unclaimed" ? ["Claim", "Escalate", "Assign"] : ["Reopen"],
    );
  }
});
it("requires publisher clearance before reviewing an escalated alert", () => {
  const row = { state: "Claimed" as const, owner: "a", escalation: "Verify" };
  expect(actions(row, "a", "analyst")).toEqual(["Release", "Assign"]);
  expect(actions(row, "a", "publisher")).toEqual([
    "Release",
    "Clear",
    "Assign",
  ]);
});
