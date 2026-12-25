// Node 24. Time only the queue calculation, excluding rendering, SQL and HTTP.
import assert from "node:assert/strict";
import { priorities } from "../app/frontend/followUp.ts";

const now = Date.UTC(2026, 0, 1);
const owners = Array.from({ length: 100 }, (_, i) => ({
  id: "member-" + i,
  label: "Analyst " + i,
}));
const items = Array.from({ length: 500 }, (_, i) => ({
  id: String(i),
  created_at: new Date(now - i * 60000).toISOString(),
  body: {
    state: "Open",
    exhibits: Array.from({ length: 50 }, (_, j) => ({
      seal: "S-" + j,
      pending: j === 49 ? owners[i % 100].id : undefined,
    })),
    follow_up: {
      subject: "Training task " + i,
      owner: owners[i % 100].id,
      state: i % 2 === 0 ? "Assigned" : "Accepted",
      due: new Date(now + (((i * 73) % 500) - 100) * 60000).toISOString(),
    },
  },
}));
const book = { items, owners, member: owners[0].id };
function run() {
  const start = performance.now();
  const result = priorities("CID", book, now);
  const elapsed = performance.now() - start;
  assert.equal(result.length, 500);
  assert.equal(result.filter((x) => x.delta < 0).length, 100);
  assert.equal(result[0].delta, -100 * 60000);
  assert.equal(result.filter((x) => x.issue?.tag === "Your receipt").length, 5);
  return elapsed;
}
for (let i = 0; i < 5; i++) run();
const timings = Array.from({ length: 101 }, run).sort((a, b) => a - b);
console.log(
  JSON.stringify(
    {
      runtime: process.version,
      files: items.length,
      exhibitsPerFile: 50,
      owners: owners.length,
      rounds: timings.length,
      medianQueueMs: +timings[50].toFixed(3),
      p95QueueMs: +timings[95].toFixed(3),
    },
    null,
    2,
  ),
);
