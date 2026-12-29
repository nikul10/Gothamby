export const endpoint = "agency/relief";
export const safeguards = { backup: 6, buffer: 0, step: 6 };
export const defaults = {
  ...safeguards,
  people: 480,
  litres: 15,
  capacity: 6000,
  stock: 2400,
  output: 75,
  bays: 2,
  outage: 12,
  delivery: 1500,
  arrival: 12,
  delay: 12,
  hours: 48,
};
export type Settings = Omit<typeof defaults, keyof typeof safeguards> &
  Partial<typeof safeguards>;
export type StressResult = Omit<Forecast, "points"> & { gaps: number[] };
export type Scenario = {
  outage: number;
  delay: number;
  original: StressResult;
  contingency: StressResult;
};
export type Point = {
  stock: number;
  missing: number;
  production: number;
  ready: number;
  delivered: number;
};
export type Forecast = {
  points: Point[];
  unmet: number;
  overflow: number;
  shortage_hours: number;
};
export type Snapshot = {
  at: string;
  watermark: number;
  settings: Settings;
  stress?: Scenario[];
  baseline: Forecast;
  disruption: Forecast;
  equipment: {
    id: string;
    title: string;
    revision: number;
    hours: number;
    finish: number | null;
  }[];
};
export type Result = {
  snapshot: Snapshot;
  token?: string | null;
  note?: string;
  actor?: string;
};
export type HistoryItem = { id: string; created_at: string; actor: string };

export function timeAt(at: string, hour: number, timeZone: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: undefined,
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
    timeZoneName: "shortOffset",
  }).format(new Date(Date.parse(at) + hour * 3600000));
}
const formatter = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 2,
});
export const volume = (n: number) => formatter.format(n) + " L";
export const firstGap = (forecast: Forecast) =>
  forecast.points.findIndex((p) => p.missing > 0);
export function events(snapshot: Snapshot) {
  const { settings, disruption } = snapshot;
  const items: { hour: number; label: string }[] = [];
  disruption.points.forEach((p, i) => {
    if (p.delivered)
      items.push({ hour: i, label: "Delivery · " + volume(p.delivered) });
    if (i === settings.outage && i > 0)
      items.push({ hour: i, label: "Power restored" });
    if (i && p.ready > disruption.points[i - 1].ready)
      items.push({
        hour: i,
        label:
          "Water units returned · " +
          (p.ready - disruption.points[i - 1].ready),
      });
    const missed = i > 0 && disruption.points[i - 1].missing > 0;
    if (!missed && p.missing > 0)
      items.push({ hour: i, label: "Shortfall begins" });
    if (missed && !p.missing)
      items.push({ hour: i, label: "Demand met again" });
  });
  return items;
}
// Each x coordinate represents an elapsed hour. Stock is measured at its end.
export function pathFor(points: Point[], stock: number, capacity: number) {
  return [stock, ...points.map((p) => p.stock)]
    .map(
      (n, i) =>
        (i ? "L" : "M") +
        (i * 1000) / points.length +
        " " +
        (200 - (n * 200) / capacity),
    )
    .join(" ");
}

// Work backwards in 24ths of a litre. Before deducting a delivery, the
// required stored volume must fit in the tank, even if the truck is larger.
export function startingReserve(s: Settings, forecast: Forecast) {
  let needed = 0;
  for (let i = forecast.points.length - 1; i >= 0; i--) {
    const point = forecast.points[i];
    const stored = Math.max(
      0,
      needed + s.people * s.litres - point.production * 24,
    );
    if (stored > s.capacity * 24) return null;
    needed = Math.max(0, stored - point.delivered * 24);
  }
  return Math.ceil(needed / 24);
}

export function shortages(forecast: Forecast) {
  const gaps: { start: number; end: number; missing: number }[] = [];
  forecast.points.forEach(({ missing }, hour) => {
    if (!missing) return;
    const last = gaps[gaps.length - 1];
    // Recover the server's integer ticks from its two-decimal display value.
    const ticks = Math.round(missing * 24);
    if (last?.end === hour) {
      last.end++;
      last.missing += ticks;
    } else gaps.push({ start: hour, end: hour + 1, missing: ticks });
  });
  return gaps.map((gap) => ({ ...gap, missing: gap.missing / 24 }));
}
