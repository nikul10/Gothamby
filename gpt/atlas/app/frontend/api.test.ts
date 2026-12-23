import { expect, it } from "vitest";
import { selectRows, total, type Item } from "./api";
const objects = Array.from(
  { length: 20 },
  (_, i) =>
    ({
      id: String(i),
      kind: "warehouse",
      code: "W" + String(i + 1).padStart(2, "0"),
      name: "Depot " + (i + 1),
      region: i < 10 ? "West" : "East",
      cartons: (i + 1) * 10,
      inspection: "",
      point: null,
      revision: 1,
    }) satisfies Item,
);
it("reconciles West, East and global totals", () => {
  expect(total(selectRows(objects, "", "West", ""))).toBe(550);
  expect(total(selectRows(objects, "", "East", ""))).toBe(1550);
  expect(total(objects)).toBe(2100);
});
it("uses an inclusive minimum and matches codes without case sensitivity", () => {
  expect(selectRows(objects, "", "", "150").map((x) => x.code)).toEqual([
    "W15",
    "W16",
    "W17",
    "W18",
    "W19",
    "W20",
  ]);
  expect(selectRows(objects, "w07", "", "")[0].cartons).toBe(70);
});

import { selectionGate } from "./api";
it("16 preserves the latest cross-view selection under stale and duplicate replies", () => {
  const begin = selectionGate();
  const updates: string[][] = [];
  const old = begin((ids) => updates.push(ids));
  const next = begin((ids) => updates.push(ids));
  next(["W03", "W03"]);
  old(["W02"]);
  next(["W04"]);
  expect(updates).toEqual([["W03"]]);
});
