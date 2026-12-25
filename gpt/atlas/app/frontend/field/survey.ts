// Short-range, east/north local grid in metres. Z is relative to the takeoff plane.
export type Point = [number, number];
export type Fix = {
  t: number;
  x: number;
  y: number;
  z: number;
  battery: number;
};
export type Shape = {
  kind: "site" | "path" | "footprint" | "water" | "green";
  points: Point[];
  name: string;
  height: number;
};
export type Survey = {
  track: Fix[];
  shapes: Shape[];
  span: number;
  demo: boolean;
  origin?: Point;
};
export const header = "seconds,longitude,latitude,relative_m,battery_pct";
const number = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n);
function requireValue(condition: unknown, message: string): asserts condition {
  if (!condition) throw Error(message);
}

export function survey(csv: string, geo: string): Survey {
  const track: Fix[] = [];
  const shapes: Shape[] = [];
  const coords: Point[] = [];
  function coord(input: unknown): Point {
    requireValue(
      Array.isArray(input) &&
        input.length >= 2 &&
        input.length <= 3 &&
        input.every(number) &&
        Math.abs(input[0]) <= 180 &&
        Math.abs(input[1]) <= 80,
      "Use decimal longitude and latitude within ±80° latitude.",
    );
    const pair: Point = [input[0], input[1]];
    coords.push(pair);
    requireValue(
      coords.length <= 25000,
      "Limit combined coordinates to 25,000.",
    );
    return pair;
  }
  if (csv) {
    const [first, ...rows] = csv.trim().split(/\r?\n/);
    requireValue(
      first === header && rows.length >= 2 && rows.length <= 20000,
      "Expected the CSV header shown and 2–20,000 samples.",
    );
    for (const [i, row] of rows.entries()) {
      const fields = row.split(",").map((v) => v.trim());
      const [t, x, y, z, battery] = fields.map(Number);
      requireValue(
        fields.length === 5 &&
          fields.every((v) => /^-?\d+(\.\d+)?$/.test(v) && number(+v)) &&
          (i === 0 ? t === 0 : t > track[i - 1].t) &&
          t <= 14400 &&
          z >= -500 &&
          z <= 3000 &&
          battery >= 0 &&
          battery <= 100,
        "Invalid row " + (i + 2) + ". Check time order, altitude and battery.",
      );
      coord([x, y]);
      track.push({ t, x, y, z, battery });
    }
  }
  if (geo) {
    const data = JSON.parse(geo);
    requireValue(
      data?.type === "FeatureCollection" &&
        Array.isArray(data.features) &&
        data.features.length <= 600 &&
        !data.crs,
      "Use a WGS84 FeatureCollection with up to 600 features.",
    );
    for (const [i, f] of data.features.entries()) {
      const g = f?.geometry;
      requireValue(
        f?.type === "Feature" &&
          Array.isArray(g?.coordinates) &&
          ["Point", "LineString", "Polygon"].includes(g.type),
        "Use only points, lines and polygons.",
      );
      const area = g.type === "Polygon";
      const raw = g.coordinates;
      requireValue(
        !area || (raw.length === 1 && Array.isArray(raw[0])),
        "Use single-ring polygons.",
      );
      const points: Point[] = area
        ? raw[0].map(coord)
        : g.type === "Point"
          ? [coord(raw)]
          : raw.map(coord);
      if (area)
        requireValue(
          points.length >= 4 &&
            points[0].every((v, i) => v === points.at(-1)![i]),
          "Close each polygon ring.",
        );
      if (g.type === "LineString")
        requireValue(points.length >= 2, "A line needs two points.");
      const height = f.properties?.height_m ?? 0;
      requireValue(
        number(height) && height >= 0 && height <= 500,
        "Use height_m from 0 to 500.",
      );
      const label = f.properties?.name;
      shapes.push({
        points,
        height,
        kind: area ? "footprint" : g.type === "Point" ? "site" : "path",
        name:
          typeof label === "string" ? label.slice(0, 48) : "Feature " + (i + 1),
      });
    }
  }
  requireValue(coords.length, "Provide a track or map features.");
  const xs = coords.map((c) => c[0]),
    ys = coords.map((c) => c[1]);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2,
    y = (Math.min(...ys) + Math.max(...ys)) / 2;
  const sx = 111320 * Math.cos((y * Math.PI) / 180),
    sy = 111320;
  const local = ([a, b]: Point): Point => [(a - x) * sx, (b - y) * sy];
  const span = Math.max(
    100,
    (Math.max(...xs) - Math.min(...xs)) * sx,
    (Math.max(...ys) - Math.min(...ys)) * sy,
  );
  requireValue(span <= 30000, "Keep all layers within a single 30 km area.");
  for (const f of track) [f.x, f.y] = local([f.x, f.y]);
  for (const s of shapes) s.points = s.points.map(local);
  return { track, shapes, span, demo: false, origin: [x, y] };
}

