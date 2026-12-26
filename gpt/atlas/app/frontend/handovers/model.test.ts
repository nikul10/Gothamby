import { it, expect } from "vitest";
import { combine, reference, responseOptions, type Brief } from "./model";
import type { Alert } from "../alerts/model";
const brief: Brief = {
  id: "a",
  stream_id: "s",
  title: "Exercise",
  created_at: "",
  revision: 1,
  state: "Pending",
  sender: "one",
  recipient: "two",
  actor: "one",
  count: 1,
  hours: 0,
  due: null,
  timing: null,
};
const entry: Alert = {
  id: "x",
  stream_id: "f",
  title: "Exercise",
  created_at: "",
  revision: 1,
  rules: ["urgent"],
  owner: null,
  note: "Note",
  state: "Unclaimed",
  due: null,
  task: null,
  detail: "Desk",
  decision_id: null,
  escalation: null,
};
it("caps selection across pages while allowing updated versions of selected alerts", () => {
  const rows = combine(
    [],
    Array.from({ length: 17 }, (_, i) => ({ ...entry, stream_id: String(i) })),
  );
  expect(rows.length).toBe(12);
  const next = combine(rows, [
    { ...entry, id: "changed", stream_id: "3" },
    entry,
  ]);
  expect(next).toHaveLength(12);
  expect(next[3].id).toBe("changed");
  expect(rows[3].id).toBe("x");
  expect(Object.keys(reference(entry)).sort()).toEqual([
    "decision_id",
    "id",
    "owner",
    "rules",
    "stream_id",
  ]);
});
it("only offers acknowledgement to the intended recipient on unchanged briefs", () => {
  expect(responseOptions(brief, "two", false)).toEqual([
    "Acknowledge",
    "Return",
  ]);
  expect(responseOptions(brief, "two", true)).toEqual(["Return"]);
  expect(responseOptions(brief, "one", true)).toEqual(["Withdraw"]);
  expect(responseOptions(brief, "other", false)).toEqual([]);
  expect(responseOptions({ ...brief, state: "Returned" }, "one", true)).toEqual(
    ["Correct"],
  );
  expect(
    responseOptions({ ...brief, state: "Acknowledged" }, "two", false),
  ).toEqual([]);
});
