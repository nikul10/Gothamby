import type { ServiceJob } from "../servicePlan";
export type Slot = ServiceJob & { bay: number; start: number; end: number };
export type Rule = "Quick returns" | "Long jobs first" | "Family first";

// Deterministic list scheduling. Each job runs in one bay for its full
// duration. Give it the first available bay that fits in this shift.
export function schedule(
  jobs: ServiceJob[],
  bays: number,
  hours: number,
  rule: Rule,
  family: string,
  holds: Set<string>,
) {
  if (
    !Number.isInteger(bays) ||
    bays < 1 ||
    bays > 6 ||
    !Number.isInteger(hours) ||
    hours < 1 ||
    hours > 72
  )
    throw Error("Invalid capacity");
  if (
    new Set(jobs.map((j) => j.id)).size !== jobs.length ||
    jobs.some((j) => !Number.isInteger(j.hours) || j.hours < 1 || j.hours > 72)
  )
    throw Error("Invalid work order");
  const ordered = [...jobs].sort(
    (a, b) =>
      (rule === "Family first"
        ? Number(b.family === family) - Number(a.family === family)
        : 0) ||
      (rule === "Long jobs first" ? b.hours - a.hours : a.hours - b.hours) ||
      a.id.localeCompare(b.id),
  );
  const ends = Array<number>(bays).fill(0);
  const slots: Slot[] = [];
  const remaining: { job: ServiceJob; reason: string }[] = [];
  for (const job of ordered) {
    const start = Math.min(...ends);
    const end = start + job.hours;
    const bay = ends.indexOf(start);
    if (holds.has(job.id) || end > hours) {
      remaining.push({
        job,
        reason: holds.has(job.id)
          ? "On hold"
          : job.hours > hours
            ? "Longer than shift"
            : "No bay fits",
      });
    } else {
      slots.push({ ...job, bay, start, end });
      ends[bay] = end;
    }
  }
  const used = ends.reduce((sum, x) => sum + x, 0);
  return {
    slots,
    remaining,
    used,
    ends,
    utilization: Math.round((100 * used) / (hours * bays)),
    focus: slots.filter((j) => j.family === family).length,
  };
}
