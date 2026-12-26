import type { Alert } from "../alerts/model";
import type { Summary } from "../review/model";
export const filters = {
  all: "All briefs",
  incoming: "Awaiting me",
  soon: "Due in 1h",
  overdue: "Overdue",
  sent: "Sent by me",
  returned: "Needs correction",
};
export type Filter = keyof typeof filters;
export type Brief = Summary & {
  sender: string;
  recipient: string;
  actor: string;
  state: "Pending" | "Returned" | "Acknowledged" | "Withdrawn";
  count: number;
  hours: number;
  due: string | null;
  timing: string | null;
};
export type List = {
  counts: Record<Filter, number>;
  items: Brief[];
  page: number;
};
export type Pair = {
  sent: Alert;
  current: Alert | null;
  change: string | null;
};
export type Detail = {
  watermark: number;
  head: string;
  handover: Brief;
  items: Pair[];
  note: string;
  response: string | null;
  history: Brief[];
};
export type Send = (id: string) => void;
export function reference({ id, stream_id, rules, owner, decision_id }: Alert) {
  return { id, stream_id, rules, owner, decision_id };
}
export function combine(selected: Alert[], more: Alert[]) {
  const unique = new Map(selected.map((a) => [a.stream_id, a]));
  for (const a of more)
    if (unique.has(a.stream_id) || unique.size < 12) unique.set(a.stream_id, a);
  return Array.from(unique.values());
}
export function responseOptions(
  item: Brief,
  member: string,
  changed: boolean,
): string[] {
  if (item.state === "Returned" && member === item.sender) return ["Correct"];
  if (item.state !== "Pending") return [];
  if (member === item.sender) return ["Withdraw"];
  if (member !== item.recipient) return [];
  return changed ? ["Return"] : ["Acknowledge", "Return"];
}
