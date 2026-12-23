import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Operation } from "./tools";
import type { Core } from "cytoscape";
import type { Map as LocalMap } from "maplibre-gl";
import { api, type Item, type Edge } from "./api";
import { MapPinOff, Network } from "lucide-react";
type Point = { id: string; x: number; y: number };
type Layout = {
  id: string;
  title: string;
  body: { source: string; positions: Point[]; expanded: boolean };
};
type Note = {
  id: string;
  title: string;
  body: { source: string; text: string; source_revision: number };
};
type Props = {
  edit: boolean;
  revision: number;
  refresh: () => void;
  select: (ids: string[]) => void;
  rows: Item[];
  open: (id: string) => void;
};

export function NetworkView({
  rows,
  open,
  links,
  objects,
  edit,
  revision,
  refresh,
  select,
}: Props & { links: Edge[]; objects: Item[] }) {
  const container = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const graphRef = useRef<Core | null>(null);
  const [origin, choose] = useState("");
  const [preset, restore] = useState<Point[]>();
  const layouts = useQuery({
    queryKey: ["layouts", revision],
    queryFn: () => api<Layout[]>("visuals/layout"),
    enabled: edit,
  });
  const root =
    rows.find((r) => r.id === origin) ??
    rows.find((r) => links.some((l) => l.origin_id === r.id)) ??
    rows[0];
  const first = links.filter((l) => l.origin_id === root?.id);
  const edges = expanded
    ? [
        ...first,
        ...links.filter((l) => first.some((e) => e.target_id === l.origin_id)),
      ]
    : first;
  const nodes = objects.filter(
    (o) => o.id === root?.id || edges.some((l) => l.target_id === o.id),
  );
  const [error, setError] = useState(false);
  useEffect(() => {
    let disposed = false;
    let destroy: () => void;
    import("cytoscape")
      .then(({ default: cy }) => {
        if (disposed || !container.current) return;
        const graph = cy({
          container: container.current,
          elements: [
            ...nodes.map((n) => ({
              data: { id: n.id, label: n.code + " · " + n.name, kind: n.kind },
            })),
            ...edges.map((e) => ({
              data: { source: e.origin_id, target: e.target_id, label: e.kind },
            })),
          ],
          layout: preset
            ? {
                name: "preset",
                positions: Object.fromEntries(
                  preset.map((p) => [p.id, { x: p.x, y: p.y }]),
                ),
                padding: 55,
              }
            : { name: "breadthfirst", directed: true, padding: 50 },
          maxZoom: 2,
          minZoom: 0.2,
          style: [
            {
              selector: "node",
              style: {
                "background-color": "#147c78",
                width: 32,
                height: 32,
                label: "data(label)",
                "font-size": 11,
                "text-margin-y": -8,
                color: "#182f46",
              },
            },
            {
              selector: 'node[kind="invoice"]',
              style: {
                "background-color": "#667b98",
                shape: "round-rectangle",
              },
            },
            {
              selector: 'node[kind="warehouse"]',
              style: { "background-color": "#225bd0" },
            },
            {
              selector: "edge",
              style: {
                label: "data(label)",
                "curve-style": "bezier",
                width: 1.5,
                "line-color": "#90a6ba",
                "target-arrow-shape": "triangle",
                "target-arrow-color": "#90a6ba",
                "font-size": 10,
                "text-background-color": "white",
                "text-background-opacity": 1,
                color: "#52657b",
              },
            },
          ],
        });
        graphRef.current = graph;
        graph.on("tap", "node", (e) => open(e.target.id()));
        destroy = () => {
          graphRef.current = null;
          graph.destroy();
        };
      })
      .catch(() => setError(true));
    return () => {
      disposed = true;
      destroy?.();
    };
  }, [rows, expanded, objects, links, open, origin, preset]);
  const bins = new Map<string, string[]>();
  for (const row of rows) {
    const key = row.inspection?.slice(0, 7) || "Unknown";
    bins.set(key, [...(bins.get(key) || []), row.id]);
  }
  return (
    <>
      <div className="row pad wrap">
        <Network size={17} />
        <strong>{root?.code} relationships</strong>
        <select
          aria-label="Graph origin"
          value={root?.id}
          onChange={(e) => {
            choose(e.target.value);
            restore(undefined);
          }}
        >
          {rows.map((r) => (
            <option key={r.id} value={r.id}>
              {r.code}
            </option>
          ))}
        </select>
        <button
          onClick={() => {
            restore(undefined);
            setExpanded(!expanded);
          }}
        >
          {expanded ? "Collapse" : "Expand shipment"}
        </button>
        <button onClick={() => graphRef.current?.fit(undefined, 55)}>
          Fit graph
        </button>
        {layouts.data?.map((layout) => (
          <button
            key={layout.id}
            disabled={!rows.some((r) => r.id === layout.body.source)}
            onClick={() => {
              choose(layout.body.source);
              setExpanded(layout.body.expanded);
              restore(layout.body.positions);
            }}
          >
            Restore {layout.title}
          </button>
        ))}
      </div>
      {error ? (
        <p>Use the linked records below.</p>
      ) : (
        <div className="canvas" ref={container} />
      )}
      <div className="pad row wrap">
        {edit && (
          <Operation
            path="studio"
            submit="Save layout"
            revision={revision}
            refresh={refresh}
            prepare={(fields) => ({
              ...fields,
              kind: "layout",
              source: root.id,
              expanded,
              positions: graphRef.current
                ?.nodes()
                .map((n) => ({ id: n.id(), ...n.position() })),
            })}
          >
            <label>
              Layout name
              <input required name="title" maxLength={90} />
            </label>
          </Operation>
        )}
        <div className="flow">
          <strong>Inspections by month</strong>
          {[...bins.entries()].sort().map(([month, ids]) => (
            <button key={month} onClick={() => select(ids)}>
              {month} · {ids.length}{" "}
              <meter min={0} max={rows.length} value={ids.length} />
            </button>
          ))}
          <button onClick={() => select([])}>Restore all dates</button>
        </div>
        <div className="flow">
          <strong>Distinct records</strong>
          {["warehouse", "shipment", "invoice"].map((kind) => (
            <span key={kind}>
              {kind} · {nodes.filter((n) => n.kind === kind).length}
            </span>
          ))}
        </div>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Origin</th>
              <th>Link</th>
              <th>Target</th>
            </tr>
          </thead>
          <tbody>
            {edges.map((e) => (
              <tr key={e.origin_id + e.target_id}>
                <td>{nodes.find((n) => n.id === e.origin_id)?.code}</td>
                <td>{e.kind}</td>
                <td>{nodes.find((n) => n.id === e.target_id)?.code}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="pad row wrap">
        {nodes.map((n) => (
          <button key={n.id} onClick={() => open(n.id)}>
            {n.code} · {n.name}
          </button>
        ))}
      </div>
    </>
  );
}

export function MapView({
  rows,
  open,
  edit,
  revision,
  refresh,
  select,
  start,
}: Props & { start: () => (ids: string[]) => void }) {
  const mapRef = useRef<LocalMap | null>(null);
  const [message, notify] = useState("");
  const notes = useQuery({
    queryKey: ["notes", revision],
    queryFn: () => api<Note[]>("visuals/annotation"),
  });
  const [opacity, fade] = useState(100);
  const [streets, show] = useState(true);
  async function viewport() {
    const marker = mapRef.current;
    if (!marker) return;
    const bounds = marker.getBounds();
    const commit = start();
    try {
      const subset = new Set<string>();
      let cursor: string | undefined;
      do {
        const page: { rows: Item[]; next_cursor?: string } = await api(
          "queries",
          {
            bbox: [
              bounds.getWest(),
              bounds.getSouth(),
              bounds.getEast(),
              bounds.getNorth(),
            ].join(","),
            cursor,
          },
        );
        page.rows.forEach((r) => subset.add(r.id));
        cursor = page.next_cursor;
      } while (cursor && subset.size < 1000);
      if (marker !== mapRef.current) return;
      const ids = rows.filter((r) => subset.has(r.id)).map((r) => r.id);
      if (ids.length && !cursor) {
        commit(ids);
        notify("");
      } else
        notify(
          cursor
            ? "Zoom in to select up to 1,000 sites"
            : "No matching sites in this area",
        );
    } catch (e) {
      notify((e as Error).message);
    }
  }
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const plotted = rows.filter((x) => x.point);
  useEffect(() => {
    let disposed = false;
    let cleanup: () => void;
    import("maplibre-gl")
      .then(
        ({
          setWorkerUrl,
          Map,
          Marker,
          NavigationControl,
          ScaleControl,
          LngLatBounds,
        }) => {
          if (disposed || !ref.current) return;
          if (!document.createElement("canvas").getContext("webgl2")) {
            setFailed(true);
            return;
          }
          setWorkerUrl(workerUrl);
          const map = new Map({
            container: ref.current,
            attributionControl: false,
            style: {
              version: 8,
              sources: {},
              layers: [
                {
                  id: "land",
                  type: "background",
                  paint: { "background-color": "#e5ede8" },
                },
              ],
            },
          });
          mapRef.current = map;
          cleanup = () => {
            mapRef.current = null;
            map.remove();
          };
          map.on("error", () => {
            if (!disposed) setFailed(true);
          });
          map.on("load", () => {
            map.once("idle", () => {
              if (ref.current && !disposed) ref.current.dataset.ready = "true";
            });
            map.addSource("network", {
              type: "geojson",
              data: {
                type: "FeatureCollection",
                features: Array.from({ length: 14 }, (_, i) => ({
                  type: "Feature",
                  properties: {},
                  geometry: {
                    type: "LineString",
                    coordinates:
                      i % 2
                        ? [
                            [71.95, 23 + i * 0.016],
                            [72.25, 22.98 + i * 0.016],
                          ]
                        : [
                            [72 + i * 0.018, 22.95],
                            [71.96 + i * 0.018, 23.25],
                          ],
                  },
                })),
              },
            });
            map.addLayer({
              id: "streets",
              type: "line",
              source: "network",
              paint: { "line-color": "#ffffff", "line-width": 4 },
            });
            map.addSource("water", {
              type: "geojson",
              data: {
                type: "LineString",
                coordinates: [
                  [71.94, 23.12],
                  [72.05, 23.11],
                  [72.12, 23.06],
                  [72.24, 23.03],
                ],
              },
            });
            map.addLayer({
              id: "river",
              type: "line",
              source: "water",
              paint: { "line-width": 11, "line-color": "#a9d5e6" },
            });
          });
          map.addControl(new NavigationControl());
          map.addControl(new ScaleControl());
          const bounds = new LngLatBounds();
          for (const row of plotted) {
            bounds.extend(row.point!);
            const dot = document.createElement("button");
            dot.className = "pin";
            dot.title = row.code + " · " + row.name;
            dot.setAttribute("aria-label", dot.title);
            dot.onclick = () => open(row.id);
            new Marker({ element: dot }).setLngLat(row.point!).addTo(map);
          }
          if (plotted.length)
            map.fitBounds(bounds, { padding: 45, maxZoom: 13, duration: 0 });
        },
      )
      .catch(() => setFailed(true));
    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [rows, open]);
  return (
    <>
      <div className="pad row wrap">
        <strong>Schematic map</strong> {plotted.length} plotted{" "}
        <MapPinOff size={16} /> {rows.length - plotted.length} unplotted
      </div>
      <div className="row wrap pad">
        <label className="row">
          <input
            type="checkbox"
            checked={streets}
            onChange={(e) => {
              show(e.target.checked);
              if (mapRef.current?.getLayer("streets"))
                mapRef.current.setLayoutProperty(
                  "streets",
                  "visibility",
                  e.target.checked ? "visible" : "none",
                );
            }}
          />
          Street grid
        </label>
        <label>
          Warehouse opacity
          <input
            type="range"
            min="10"
            max="100"
            value={opacity}
            onChange={(e) => fade(+e.target.value)}
          />
        </label>
        {!failed && <button onClick={viewport}>Select in viewport</button>}
        <button onClick={() => select([])}>Clear map selection</button>
        <small>Blue line · River · Dots · Warehouses</small>
        {message && <span role="status">{message}</span>}
      </div>
      {failed ? (
        <p className="pad">WebGL unavailable. Coordinates are listed below.</p>
      ) : (
        <div
          className="canvas"
          ref={ref}
          style={{ "--marker-opacity": opacity / 100 } as React.CSSProperties}
        />
      )}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Location</th>
              <th>Longitude, latitude</th>
              <th>Map notes</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <button className="link" onClick={() => open(r.id)}>
                    {r.code} · {r.name}
                  </button>
                </td>
                <td>{r.point?.join(", ") || "Unplotted"}</td>
                <td>
                  {notes.data
                    ?.filter((note) => note.body.source === r.id)
                    .map((note) => (
                      <p key={note.id}>
                        v{note.body.source_revision} · {note.body.text}
                      </p>
                    ))}
                  {edit && r.point && (
                    <details>
                      <summary>Add note</summary>
                      <Operation
                        path="studio"
                        revision={revision}
                        refresh={refresh}
                        submit="Pin note"
                        prepare={(fields) => ({
                          ...fields,
                          kind: "annotation",
                          source: r.id,
                        })}
                      >
                        <input
                          name="text"
                          aria-label={"Map note " + r.code}
                          required
                          maxLength={500}
                        />
                      </Operation>
                    </details>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
