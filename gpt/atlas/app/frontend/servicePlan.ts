export type ServiceJob = {
  id: string;
  title: string;
  family: string;
  hours: number;
};

// All jobs restore exactly one unit. Within each priority tier the shortest
// jobs give the maximum number of complete repairs for a fixed hour budget.
export function servicePlan(jobs: ServiceJob[], budget: number, priority = "") {
  if (!Number.isInteger(budget) || budget < 0 || budget > 72)
    throw Error("Invalid workshop hours");
  const ordered = [...jobs].sort(
    (a, b) =>
      Number(b.family === priority) - Number(a.family === priority) ||
      a.hours - b.hours ||
      a.id.localeCompare(b.id),
  );
  let used = 0;
  const selected = ordered.filter((job) => {
    if (!Number.isInteger(job.hours) || job.hours < 1)
      throw Error("Invalid service duration");
    if (used + job.hours > budget) return false;
    used += job.hours;
    return true;
  });
  return { used, selected };
}
