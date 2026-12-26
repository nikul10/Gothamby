export const orders = {
  priority: "Priority first",
  deadline: "Earliest deadline",
  oldest: "Oldest revision",
};
export type Plan = {
  staff: number;
  hours: number;
  review: number;
  handover: number;
  order: keyof typeof orders;
};
export type Projection = Plan & {
  minutes: number;
  finish: number;
  completed: number;
  remaining: number;
  missed: number;
  hourly: number[];
  minimum_staff?: number | null;
  stress?: { completed: number; missed: number; finish: number };
};
export type Snapshot = {
  at: string;
  watermark: number;
  roster: number | null;
  counts: {
    total: number;
    reviews: number;
    handovers: number;
    escalated: number;
    overdue: number;
  };
  plans: Projection[];
};
export type Saved = {
  id: string;
  actor: string;
  created_at: string;
  note: string;
  choice: string;
  snapshot: Snapshot;
};
export type Timing = { finish: number; within: boolean; missed: boolean };
export type Task = {
  id: string;
  kind: "review" | "handover";
  title: string;
  detail: string;
  due: string | null;
  escalated: boolean;
  a: Timing;
  b: Timing;
};
export type Result = {
  snapshot: Snapshot;
  token: string;
  items: Task[];
  page: number;
  total: number;
};
const base: Plan = {
  staff: 1,
  hours: 1,
  review: 30,
  handover: 15,
  order: "priority",
};
export const defaults: Plan[] = [
  base,
  { ...base, staff: 2, order: "deadline" },
];
export function assumptions({
  staff,
  hours,
  review,
  handover,
  order,
}: Plan): Plan {
  return { staff, hours, review, handover, order };
}
export function duration(minutes: number) {
  const h = Math.floor(minutes / 60),
    m = minutes % 60;
  return h ? h + "h" + (m ? " " + m + "m" : "") : m + "m";
}
export function difference(a: Projection, b: Projection) {
  const time = b.finish - a.finish,
    delta = b.completed - a.completed;
  return [
    delta
      ? Math.abs(delta) + (delta > 0 ? " more" : " fewer") + " completed"
      : "Same completion count",
    time
      ? duration(Math.abs(time)) +
        (time > 0 ? " later" : " earlier") +
        " to clear the queue"
      : "Same clearance time",
  ].join(" · ");
}
