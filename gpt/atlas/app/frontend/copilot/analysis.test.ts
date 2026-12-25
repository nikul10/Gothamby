import { it, expect } from "vitest";
import { checkText, extract, imageBounds } from "./analysis";
it("traces verbatim passages, dates and references back to source pages", () => {
  const pages = [
    "This is a fictional training record. Check envelope ARC-014 on 2026-04-02.",
    "Envelope ARC-014 was returned on 12 May 2026. Review WO-222.",
  ];
  const { dates, refs, highlights } = extract(pages);
  expect(dates).toEqual([
    ["2026-04-02", 0],
    ["12 May 2026", 1],
  ]);
  expect(refs).toEqual([
    ["ARC-014", 0],
    ["WO-222", 1],
  ]);
  expect(highlights.length).toBe(3);
  for (const h of highlights) expect(pages[h.page]).toContain(h.text);
});
it("rejects empty, overlong or binary page text", () => {
  for (const pages of [
    [],
    ["   "],
    ["\0"],
    ["x".repeat(60001)],
    Array(13).fill("ok"),
  ])
    expect(() => checkText(pages)).toThrow();
  expect(() => checkText(["", "Scan"])).not.toThrow();
});
it("checks image dimensions before decoding", () => {
  const png = new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 2, 0, 0,
    0, 3, 0,
  ]);
  expect(() => imageBounds(png)).not.toThrow();
  png[16] = 255;
  expect(() => imageBounds(png)).toThrow();
  expect(() => imageBounds(new Uint8Array([1, 2, 3]))).toThrow();
});
