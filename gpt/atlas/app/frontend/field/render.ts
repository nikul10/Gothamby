import type { Point, Survey, Fix } from "./survey";
export type Camera = {
  yaw: number;
  tilt: number;
  zoom: number;
  cx: number;
  cy: number;
  labels: boolean;
  buildings: boolean;
  trail: boolean;
};
export const initial: Camera = {
  yaw: -24,
  tilt: 48,
  zoom: 1,
  cx: 0,
  cy: 0,
  labels: true,
  buildings: true,
  trail: true,
};
export function projection(
  width: number,
  height: number,
  span: number,
  v: Camera,
) {
  const rad = Math.PI / 180,
    c = Math.cos(v.yaw * rad),
    s = Math.sin(v.yaw * rad),
    a = Math.sin(v.tilt * rad),
    b = Math.cos(v.tilt * rad);
  const scale = (Math.min(width * 0.93, height * 1.42) / span) * v.zoom;
  return {
    scale,
    depth: ([x, y]: Point) => s * x + c * y,
    screen: ([x, y]: Point, z = 0): Point => [
      width / 2 + scale * ((x - v.cx) * c - (y - v.cy) * s),
      height * 0.55 - scale * (b * ((x - v.cx) * s + (y - v.cy) * c) + a * z),
    ],
    ground: (x: number, y: number): Point => {
      const i = (x - width / 2) / scale,
        j = (height * 0.55 - y) / (b * scale);
      return [v.cx + c * i + s * j, v.cy - s * i + c * j];
    },
  };
}
export function paint(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: Survey,
  v: Camera,
  film = false,
) {
  const { screen: p, depth, scale } = projection(width, height, scene.span, v);
  ctx.fillStyle = film ? "#738576" : "#101e30";
  ctx.fillRect(0, 0, width, height);
  function line(points: Point[], stroke: string, w: number, fill?: string) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    if (fill) {
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (w) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = w;
      ctx.stroke();
    }
  }
  const shapes = scene.shapes;
  for (const shape of shapes) {
    const { kind, points } = shape,
      xy = points.map((q) => p(q));
    if (kind === "green")
      line(xy, "#31465a", 0.6, film ? "#5a735f" : "#1c3544");
    if (kind === "water") line(xy, "#427797", 1, film ? "#427781" : "#104061");
    if (kind === "path") {
      line(xy, film ? "#525d60" : "#354e67", Math.max(3, scale * 11));
      ctx.setLineDash([6, 5]);
      line(xy, film ? "#c4b890" : "#7790a6", 0.85);
      ctx.setLineDash([]);
    }
  }
  if (!film) {
    const step = Math.pow(10, Math.floor(Math.log10(scene.span / v.zoom / 5)));
    const n = Math.ceil((Math.max(width, height) / scale / step) * 4);
    const x = Math.round(v.cx / step) * step,
      y = Math.round(v.cy / step) * step;
    for (let i = -n; i <= n; i++) {
      const r = n * step;
      line(
        [p([x + i * step, y - r]), p([x + i * step, y + r])],
        "#9bcefd16",
        0.7,
      );
      line(
        [p([x - r, y + i * step]), p([x + r, y + i * step])],
        "#9bcefd16",
        0.7,
      );
    }
  }
  const footprints = shapes
    .filter((s) => s.kind === "footprint")
    .map((s) => {
      const [x, y] = s.points.reduce(
        ([a, b], [x, y]) => [a + x / s.points.length, b + y / s.points.length],
        [0, 0],
      );
      return { ...s, center: [x, y] as Point, d: depth([x, y]) };
    })
    .sort((a, b) => b.d - a.d);
  if (v.buildings)
    for (const { points, height: h, name, center } of footprints) {
      const base = points.map((q) => p(q)),
        roof = points.map((q) => p(q, h));
      line(
        base.map(([x, y]) => [x + h * 0.27 * scale, y + h * 0.28 * scale]),
        "",
        0,
        "#050b1666",
      );
      // Draw far faces first, then near faces and the roof.
      const sides = points
        .map((pt, i) => ({
          i,
          j: (i + 1) % points.length,
          d: depth(pt) + depth(points[(i + 1) % points.length]),
        }))
        .sort((a, b) => b.d - a.d);
      for (const { i, j } of sides)
        line(
          [base[i], base[j], roof[j], roof[i]],
          film ? "#464a4c" : "#405a76",
          0.6,
          film
            ? i % 2
              ? "#676861"
              : "#83877c"
            : i % 2
              ? "#1f324b"
              : "#263f59",
        );
      line(
        roof,
        film ? "#dedccf" : name ? "#6edbfa" : "#62839e",
        film ? 0.6 : 1,
        film ? (name ? "#7da2ae" : "#b1b3a9") : name ? "#226786" : "#3c5870",
      );
      if (scene.demo && points.length === 4) {
        const top = points.map(([x, y]) =>
          p(
            [
              center[0] + (x - center[0]) * 0.7,
              center[1] + (y - center[1]) * 0.6,
            ],
            h + 0.4,
          ),
        );
        line(
          top,
          film ? "#777975" : "#65839c",
          0.6,
          film ? "#939a95" : "#344e67",
        );
        if (name)
          for (let j = 1; j < 6; j++) {
            const a = top[0],
              b = top[1],
              c = top[3],
              d = top[2];
            line(
              [
                [
                  a[0] + ((b[0] - a[0]) * j) / 6,
                  a[1] + ((b[1] - a[1]) * j) / 6,
                ],
                [
                  c[0] + ((d[0] - c[0]) * j) / 6,
                  c[1] + ((d[1] - c[1]) * j) / 6,
                ],
              ],
              "#86ccdf",
              1,
            );
          }
      }
    }
  if (film) return;
  if (v.trail) {
    const fixes = scene.track;
    ctx.beginPath();
    for (const [i, f] of fixes.entries()) {
      const xy = p([f.x, f.y], f.z);
      if (!i || f.t - fixes[i - 1].t > 5) ctx.moveTo(...xy);
      else ctx.lineTo(...xy);
    }
    ctx.strokeStyle = "#072532";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = "#57e1d2";
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }
  const labels: Point[] = [];
  for (const s of [...footprints, ...shapes.filter((s) => s.kind === "site")]) {
    if (!s.name) continue;
    const [x, y] = p(
      "center" in s ? (s.center as Point) : s.points[0],
      s.height,
    );
    if (x < 0 || x > width || y < 0 || y > height) continue;
    ctx.fillStyle = "#f8c46a";
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, 2 * Math.PI);
    ctx.fill();
    if (
      !v.labels ||
      labels.some(([i, j]) => Math.abs(x - i) < 110 && Math.abs(y - j) < 29)
    )
      continue;
    labels.push([x, y]);
    ctx.font = "600 12px system-ui";
    const title = s.name.slice(0, 22);
    const w = ctx.measureText(title).width;
    ctx.fillStyle = "#071220ef";
    ctx.fillRect(x - w / 2 - 7, y - 31, w + 14, 22);
    ctx.fillStyle = "#f2f7ff";
    ctx.fillText(title, x - w / 2, y - 16);
  }
}
export function marker(
  ctx: CanvasRenderingContext2D,
  p: ReturnType<typeof projection>,
  fix: Fix | undefined,
  ruler: Point[],
) {
  if (fix) {
    const xy: Point = [fix.x, fix.y],
      pos = p.screen(xy, fix.z);
    ctx.beginPath();
    ctx.moveTo(...p.screen(xy));
    ctx.lineTo(...pos);
    ctx.strokeStyle = "#ffffffaa";
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const [r, color] of [
      [16, "#44ffda44"],
      [8, "#061b27"],
      [6, "#ffffff"],
      [4, "#19d5bb"],
    ] as const) {
      ctx.beginPath();
      ctx.arc(...pos, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
  ctx.beginPath();
  for (const q of ruler) ctx.lineTo(...p.screen(q));
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#ffc757";
  ctx.stroke();
  for (const q of ruler) {
    ctx.fillStyle = "#ffc757";
    ctx.beginPath();
    ctx.arc(...p.screen(q), 5, 0, Math.PI * 2);
    ctx.fill();
  }
}
