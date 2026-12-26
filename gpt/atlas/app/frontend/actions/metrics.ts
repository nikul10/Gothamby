export const measures = {
  assigned: [
    "Assigned",
    "First assigned during the period. Reassignments are excluded.",
  ],
  verified: ["Verified", "Independently verified during the period."],
  first_pass: [
    "First pass",
    "Verified during the period without any earlier return.",
  ],
  blocked: [
    "Blocked",
    "Blocked at least once during the period, including resolved blockers.",
  ],
  returned: [
    "Returned",
    "Sent back for corrections at least once during the period.",
  ],
  late: [
    "Verified late",
    "Verified after the deadline in effect at verification.",
  ],
  open: [
    "Open",
    "Still open at the end of the period, including work carried over.",
  ],
  overdue: ["Overdue", "Open and past the deadline at the end of the period."],
  cancelled: ["Cancelled", "Cancelled during the period."],
};
export type Measure = keyof typeof measures;
export type Totals = Record<Measure, number> & {
  median_minutes: number | null;
};
export type Day = { until: string; assigned: number; verified: number };
export type Snapshot = {
  days: number;
  at: string;
  watermark: number;
  current: Totals;
  previous: Totals;
  daily: Day[];
};
export type Report = {
  snapshot: Snapshot;
  page: number;
  total: number;
  token: string | null;
  items: {
    id: string;
    title: string;
    revision: number;
    created_at: string;
    deck: string;
    version: number;
    position: number;
    operation: string;
    state: string;
    due: string;
  }[];
};
export type RecordInfo = {
  id: string;
  days: number;
  actor: string;
  note: string;
  at: string;
  created_at: string;
};
export function percent(value: number, total: number) {
  return total ? Number(((100 * value) / total).toFixed(1)) + "%" : "—";
}
export function duration(minutes: number | null) {
  if (minutes === null) return "—";
  if (minutes < 1) return "<1 min";
  if (minutes < 60) return Math.floor(minutes) + " min";
  if (minutes < 1440) return Number((minutes / 60).toFixed(1)) + " h";
  return Number((minutes / 1440).toFixed(1)) + " d";
}
export function bounds(at: string, days: number, previous = false) {
  const span = days * 86400000;
  const end = Date.parse(at) - (previous ? span : 0);
  return [new Date(end - span).toISOString(), new Date(end).toISOString()];
}
