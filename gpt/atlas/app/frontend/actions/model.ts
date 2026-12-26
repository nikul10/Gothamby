export const path = "agency/actions";
export const groups = {
  open: "Open",
  mine: "My actions",
  blocked: "Blocked",
  returned: "Returned",
  review: "Submitted",
  overdue: "Overdue",
  soon: "Due in 24h",
  closed: "Closed",
};
export type Group = keyof typeof groups;
export type Assignment = {
  briefing: string;
  deck: string;
  position: number;
  heading: string;
  version: number;
};
export type Item = Assignment & {
  id: string;
  revision: number;
  title: string;
  state: string;
  owner: string;
  due: string;
  late: boolean;
};
export type Queue = {
  page: number;
  counts: Record<Group, number>;
  watermark: number;
  owners: string[];
  items: Item[];
};
export const prompts = {
  Accept: "Confirm responsibility",
  Block: "What is blocking progress?",
  Resume: "How was the blocker resolved?",
  Submit: "Describe the work completed and how to check it",
  Return: "Explain what needs correction",
  Verify: "Record what you verified",
  Reassign: "Explain the change of owner or deadline",
  Cancel: "Explain why this action is no longer needed",
};
export type Operation = keyof typeof prompts;
export type Detail = {
  action: Item;
  instructions: string;
  operations: Operation[];
  watermark: number;
  latest: number;
  owners: string[];
  history: {
    actor: string;
    owner: string;
    operation: string;
    note: string;
    state: string;
    due: string;
    created_at: string;
    revision: number;
  }[];
};
export function closed(item: Item) {
  return item.state === "Cancelled" || item.state === "Verified";
}
export function after(operation: Operation): Group {
  return operation === "Verify" || operation === "Cancel" ? "closed" : "open";
}
