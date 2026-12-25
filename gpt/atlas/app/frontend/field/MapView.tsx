import { useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  RotateCcw,
  Ruler,
  Plus,
  Minus,
  Layers,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { initial, marker, paint, projection, type Camera } from "./render";
import { sample, summary, type Point, type Survey } from "./survey";
const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

export function MapView({ scene, time }: { scene: Survey; time: number }) {
  const [cam, set] = useState(initial);
  const [ruler, mark] = useState<Point[] | null>(null);
  const [layers, toggle] = useState(false);
  const base = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null);
  const start = useRef<{ point: Point; camera: Camera } | null>(null);
  const [[width, height], resize] = useState([600, 390]);
  const stats = useMemo(() => summary(scene.track), [scene]);
  const projector = useMemo(
    () => projection(width, height, scene.span, cam),
    [width, height, scene, cam],
  );
  const fix = sample(scene.track, time);
  const center = scene.origin;
  const range = scene.span * 2;
  const change = (patch: Partial<Camera>) =>
    set((c) => ({
      ...c,
      ...patch,
      zoom: clamp(patch.zoom ?? c.zoom, 0.5, 10),
      tilt: clamp(patch.tilt ?? c.tilt, 0, 72),
      cx: clamp(patch.cx ?? c.cx, -range, range),
      cy: clamp(patch.cy ?? c.cy, -range, range),
    }));
  useEffect(() => {
    const obs = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0)
        resize([
          Math.round(entry.contentRect.width),
          Math.round(entry.contentRect.height),
        ]);
    });
    obs.observe(base.current!);
    return () => obs.disconnect();
  }, []);
  useEffect(() => {
    const ctx = base.current!.getContext("2d")!;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    paint(ctx, width, height, scene, cam);
  }, [width, height, scene, cam]);
  useEffect(() => {
    const ctx = overlay.current!.getContext("2d")!;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, width, height);
    marker(ctx, projector, fix, ruler ?? []);
  }, [width, height, projector, fix, ruler]);
  const pointer = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };
  const step = scene.span / cam.zoom / 10;
  const scale = 10 ** Math.floor(Math.log10(96 / projector.scale));
  const bar =
    scale *
    (scale * projector.scale < 22 ? 5 : scale * projector.scale < 45 ? 2 : 1);
  return (
    <section className="fr-panel fr-map">
      <header className="row wrap">
        <Box size={17} />
        <h2>3D map</h2>
        <small>
          {scene.demo ? "Relief campus · schematic" : "Local survey"}
        </small>
        <button
          className="right"
          aria-expanded={layers}
          onClick={() => toggle(!layers)}
        >
          <Layers size={15} /> Layers
        </button>
      </header>
      {layers && (
        <div className="fr-layers row wrap">
          {(["labels", "buildings", "trail"] as const).map((k) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={cam[k]}
                onChange={() => change({ [k]: !cam[k] })}
              />
              {k}
            </label>
          ))}
        </div>
      )}
      <div className="fr-landscape">
        <canvas ref={base} aria-hidden width={width * 2} height={height * 2} />
        <canvas
          ref={overlay}
          width={width * 2}
          height={height * 2}
          tabIndex={0}
          role="img"
          aria-label="Survey map. Arrow keys pan, plus and minus zoom. Drag to pan."
          style={{ cursor: ruler ? "crosshair" : "grab" }}
          onKeyDown={(e) => {
            const moves: Record<string, Partial<Camera>> = {
              ArrowUp: { cy: cam.cy + step },
              ArrowDown: { cy: cam.cy - step },
              ArrowLeft: { cx: cam.cx - step },
              ArrowRight: { cx: cam.cx + step },
              "+": { zoom: cam.zoom * 1.25 },
              "-": { zoom: cam.zoom / 1.25 },
            };
            if (Object.hasOwn(moves, e.key)) {
              e.preventDefault();
              change(moves[e.key]);
            }
          }}
          onPointerDown={(e) => {
            const point = pointer(e);
            if (ruler) {
              const at = projector.ground(...point);
              mark(ruler.length === 1 ? [...ruler, at] : [at]);
              return;
            }
            e.currentTarget.setPointerCapture(e.pointerId);
            start.current = { point, camera: cam };
          }}
          onPointerMove={(e) => {
            if (
              !start.current ||
              !e.currentTarget.hasPointerCapture(e.pointerId)
            )
              return;
            const v = start.current.camera,
              p = projection(width, height, scene.span, v);
            const a = p.ground(...start.current.point),
              b = p.ground(...pointer(e));
            change({ cx: v.cx + a[0] - b[0], cy: v.cy + a[1] - b[1] });
          }}
          onLostPointerCapture={() => {
            start.current = null;
          }}
        />
        <div
          className="fr-north"
          style={{
            transform:
              "rotate(" +
              (-Math.atan2(
                Math.sin((cam.yaw * Math.PI) / 180),
                Math.cos((cam.yaw * Math.PI) / 180) *
                  Math.cos((cam.tilt * Math.PI) / 180),
              ) *
                180) /
                Math.PI +
              "deg)",
          }}
        >
          N<div>▲</div>
        </div>
        <div className="fr-zoom">
          <button
            aria-label="Zoom in"
            onClick={() => change({ zoom: cam.zoom * 1.25 })}
          >
            <Plus size={16} />
          </button>
          <button
            aria-label="Zoom out"
            onClick={() => change({ zoom: cam.zoom / 1.25 })}
          >
            <Minus size={16} />
          </button>
          <button
            aria-label="Measure ground distance"
            title="Measure ground distance"
            aria-pressed={!!ruler}
            onClick={() => mark(ruler ? null : [])}
          >
            <Ruler size={16} />
          </button>
          <button
            aria-label="Reset map"
            onClick={() => {
              set(initial);
              mark(null);
            }}
          >
            <RotateCcw size={16} />
          </button>
        </div>
        {ruler && (
          <output>
            {ruler.length === 2
              ? Math.hypot(
                  ruler[1][0] - ruler[0][0],
                  ruler[1][1] - ruler[0][1],
                ).toFixed(1) + " m · ground"
              : "Pick two ground points"}
          </output>
        )}
        <div className="fr-scale" style={{ width: bar * projector.scale }}>
          {bar} m
        </div>
        <div className="fr-gridref">
          {center
            ? center[1].toFixed(4) + "°, " + center[0].toFixed(4) + "°"
            : "LOCAL GRID"}{" "}
          · {scene.shapes.length} features
        </div>
      </div>
      <div className="row wrap fr-camera">
        <button
          aria-label="Rotate left"
          onClick={() => change({ yaw: cam.yaw - 15 })}
        >
          <ChevronLeft size={15} />
        </button>
        <button
          aria-label="Rotate right"
          onClick={() => change({ yaw: cam.yaw + 15 })}
        >
          <ChevronRight size={15} />
        </button>
        <label className="row">
          Tilt{" "}
          <input
            type="range"
            min="0"
            max="72"
            value={cam.tilt}
            onChange={(e) => change({ tilt: +e.target.value })}
          />
          {cam.tilt}°
        </label>
        <button
          className="right"
          onClick={() => change({ tilt: cam.tilt ? 0 : 48 })}
        >
          {cam.tilt ? "Top view" : "3D view"}
        </button>
      </div>
      {!!scene.track.length ? (
        <div className="fr-stats">
          <div>
            <small>Height</small>
            <b>{fix ? Math.round(fix.z) + " m" : "—"}</b>
          </div>
          <div>
            <small>Battery</small>
            <b>{fix ? Math.round(fix.battery) + "%" : "—"}</b>
          </div>
          <div>
            <small>Track length</small>
            <b>{Math.round(stats.distance)} m</b>
          </div>
          <div>
            <small>Peak</small>
            <b>{Math.round(stats.peak)} m</b>
          </div>
          <div>
            <small>Gaps</small>
            <b>{stats.gaps}</b>
          </div>
        </div>
      ) : (
        <p className="fr-pad">Map only · No synchronized track.</p>
      )}
      {!!scene.track.length && !fix && (
        <p className="fr-pad">
          No position at this time. Intervals over 5 seconds are left empty.
        </p>
      )}
      {stats.low !== undefined && (
        <p className="fr-pad">
          Battery reached 20% or less at {stats.low.toFixed(1)} s.
        </p>
      )}
    </section>
  );
}