export function sample(track: Fix[], t: number) {
  if (!track.length || t < track[0].t || t > track.at(-1)!.t) return;
  let l = 0,
    h = track.length - 1;
  while (h - l > 1) {
    const mid = (h + l) >> 1;
    if (track[mid].t <= t) l = mid;
    else h = mid;
  }
  const a = track[l],
    b = track[h],
    delta = b.t - a.t;
  if (t === a.t) return a;
  if (t === b.t) return b;
  if (delta > 5) return;
  const u = (t - a.t) / delta;
  const mix = (m: number, n: number) => m + (n - m) * u;
  return {
    t,
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    z: mix(a.z, b.z),
    battery: mix(a.battery, b.battery),
  };
}
export function summary(track: Fix[]) {
  let distance = 0,
    peak = -Infinity,
    gaps = 0,
    low: number | undefined;
  track.forEach((p, i) => {
    peak = Math.max(peak, p.z);
    if (p.battery <= 20 && low === undefined) low = p.t;
    if (!i) return;
    const a = track[i - 1];
    if (p.t - a.t > 5) gaps++;
    else distance += Math.hypot(p.x - a.x, p.y - a.y);
  });
  return { distance, peak, gaps, low };
}
export function campus(): Survey {
  const shapes: Shape[] = [];
  function box(
    x: number,
    y: number,
    w: number,
    d: number,
    height: number,
    kind: Shape["kind"] = "footprint",
    name = "",
  ) {
    shapes.push({
      name,
      kind,
      height,
      points: [
        [x, y],
        [x + w, y],
        [x + w, y + d],
        [x, y + d],
      ],
    });
  }
  shapes.push({
    name: "",
    kind: "water",
    height: 0,
    points: [
      [-800, 235],
      [-200, 205],
      [62, 174],
      [170, 221],
      [800, 260],
      [800, 800],
      [-800, 800],
    ],
  });
  for (const x of [-300, -172, -48, 119, 260]) {
    for (const y of [-230, -100, 18, 135]) {
      box(x, y, 100, 84, 0, "green");
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 2; j++) {
          if ((x === -48 || x === 119) && y === 18) continue;
          box(
            x + 6 + i * 31,
            y + j * 38 + 7,
            22,
            23,
            6 + Math.abs((x * 13 + y * 5 + i * 17 + j * 7) % 22),
          );
        }
      }
    }
  }
  for (const x of [-320, -184, -62, 101, 244, 380])
    shapes.push({
      name: "",
      kind: "path",
      height: 0,
      points: [
        [x, -500],
        [x, 185],
      ],
    });
  for (const y of [-245, -114, 0, 118])
    shapes.push({
      name: "",
      kind: "path",
      height: 0,
      points: [
        [-650, y],
        [650, y],
      ],
    });
  box(-41, 22, 78, 44, 24, "footprint", "Medical depot");
  box(123, 26, 68, 55, 15, "footprint", "Supply hall");
  for (let i = 0; i < 5; i++) box(-35 + i * 13, 76, 9, 18, 4);
  for (const [x, y, name] of [
    [-128, -58, "Workshop 02"],
    [166, -125, "South gate"],
    [-158, 154, "Water plant"],
  ] as const)
    shapes.push({ name, kind: "site", height: 33, points: [[x, y]] });
  const track = Array.from({ length: 121 }, (_, i) => {
    const t = i / 4,
      a = (i / 120) * Math.PI * 1.65 - 2.65;
    return {
      t,
      x: Math.cos(a) * 212,
      y: Math.sin(a) * 139,
      z: 50 + 32 * Math.sin((i / 120) * Math.PI) + Math.sin(a * 3) * 8,
      battery: 89 - i * 0.18,
    };
  });
  return { demo: true, span: 600, track, shapes };
}
