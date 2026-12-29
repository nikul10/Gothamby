import type { Scenario, Settings } from "./model";

export function compare(grid: Scenario[], settings: Settings) {
  const outages = [...new Set(grid.map((c) => c.outage))];
  const delays = [...new Set(grid.map((c) => c.delay))];
  const focus = grid.find(
    (c) =>
      c.outage === Math.min(settings.outage, settings.hours) &&
      c.delay ===
        Math.min(
          settings.delay,
          settings.delivery
            ? Math.max(0, settings.hours - settings.arrival)
            : 0,
        ),
  )!;
  const worst = grid.reduce((a, b) =>
    b.contingency.unmet > a.contingency.unmet ? b : a,
  );
  return {
    outages,
    delays,
    focus,
    worst,
    covered: grid.filter((c) => !c.contingency.shortage_hours).length,
    original: grid.filter((c) => !c.original.shortage_hours).length,
  };
}

// Display elapsed time boundaries, keeping separate shortage intervals distinct.
export function intervals(gaps: number[]) {
  const ranges: { start: number; end: number }[] = [];
  for (const h of gaps) {
    const prev = ranges[ranges.length - 1];
    if (prev?.end === h) prev.end++;
    else ranges.push({ start: h, end: h + 1 });
  }
  return ranges
    .map(({ start, end }) => "+" + start + " to +" + end + " h")
    .join(", ");
}
