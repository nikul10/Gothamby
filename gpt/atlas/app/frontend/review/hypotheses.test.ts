import { it, expect } from "vitest";
import {
  blank,
  compare,
  sensitivity,
  complete,
  type Rating,
} from "./hypotheses";
const draft = blank("CID", {
  id: "r",
  title: "Test",
  revision: 2,
  stream_id: "a",
  created_at: "",
});
const row = (stream_id: string, ...ratings: Rating[]) => ({
  ...draft.rows[0],
  stream_id,
  ratings,
  note: "Checked",
});
it("counts multiple revisions of a source only once and removes them together", () => {
  const rows = [
    row("a", "Conflicts", "Supports"),
    row("a", "Conflicts", "Neutral"),
    row("b", "Neutral", "Conflicts"),
  ];
  expect(compare(rows, 2).conflicts).toEqual([1, 1]);
  expect(compare(rows, 2).result).toBe("No separation");
  expect(
    sensitivity(rows, 2).map((x) => [x.labels, x.outcome.result, x.changes]),
  ).toEqual([
    ["E1 + E2", "H1", true],
    ["E3", "H2", true],
  ]);
});
it("withholds incomplete and unclear rows and never ranks by supporting votes", () => {
  const rows = [row("a", "Conflicts", ""), row("b", "Unclear", "Conflicts")];
  expect(compare(rows, 2)).toMatchObject({
    skipped: 2,
    pending: 1,
    result: "Awaiting evidence",
  });
  expect(compare([...rows, row("c", "Supports", "Neutral")], 2).result).toBe(
    "No separation",
  );
});
it("shows partial ties, neutral exclusions and sensitivity to a single conflicting source", () => {
  const rows = [
    row("a", "Neutral", "Conflicts", "Supports"),
    row("b", "Neutral", "Neutral", "Neutral"),
  ];
  expect(compare(rows, 3).result).toBe("H1 / H3");
  expect(sensitivity(rows, 3).map((x) => x.changes)).toEqual([true, false]);
});
it("requires a judgment, an information gap, distinct hypotheses and complete ratings", () => {
  const valid = {
    ...draft,
    confidence: "Low",
    judgment: "Inconclusive",
    gap: "Receipt missing",
    rows: [row("a", "Neutral", "Unclear")],
  };
  expect(complete(valid)).toBe(true);
  for (const edit of [
    { hypotheses: ["One", " ONE "] },
    { judgment: " " },
    { gap: " " },
    { rows: [] },
    { rows: [row("a", "Neutral", "")] },
  ]) {
    expect(complete({ ...valid, ...edit })).toBe(false);
  }
});
