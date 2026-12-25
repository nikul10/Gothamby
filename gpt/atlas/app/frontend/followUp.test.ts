import { expect, it } from "vitest";
import type { Book, Entry } from "./agency";
import {
  currentTask,
  priorities,
  signal,
  localInput,
  type FollowUp,
} from "./followUp";

const now = Date.UTC(2026, 0, 2, 12);
function row(id: string, fields: Partial<Entry["body"]>): Entry {
  return {
    id,
    stream_id: id,
    title: id,
    revision: 1,
    created_at: new Date(now).toISOString(),
    body: {
      state: "Assigned",
      action: "Assign",
      by: "me",
      note: "Training",
      ...fields,
    },
  };
}
function register(...items: Entry[]): Book {
  return {
    items,
    member: "me",
    owners: [{ id: "me", label: "Analyst" }],
    partial: false,
    categories: [],
    desks: [],
    families: [],
    custodians: [],
    watermark: 1,
  };
}
function task(hours: number, owner = "me"): FollowUp {
  return {
    id: "a",
    owner,
    creator: "me",
    subject: "Confirm",
    state: "Assigned",
    due: new Date(now + hours * 3600000).toISOString(),
  };
}
it("brings unavailable owners, missed deadlines and the next hour ahead of routine work", () => {
  const book = register(
    row("intake", { state: "New" }),
    row("urgent", { priority: "Urgent" }),
    row("due", { follow_up: task(1) }),
    row("late", { follow_up: task(-1) }),
    row("missing", { follow_up: task(6, "gone") }),
  );
  const queue = priorities("Police", book, now);
  expect(queue.map((x) => x.row.id)).toEqual([
    "late",
    "missing",
    "due",
    "urgent",
    "intake",
  ]);
  expect(queue[0].tag).toBe("1 h overdue");
  expect(queue[1].missing).toBe(true);
  expect(book.items[0].id).toBe("intake");
});
it("keeps a CID receipt visible after an unrelated task is finished", () => {
  const file = row("exhibit", {
    state: "Open",
    exhibits: ["other", "me"].map((pending) => ({
      pending,
      seal: pending,
      description: "Training",
      holder: "desk",
    })),
    follow_up: { ...task(-1), state: "Completed" },
  });
  expect(currentTask(file)).toBeUndefined();
  expect(signal(file, "CID", "me")?.reason).toBe("Confirm receipt of seal me");
  expect(signal(file, "CID", "third")?.tag).toBe("In transfer");
});
it("orders service reviews by estimated hours and excludes ready equipment", () => {
  const book = register(
    row("truck", { state: "Service", hours: 6 }),
    row("pump", { state: "Service", hours: 2 }),
    row("van", { state: "Ready" }),
  );
  expect(priorities("Defence", book, now).map((x) => x.row.id)).toEqual([
    "pump",
    "truck",
  ]);
});
it("returns the chosen local minute to the same instant", () => {
  expect(new Date(localInput(new Date(now))).getTime()).toBe(now);
});
