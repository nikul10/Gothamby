// Node 24. Measures parsing and searching only. Timing varies by host.
import {
  header,
  sample,
  survey,
  summary,
} from "../app/frontend/field/survey.ts";
import assert from "node:assert/strict";
const rows = 20000;
const csv = [
  header,
  ...Array.from({ length: rows }, (_, i) =>
    [
      i / 10,
      (0.01 * Math.cos(i / 1000)).toFixed(6),
      (0.01 * Math.sin(i / 1000)).toFixed(6),
      25 + (i % 15),
      90,
    ].join(","),
  ),
].join("\n");
const map = JSON.stringify({
  type: "FeatureCollection",
  features: Array.from({ length: 600 }, (_, i) => {
    const x = (i % 25) * 0.0005,
      y = Math.floor(i / 25) * 0.0005;
    return {
      type: "Feature",
      properties: { height_m: 20 },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [x, y],
            [x + 0.0002, y],
            [x + 0.0002, y + 0.0002],
            [x, y + 0.0002],
            [x, y],
          ],
        ],
      },
    };
  }),
});
function run() {
  const start = performance.now();
  const { track, shapes } = survey(csv, map);
  const metrics = summary(track);
  const parse = performance.now() - start;
  assert.equal(track.length, rows);
  assert.equal(shapes.length, 600);
  assert.equal(metrics.gaps, 0);
  let sum = 0;
  const begin = performance.now();
  for (let i = 0; i < 100000; i++) {
    const t = (((i * 271) % 19999) + 0.5) / 10;
    sum += sample(track, t).z;
  }
  const search = performance.now() - begin;
  assert(sum > 2500000 && sum < 3900000);
  return [parse, search];
}
const results = Array.from({ length: 9 }, run);
const median = (k) =>
  Number(
    results
      .map((row) => row[k])
      .sort((a, b) => a - b)[4]
      .toFixed(2),
  );
console.log(
  JSON.stringify(
    {
      runtime: process.version,
      trackSamples: rows,
      polygons: 600,
      rounds: 9,
      medianParseAndSummaryMs: median(0),
      median100000LookupsMs: median(1),
    },
    null,
    2,
  ),
);
assert.throws(() => survey(csv + "\n2000,0,0,0,55", ""));
