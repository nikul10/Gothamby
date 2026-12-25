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
  reviewed: "Reviewed",
  all: "All current",
};
export type Group = keyof typeof groups;
export type Alert = Summary & {
  rules: Rule[];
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
  action: string;
  note: string;
  at: string;
  rules: Rule[];
};
export type Operation = "Claim" | "Release" | "Review" | "Reopen";
export function actions(
  item: Pick<Alert, "state" | "owner">,
  member: string,
  role: string,
): Operation[] {
  if (role !== "analyst" && role !== "publisher") return [];
  if (item.state === "Unclaimed") return ["Claim"];
  if (item.state === "Reviewed") return ["Reopen"];
  if (item.owner === member) return ["Review", "Release"];
  return role === "publisher" ? ["Release"] : [];
}
export const ruleSet = {
  Police: ["urgent", "intake"],
  CID: ["transfer"],
  Defence: ["service"],
} as const;
