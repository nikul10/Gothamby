import type { Summary } from "../review/model";
export const rules = {
  overdue: "Overdue follow-up",
  soon: "Due within 24 hours",
  urgent: "Urgent incident",
  intake: "Waiting for desk",
  transfer: "Pending receipt",
  service: "In service",
};
export type Rule = keyof typeof rules;
export const groups = {
  open: "Open",
  unclaimed: "Unclaimed",
  mine: "My reviews",
  escalated: "Escalated",
  reviewed: "Reviewed",
  all: "All current",
};
export type Group = keyof typeof groups;
export type Alert = Summary & {
  rules: Rule[];
  escalation: string | null;
  decision_id: string | null;
  owner: string | null;
  detail: string;
  note: string;
  due: string | null;
  task: string | null;
  state: "Unclaimed" | "Claimed" | "Reviewed";
};
export type Feed = {
  items: Alert[];
  watermark: number;
  page: number;
  now: string;
  counts: Record<Group, number>;
};
export type Decision = {
  id: string;
  source: string;
  revision: number;
  actor: string;
  owner: string | null;
  action: string;
  note: string;
  at: string;
  rules: Rule[];
};
export type Operation =
  "Claim" | "Release" | "Review" | "Reopen" | "Assign" | "Escalate" | "Clear";
export function actions(
  item: Pick<Alert, "state" | "owner" | "escalation">,
  member: string,
  role: string,
): Operation[] {
  if (role !== "analyst" && role !== "publisher") return [];
  if (item.state === "Reviewed") return ["Reopen"];
  const list: Operation[] = [];
  if (item.state === "Unclaimed") list.push("Claim");
  if (item.state === "Claimed" && item.owner === member && !item.escalation)
    list.push("Review");
  if (
    item.state === "Claimed" &&
    (item.owner === member || role === "publisher")
  )
    list.push("Release");
  if (!item.escalation) list.push("Escalate");
  else if (role === "publisher") list.push("Clear");
  if (!item.owner || item.owner === member || role === "publisher")
    list.push("Assign");
  return list;
}
export const ruleSet = {
  Police: ["urgent", "intake"],
  CID: ["transfer"],
  Defence: ["service"],
} as const;
