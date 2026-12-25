import { expect, it } from "vitest";
import { layout, keyOf, reviewPath, type Edge } from "./model";

const field: Edge = {
  id: "r1",
  stream_id: "s1",
  type: "Desk",
  label: "Intake",
  detail: "New",
  relation: "Current desk",
  revision: 1,
};

it("keeps the focus clear and every node separate on full and partial pages", () => {
  for (let count = 0; count <= 6; count++) {
    const edges = Array.from({ length: count }, (_, i) => ({
      ...field,
      id: String(i),
    }));
    const nodes = layout(edges);
    expect(nodes.map((n) => n.edge)).toEqual(edges);
    expect(new Set(nodes.map((n) => [n.x, n.y].join())).size).toBe(count);
    for (const n of nodes) {
      expect(Math.abs(n.x - 50)).toBeGreaterThan(27);
      expect(n.y).toBeGreaterThan(14);
      expect(n.y).toBeLessThan(86);
    }
  }
});
it("distinguishes multiple fields and exhibits from the same source", () => {
  expect(keyOf(field)).not.toBe(keyOf({ ...field, type: "Category" }));
  const exhibit = { ...field, type: "Exhibit", label: "Seal A" };
  expect(keyOf(exhibit)).not.toBe(keyOf({ ...exhibit, label: "Seal B" }));
  expect(reviewPath("a/b")).toBe("agency/review/a%2Fb");
});
