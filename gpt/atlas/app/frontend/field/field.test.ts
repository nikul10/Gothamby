import { it, expect } from "vitest";
import { header, survey, sample, summary, campus } from "./survey";
import { initial, projection } from "./render";
import { flags, compare, edgeChange, orientation } from "./analysis";
import { Monitor } from "./link";
import csv from "../../../public/example-flight.csv?raw";
import geo from "../../../public/example-site.geojson?raw";

it("loads the demonstration CSV and GeoJSON into one local grid", () => {
  const s = survey(csv, geo);
  expect(s.shapes).toHaveLength(3);
  expect(s.track).toHaveLength(6);
  expect(s.shapes[0].height).toBe(16);
  expect(s.origin?.[0]).toBeCloseTo(0.0008, 6);
  expect(sample(s.track, 1.5)?.z).toBe(10);
  expect(sample(s.track, -1)).toBeUndefined();
  expect(sample(s.track, 16)).toBeUndefined();
  expect(summary(s.track).peak).toBe(20);
  expect(summary(campus().track).gaps).toBe(0);
});
it("isolates missing intervals from distances and the replay marker", () => {
  const { track } = survey(header + "\n0,0,0,0,100\n6,0.001,0,15,20", "");
  expect(sample(track, 3)).toBeUndefined();
  expect(sample(track, 6)?.battery).toBe(20);
  expect(summary(track)).toEqual({ gaps: 1, distance: 0, low: 6, peak: 15 });
});
it("rejects invalid times, coordinates, dimensions and open rings", () => {
  for (const suffix of [
    "0,0,0,0,8",
    "1,0,0,0,101",
    "1,0,0,NaN,6",
    "1,0,85,0,9",
    "1,1,0,2,65",
    "1,0,,4,5",
  ]) {
    expect(() => survey(header + "\n0,0,0,0,40\n" + suffix, "")).toThrow();
  }
  expect(() =>
    survey("", geo.replace("0.0006,0.0002", "0.0004,0.0002")),
  ).toThrow();
  expect(() =>
    survey("", geo.replace('"height_m":16', '"height_m":501')),
  ).toThrow();
  expect(() => survey("", "")).toThrow();
});
it("inverts ground projection after rotation, tilt, pan and zoom", () => {
  for (const yaw of [-75, 0, 60, 360])
    for (const tilt of [0, 47, 72]) {
      const v = projection(713, 360, 920, {
        ...initial,
        yaw,
        tilt,
        zoom: 2.3,
        cx: 180,
        cy: 17,
      });
      const p = v.ground(...v.screen([138, -59]));
      expect(p[0]).toBeCloseTo(138, 8);
      expect(p[1]).toBeCloseTo(-59, 8);
    }
});
it("compares brightness and edges and coalesces contiguous exposure flags", () => {
  const black = new Uint8ClampedArray(64 * 64 * 4),
    white = black.map(() => 255);
  expect(compare(white, black)).toEqual({ light: 100, change: 100 });
  const gradient = (vertical: boolean) =>
    black.map((_, i) =>
      Math.floor(i / (vertical ? 4 : 256)) % 8 < 4 ? 255 : 0,
    );
  const a = orientation(gradient(true), 64),
    b = orientation(gradient(false), 64);
  expect(edgeChange(a, a)).toBe(0);
  expect(edgeChange(a, b)).toBe(100);
  const normal = { light: 50, change: 2, edges: 3, tag: "" };
  const rows = [
    normal,
    normal,
    { ...normal, light: 5 },
    { ...normal, light: 6 },
    normal,
    { ...normal, light: 98 },
    normal,
    { ...normal, edges: 53, change: 9 },
    normal,
    { ...normal, change: 39 },
  ];
  expect(flags(rows.map((r, t) => ({ ...r, t }))).map((r) => r.t)).toEqual([
    2, 5, 7, 9,
  ]);
});
// Unsigned wire examples generated with mavlink/c_library_v2, system 42,
// component 1. These exercise the parser independently of its own checksum.
const bytes = (hex: string) =>
  Uint8Array.from(hex.match(/../g)!, (s) => parseInt(s, 16));
const v2 =
  "fd090000002a010000000000000002030003039a9ffd1f0000012a010100000700000007000000070000009a013c3cd2003200000000000000000000004a713c";
const v1 =
  "fe09022a01000000000002030003033ef3fe1f032a01010700000007000000070000009a013c3cd2003200000000000000000000004ac1d8";
it("accepts fragmented MAVLink streams and leading noise across all packet boundaries", () => {
  for (const wire of [v1, v2]) {
    const buffer = bytes("202100" + wire);
    for (let i = 0; i <= buffer.length; i++) {
      const monitor = new Monitor();
      monitor.push(buffer.slice(0, i), 100);
      monitor.push(buffer.slice(i), 100);
      expect(monitor.health).toEqual({
        source: "42.1",
        count: 2,
        last: 100,
        status: 100,
        heartbeat: 100,
        battery: 74,
        volts: 15.42,
        load: 41,
        drop: 0.5,
      });
      expect(monitor.pending.length).toBe(0);
    }
  }
});
it("ignores signed data and invalid checksums and recovers on the next frame", () => {
  const monitor = new Monitor();
  monitor.push(
    bytes(v2.slice(0, 42).replace("fd0900", "fd0901") + "00".repeat(13)),
    1,
  );
  expect(monitor.ignored).toBe(1);
  monitor.push(bytes(v1.replace("3ef3", "3eff").replace("c1d8", "c1dd")), 2);
  expect(monitor.invalid).toBe(2);
  expect(monitor.health).toBeUndefined();
  monitor.push(bytes(v2), 3);
  expect(monitor.health?.count).toBe(2);
});
