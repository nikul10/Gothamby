import type { AgencyName, Book, Entry } from "./agency";

export type FollowUp = {
  id: string;
  subject: string;
  owner: string;
  creator: string;
  state: "Assigned" | "Accepted" | "Completed" | "Cancelled";
  due: string;
};
export function currentTask(row: Entry) {
  const f = row.body.follow_up;
  return f && (f.state === "Assigned" || f.state === "Accepted")
    ? f
    : undefined;
}
export function ownerName(id: string, book: Book) {
  return id === book.member
    ? "You"
    : (book.owners.find((m) => m.id === id)?.label ?? "Unavailable member");
}
export function deadline(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
}
export function localInput(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
export function dueText(time: number) {
  const mins = Math.ceil(Math.abs(time) / 60000);
  const span =
    mins < 60
      ? mins + " min"
      : mins < 1440
        ? Math.floor(mins / 60) + " h"
        : Math.floor(mins / 1440) + " d";
  return time < 0
    ? span + " overdue"
    : time === 0
      ? "Due now"
      : "Due in " + span;
}

export function signal(row: Entry, portal: AgencyName, me: string) {
  const b = row.body;
  if (portal === "Police") {
    if (b.state === "Resolved") return;
    if (b.state === "New")
      return {
        rank: b.priority === "Urgent" ? 1 : 4,
        tag: b.priority === "Urgent" ? "Urgent intake" : "Intake",
        reason: "Assign a receiving desk",
      };
    if (b.priority === "Urgent")
      return {
        rank: 2,
        tag: "Urgent",
        reason: "Check progress with " + b.desk,
      };
  } else if (portal === "CID") {
    if (b.state !== "Open") return;
    const pending = b.exhibits?.filter((e) => e.pending) ?? [];
    const mine = pending.find((e) => e.pending === me);
    if (mine)
      return {
        rank: 1,
        tag: "Your receipt",
        reason: "Confirm receipt of seal " + mine.seal,
      };
    if (pending.length)
      return {
        rank: 2,
        tag: "In transfer",
        reason:
          pending.length +
          " awaiting acceptance · " +
          pending
            .map((e) => e.seal)
            .slice(0, 3)
            .join(", "),
      };
    if (!b.exhibits?.length)
      return {
        rank: 4,
        tag: "File review",
        reason: "Check whether exhibits are expected",
      };
  } else if (b.state === "Service") {
    return {
      rank: 4,
      tag: b.family + " · " + b.hours + " h",
      reason: "Review service progress",
    };
  }
}
export function priorities(portal: AgencyName, book: Book, now: number) {
  return book.items
    .map((row) => {
      const task = currentTask(row);
      const delta = task ? Date.parse(task.due) - now : Infinity;
      const issue = signal(row, portal, book.member);
      const missing = !!task && !book.owners.some((m) => m.id === task.owner);
      const reason = missing
        ? "Owner unavailable · reassign"
        : task
          ? task.subject
          : issue?.reason;
      const tag = task ? dueText(delta) : issue?.tag;
      const rank =
        missing || delta < 0
          ? 0
          : Math.min(issue?.rank ?? 9, delta <= 3600000 ? 1 : task ? 3 : 9);
      return { row, task, reason, tag, issue, rank, delta, missing };
    })
    .filter((x) => !!x.reason)
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        a.delta - b.delta ||
        (a.row.body.hours ?? 0) - (b.row.body.hours ?? 0) ||
        Date.parse(a.row.created_at) - Date.parse(b.row.created_at) ||
        a.row.id.localeCompare(b.row.id),
    );
}
