import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { useEffect, useRef, useState } from "react";
import type { Item, Edge } from "./api";
import { MapPinOff, Network } from "lucide-react";
type Props = { rows: Item[]; open: (id: string) => void };

export function NetworkView({
  rows,
  open,
  links,
  objects,
}: Props & { links: Edge[]; objects: Item[] }) {
  const container = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const root =
    rows.find((r) => links.some((l) => l.origin_id === r.id)) ?? rows[0];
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
          layout: { name: "breadthfirst", directed: true, padding: 50 },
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
        graph.on("tap", "node", (e) => open(e.target.id()));
        destroy = () => {
          graph.destroy();
        };
      })
      .catch(() => setError(true));
    return () => {
      disposed = true;
      destroy?.();
    };
  }, [rows, expanded, objects, links, open]);
  return (
    <>
      <div className="row pad">
        <Network size={17} />
        <strong>{root?.code} relationships</strong>
        <button onClick={() => setExpanded(!expanded)}>
          {expanded ? "Collapse" : "Expand shipment"}
        </button>
      </div>
      {error ? (
        <p>Use the linked records below.</p>
      ) : (
        <div className="canvas" ref={container} />
      )}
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

export function MapView({ rows, open }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const plotted = rows.filter((x) => x.point);
  useEffect(() => {
    let disposed = false;
    let cleanup: () => void;
    import("maplibre-gl")
      .then(
        ({ setWorkerUrl, Map, Marker, NavigationControl, LngLatBounds }) => {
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
          cleanup = () => map.remove();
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
      {failed ? (
        <p className="pad">WebGL unavailable. Coordinates are listed below.</p>
      ) : (
        <div className="canvas" ref={ref} />
      )}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Location</th>
              <th>Longitude, latitude</th>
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
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
