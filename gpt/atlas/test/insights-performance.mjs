// Node 24. Pure calculations over synthetic fixtures, excluding SQL, transport and DOM.
import assert from "node:assert/strict";
import {
  findExhibits,
  deskStats,
  inventory,
} from "../app/frontend/insights/metrics.ts";
import { schedule } from "../app/frontend/insights/planner.ts";

const count = 500;
const custodians = Array.from({ length: 100 }, (_, i) => ({
  id: "owner" + i,
  label: "Analyst " + i,
}));
const items = Array.from({ length: count }, (_, i) => ({
  id: String(i),
  stream_id: "stream-" + i,
  revision: 2,
  body: {
    exhibits: Array.from({ length: 50 }, (_, j) => ({
      seal: "S-" + ((i * 83) % 500) + "-" + j,
      holder: custodians[i % 100].id,
      pending: j === 0 ? custodians[(i + 1) % 100].id : undefined,
      description: "Training envelope",
    })),
  },
}));
const stamp = (i) => new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString();
const report = {
  now: stamp(600),
  times: items.map(({ stream_id, revision }, i) => ({
    stream_id,
    revision,
    opened: stamp(i),
    assigned: i % 5 ? stamp(i + (i % 60)) : null,
    moves: 0,
  })),
};
const jobs = items.map(({ id }, i) => ({
  id,
  hours: 1 + ((i * 13) % 72),
  family: i % 2 ? "Water" : "Power",
}));
function measure(run, expected) {
  const results = [];
  for (let i = 0; i < 36; i++) {
    const start = performance.now();
    const result = run();
    const ms = performance.now() - start;
    assert.equal(result, expected);
    if (i >= 5) results.push(ms);
  }
  results.sort((a, b) => a - b);
  return { medianMs: +results[15].toFixed(3), p95Ms: +results[29].toFixed(3) };
}
const index = inventory({ items, custodians });
console.log(
  JSON.stringify(
    {
      runtime: process.version,
      records: count,
      rounds: 31,
      desk: measure(() => deskStats(items, report, 30).assigned, 400),
      search25000: measure(
        () => findExhibits(index, "owner0", "All seals", "s-45-").length,
        50,
      ),
      custody25000: measure(
        () => inventory({ items, custodians }).length,
        25000,
      ),
      threeSchedules: measure(
        () =>
          ["Quick returns", "Long jobs first", "Family first"].reduce(
            (sum, rule) => {
              const plan = schedule(jobs, 6, 72, rule, "Power", new Set());
              return sum + plan.slots.length + plan.remaining.length;
            },
            0,
          ),
        1500,
      ),
    },
    null,
    2,
  ),
);
