import { useState, useRef, type CSSProperties } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  ArrowRight,
  Boxes,
  Building2,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock3,
  Crosshair,
  FileText,
  Focus,
  GitFork,
  Layers3,
  LocateFixed,
  MapPin,
  MapPinOff,
  Maximize2,
  Minus,
  Package,
  Plus,
  Radar,
  RefreshCw,
  Search,
  Truck,
  Upload,
  Warehouse,
  X,
} from "lucide-react";
import { api, number, type Dataset, type Item, type Account } from "./api";
import { Modal } from "./panels";

type Brief = {
  pending: { label: string; kind: string; path: string; code: string }[];
  unread: number;
  imported: string | null;
  warehouses: number;
  mapped: number;
  cartons: number;
  regions: Record<string, number>;
  shipments: number;
  invoices: number;
};
export function useBrief(account: Account, revision?: number) {
  return useQuery({
    queryKey: ["brief", account.workspace, account.epoch, revision],
    enabled: revision !== undefined,
    queryFn: () => api<Brief>("briefing"),
    refetchInterval: 15000,
  });
}
export function Finder({
  data,
  close,
  open,
}: {
  data: Dataset;
  close: () => void;
  open: (id: string) => void;
}) {
  const [term, change] = useState("");
  const found = data.objects
    .filter((o) =>
      [o.code, o.name, o.region, o.kind]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
    )
    .slice(0, 30);
  return (
    <Modal title="Find a record" close={close}>
      <label className="row find-everywhere">
        <Search size={16} />
        <input
          data-initial-focus
          placeholder="Search names, codes, regions or types"
          aria-label="Search records"
          value={term}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && found[0]) {
              close();
              open(found[0].id);
            }
          }}
        />
      </label>
      {!found.length && <p>No matching records in this view.</p>}
      {found.map((r) => (
        <button
          className="relation"
          key={r.id}
          onClick={() => {
            close();
            open(r.id);
          }}
        >
          <span className="code">{r.code}</span>
          {r.name}
          <small>{r.kind}</small>
          <ChevronRight size={15} />
        </button>
      ))}
      {data.partial && (
        <p>
          Searching the first 1,000 visible records. Use Explore for all
          warehouses.
        </p>
      )}
    </Modal>
  );
}
type XY = [number, number];
const sites: XY[][] = [
  [
    [331, 142],
    [237, 66],
    [141, 51],
    [56, 106],
    [85, 193],
    [40, 251],
    [163, 312],
    [259, 284],
    [359, 251],
    [310, 206],
  ],
  [
    [737, 157],
    [677, 101],
    [587, 130],
    [512, 174],
    [487, 252],
    [540, 315],
    [641, 302],
    [739, 319],
    [776, 244],
    [691, 241],
  ],
];
const centers: XY[] = [
  [196, 180],
  [621, 208],
];
const icons = { warehouse: Warehouse, shipment: Truck, invoice: FileText };
const colors = {
  warehouse: "#62b5ff",
  shipment: "#f9b25b",
  invoice: "#b19bff",
};
const iconFor = (row: Item) => icons[row.kind as keyof typeof icons] || Boxes;
const tint = (row: Item) =>
  colors[row.kind as keyof typeof colors] || "#4ee1c0";
function NetworkPlot({
  data,
  active,
  pick,
}: {
  data: Dataset;
  active: Item;
  pick: (row: Item) => void;
}) {
  const [scale, zoom] = useState(1);
  const [shift, pan] = useState<XY>([0, 0]);
  const [full, maximize] = useState(false);
  const drag = useRef<XY | null>(null);
  const rows = data.objects.filter((o) => o.kind === "warehouse");
  const regions = [...new Set(rows.map((r) => r.region))].slice(0, 2);
  const points = new Map<string, XY>();
  const spokes: { a: XY; b: XY; id: string }[] = [];
  regions.forEach((region, index) => {
    const members = rows.filter((r) => r.region === region);
    members.slice(0, 10).forEach((r, i) => {
      const p = sites[index][i];
      points.set(r.id, p);
      spokes.push({ a: centers[index], b: p, id: r.id });
    });
  });
  const linked = data.links
    .filter((e) => points.has(e.origin_id))
    .map((e) => e.target_id);
  const shipment = data.objects.find(
    (o) => o.kind === "shipment" && linked.includes(o.id),
  );
  if (shipment) {
    points.set(shipment.id, [433, 97]);
    const targets = data.links
      .filter((e) => e.origin_id === shipment.id)
      .map((e) => e.target_id);
    data.objects
      .filter((o) => targets.includes(o.id))
      .slice(0, 3)
      .forEach((row, i) =>
        points.set(
          row.id,
          [
            [327, 38],
            [465, 25],
            [565, 58],
          ][i] as XY,
        ),
      );
  }
  const related = data.links.flatMap((e) =>
    e.origin_id === active.id
      ? [e.target_id]
      : e.target_id === active.id
        ? [e.origin_id]
        : [],
  );
  function reset() {
    zoom(1);
    pan([0, 0]);
  }
  const scene = (
    <div className="constellation">
      <div className="plot-buttons">
        <button
          title="Zoom in"
          aria-label="Zoom in"
          onClick={() => zoom(Math.min(3, scale + 0.25))}
        >
          <Plus />
        </button>
        <button
          title="Zoom out"
          aria-label="Zoom out"
          onClick={() => zoom(Math.max(0.5, scale - 0.25))}
        >
          <Minus />
        </button>
        <button title="Fit to view" aria-label="Fit to view" onClick={reset}>
          <Focus />
        </button>
      </div>
      <svg
        className="sky"
        viewBox="0 -5 828 361"
        aria-label="Regional warehouse groups and linked records"
        onPointerDown={(e) => {
          if ((e.target as Element).closest('[role="button"]')) return;
          drag.current = [e.clientX, e.clientY];
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const factor = 1 / (e.currentTarget.getScreenCTM()?.a || 1);
          pan([
            shift[0] + (e.clientX - drag.current[0]) * factor,
            shift[1] + (e.clientY - drag.current[1]) * factor,
          ]);
          drag.current = [e.clientX, e.clientY];
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <defs>
          <radialGradient id="cluster">
            <stop stopColor="#2f8ee6" stopOpacity=".16" />
            <stop offset="100%" stopColor="#2f8ee6" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g
          transform={
            "translate(" +
            (414 + shift[0]) +
            " " +
            (176 + shift[1]) +
            ") scale(" +
            scale +
            ") translate(-414 -176)"
          }
        >
          {regions.map((region, i) => (
            <g
              key={region}
              transform={"translate(" + centers[i].join(" ") + ")"}
            >
              <ellipse rx="210" ry="168" fill="url(#cluster)" />
              <circle
                r="96"
                stroke="#75acdb"
                strokeOpacity=".15"
                fill="none"
                strokeDasharray="3 6"
              />
              <circle
                r="136"
                stroke="#75acdb"
                strokeOpacity=".09"
                fill="none"
              />
            </g>
          ))}
          {spokes.map(({ a, b, id }) => (
            <line
              key={id}
              x1={a[0]}
              y1={a[1]}
              x2={b[0]}
              y2={b[1]}
              stroke={id === active.id ? "#62b5ff" : "#51789c"}
              strokeWidth={id === active.id ? 2 : 1.15}
              strokeDasharray="4 4"
            />
          ))}
          {data.links.map((e, i) => {
            const a = points.get(e.origin_id),
              b = points.get(e.target_id);
            if (!a || !b) return null;
            return (
              <g key={i}>
                <line
                  x1={a[0]}
                  y1={a[1]}
                  x2={b[0]}
                  y2={b[1]}
                  stroke={e.kind === "dispatched" ? "#ffc46d" : "#ab9bd8"}
                  strokeWidth="1.7"
                />
                <circle
                  cx={(a[0] + b[0]) / 2}
                  cy={(a[1] + b[1]) / 2}
                  r="2.6"
                  fill="#e3eaf8"
                />
              </g>
            );
          })}
          {regions.map((region, i) => (
            <g
              key={region}
              transform={"translate(" + centers[i].join(" ") + ")"}
            >
              <path
                d="M0 -31 27 -15 27 15 0 31 -27 15 -27 -15Z"
                fill="#133d43"
                stroke="#4ddac2"
                strokeWidth="1.7"
              />
              <Layers3 x="-12" y="-12" size="24" color="#5fe8d0" />
              <text y="51" textAnchor="middle" className="plot-region">
                {region?.slice(0, 14) || "Unassigned"}
              </text>
            </g>
          ))}
          {data.objects.map((row) => {
            const at = points.get(row.id);
            if (!at) return null;
            const selected = active.id === row.id;
            const c = tint(row);
            const Icon = iconFor(row);
            const r = selected ? 21 : row.kind === "warehouse" ? 13 : 16;
            return (
              <g
                key={row.id}
                transform={"translate(" + at.join(" ") + ")"}
                role="button"
                tabIndex={0}
                aria-pressed={selected}
                aria-label={"Inspect " + row.code + " " + row.name}
                className="vertex"
                onClick={() => pick(row)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    pick(row);
                  }
                }}
              >
                <title>
                  {row.code} · {row.name}
                </title>
                {selected && (
                  <>
                    <circle r="34" fill={c} fillOpacity=".11" />
                    <circle r="27" fill="none" stroke={c} strokeOpacity=".85" />
                  </>
                )}
                <circle
                  r={r}
                  stroke={c}
                  strokeWidth={related.includes(row.id) ? 2.7 : 1.45}
                  fill={selected ? "#1f70c5" : "#132337"}
                />
                <Icon
                  x={-r * 0.56}
                  y={-r * 0.56}
                  width={r * 1.12}
                  height={r * 1.12}
                  color={selected ? "white" : c}
                />
                <text
                  y={r + (selected ? 21 : 17)}
                  className={selected ? "picked" : ""}
                  textAnchor="middle"
                >
                  {row.code.slice(0, 9)}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
      <div className="legend row wrap">
        {[
          ["#62b5ff", "Warehouse"],
          ["#4ddac2", "Region"],
          ["#f9b25b", "Shipment"],
          ["#b19bff", "Invoice"],
        ].map(([color, name]) => (
          <span key={name}>
            <i style={{ background: color }} />
            {name}
          </span>
        ))}
        {points.size < data.objects.length && (
          <span>
            {points.size} of {data.objects.length} nodes
          </span>
        )}
      </div>
    </div>
  );
  return (
    <div className="panel network-box">
      <div className="sectionbar">
        <GitFork />
        <h2>Supply network</h2>
        <span className="section-meta">{points.size} nodes</span>
        <div className="right row">
          <Link to="/graph">
            Graph <ArrowUpRight />
          </Link>
          <button aria-label="Enlarge network" onClick={() => maximize(true)}>
            <Maximize2 />
          </button>
        </div>
      </div>
      {full ? (
        <Modal title="Supply network" close={() => maximize(false)}>
          {scene}
        </Modal>
      ) : (
        scene
      )}
    </div>
  );
}
function Inspector({
  row,
  data,
  open,
  pick,
}: {
  row: Item;
  data: Dataset;
  open: (id: string) => void;
  pick: (row: Item) => void;
}) {
  const Icon = iconFor(row);
  const [width, resize] = useState(330);
  const edges = data.links.filter(
    (l) => l.origin_id === row.id || l.target_id === row.id,
  );
  const isSite = row.kind === "warehouse";
  return (
    <article
      className="panel inspector"
      style={{ "--inspect": width + "px" } as CSSProperties}
    >
      <div
        className="resize"
        role="separator"
        aria-label="Inspector width"
        aria-orientation="vertical"
        aria-valuemin={270}
        aria-valuemax={430}
        aria-valuenow={width}
        tabIndex={0}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            resize(
              Math.round(
                Math.min(
                  430,
                  Math.max(
                    270,
                    e.currentTarget.parentElement!.getBoundingClientRect()
                      .right - e.clientX,
                  ),
                ),
              ),
            );
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            resize(
              Math.min(
                430,
                Math.max(270, width + (e.key === "ArrowLeft" ? 10 : -10)),
              ),
            );
          }
        }}
      />
      <div className="sectionbar">
        <Crosshair />
        <h2>Inspector</h2>
        <span className="right mono">REV {row.revision}</span>
      </div>
      <div className="inspect-data">
        <div className="row object-name">
          <span style={{ color: tint(row) }}>
            <Icon size={22} />
          </span>
          <div>
            <h2>{row.name}</h2>
            <small>
              {row.kind} · {row.code}
            </small>
          </div>
        </div>
        {isSite && (
          <dl>
            <div>
              <dt>Stock</dt>
              <dd>{number(row.cartons)} cartons</dd>
            </div>
            <div>
              <dt>Region</dt>
              <dd>{row.region || "Unassigned"}</dd>
            </div>
            <div>
              <dt>Last inspection</dt>
              <dd>{row.inspection || "Unknown"}</dd>
            </div>
            <div>
              <dt>Coordinates</dt>
              <dd>
                {row.point
                  ? row.point
                      .slice()
                      .reverse()
                      .map((x) => x.toFixed(4))
                      .join(", ")
                  : "Unplotted"}
              </dd>
            </div>
          </dl>
        )}
        <div className="inspect-links">
          <h3>
            Linked records <small>{edges.length}</small>
          </h3>
          {edges.length === 0 ? (
            <p>No visible links</p>
          ) : (
            edges.map((e, i) => {
              const other = data.objects.find(
                (r) =>
                  r.id === (e.origin_id === row.id ? e.target_id : e.origin_id),
              );
              if (!other) return null;
              const Symbol = iconFor(other);
              return (
                <button key={i} onClick={() => pick(other)}>
                  <Symbol size={16} color={tint(other)} />
                  {other.code} · {other.name}
                  <ChevronRight className="right" size={14} />
                </button>
              );
            })
          )}
        </div>
        <button className="inspect-open" onClick={() => open(row.id)}>
          Open record <ArrowRight size={15} />
        </button>
      </div>
    </article>
  );
}
type Props = {
  account: Account;
  data: Dataset;
  open: (id: string) => void;
  refresh: () => void;
  go: (destination: string, region?: string) => void;
  brief?: Brief;
  retry: () => void;
  error?: string;
  updated: number;
  recent: string[];
};
export function Command({
  account,
  data,
  open,
  go,
  brief,
  error,
  retry,
  refresh,
  updated,
  recent,
}: Props) {
  const [id, pin] = useState("");
  const [region, setRegion] = useState("");
  const [dismissed, hide] = useState(false);
  const navigate = useNavigate();
  const sites = data.objects.filter((o) => o.kind === "warehouse");
  const active =
    data.objects.find((o) => o.id === id) ?? sites[0] ?? data.objects[0];
  const subset = sites
    .filter((s) => !region || s.region === region)
    .slice(0, 24);
  const peak = Math.max(1, ...subset.map((r) => r.cartons));
  const canImport = ["analyst", "steward"].includes(account.role);
  const pick = (row: Item) => {
    pin(row.id);
    hide(false);
  };
  if (!brief || error)
    return (
      <div className="pad panel">
        <p role="status">{error || "Reading workspace…"}</p>
        {error && <button onClick={retry}>Retry</button>}
      </div>
    );
  const { pending } = brief;
  const stats = [
    {
      label: "Warehouses",
      value: brief.warehouses,
      info: Object.keys(brief.regions).length + " regions",
      Icon: Building2,
      to: "/browse",
    },
    {
      label: "Stock on hand",
      value: brief.cartons,
      info: "cartons",
      Icon: Package,
      to: "/explore",
    },
    {
      label: "Mapped sites",
      value: brief.mapped,
      info: "of " + brief.warehouses,
      Icon: MapPin,
      to: "/maps",
    },
    {
      label: "Needs review",
      value: pending.length,
      info: "data checks",
      Icon: CircleAlert,
      to: "#review",
    },
  ];
  return (
    <div className="command">
      <div className="command-title row wrap">
        <h1>Command center</h1>
        <div className="right row">
          <small>
            <Clock3 size={13} />
            Updated{" "}
            {new Date(updated).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })}
          </small>
          <button
            aria-label="Refresh command center"
            title="Refresh"
            onClick={refresh}
          >
            <RefreshCw size={15} />
          </button>
          <Link className="analyze-link" to="/intelligence">
            <Radar size={16} />
            Analyze stock
          </Link>
          {canImport && (
            <button className="primary" onClick={() => go("/imports")}>
              <Upload size={15} />
              Import data
            </button>
          )}
        </div>
      </div>
      {data.partial && (
        <p className="warn">
          Network and stock bars show a sample. Use Explore to query all sites.
        </p>
      )}
      <div className="overview">
        {stats.map(({ Icon, label, value, info, to }) => (
          <button
            key={label}
            onClick={() =>
              to === "#review"
                ? document.getElementById("review")?.focus()
                : go(to)
            }
          >
            <span className="stat-icon">
              <Icon size={19} />
            </span>
            <span>
              <span className="stat-label">{label}</span>
              <strong>{number(value)}</strong>
              <small>{info}</small>
            </span>
          </button>
        ))}
      </div>
      {active ? (
        <div className="workbench">
          <NetworkPlot data={data} active={active} pick={pick} />
          {!dismissed ? (
            <div className="inspect-wrap">
              <button
                className="close-inspect"
                title="Close inspector"
                onClick={() => hide(true)}
              >
                <X size={15} />
              </button>
              <Inspector row={active} data={data} open={open} pick={pick} />
            </div>
          ) : (
            <button className="restore-inspect" onClick={() => hide(false)}>
              <Crosshair size={17} />
              Inspector
            </button>
          )}
        </div>
      ) : (
        <div className="panel empty">
          <Warehouse size={32} />
          <h2>Start with a warehouse import</h2>
          <p>
            {canImport
              ? "Choose Import data to review a sample file or your own synthetic data."
              : "Your workspace has no visible sites."}
          </p>
        </div>
      )}
      <div className="lower">
        <section className="panel">
          <div className="sectionbar">
            <Boxes />
            <h2>Stock by warehouse</h2>
            <span className="section-meta">Cartons</span>
            <select
              className="right"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              aria-label="Chart region"
            >
              <option value="">All regions</option>
              {Object.keys(brief.regions).map((key) => (
                <option key={key}>{key}</option>
              ))}
            </select>
          </div>
          {subset.length ? (
            <div className="distribution">
              {subset.map((r) => (
                <button
                  key={r.id}
                  title={r.name + " · " + r.cartons + " cartons"}
                  aria-label={r.name + " · " + r.cartons + " cartons"}
                  aria-pressed={active?.id === r.id}
                  onClick={() => {
                    pick(r);
                    document
                      .querySelector(".workbench")
                      ?.scrollIntoView({ block: "nearest" });
                  }}
                >
                  <b>{number(r.cartons)}</b>
                  <span
                    style={{
                      height: Math.max(2, (80 * r.cartons) / peak) + "px",
                    }}
                  />
                  <small>{r.code}</small>
                </button>
              ))}
            </div>
          ) : (
            <p className="pad">No stock data</p>
          )}
          <div className="section-foot row">
            <button onClick={() => go("/browse", region)}>
              View inventory <ArrowRight size={14} />
            </button>
            <small className="right">{subset.length} sites shown</small>
          </div>
        </section>
        <section className="panel review" id="review" tabIndex={-1}>
          <div className="sectionbar">
            <LocateFixed />
            <h2>Review queue</h2>
            <span className="count">{pending.length}</span>
            <Link className="right" to="/inbox">
              Inbox <ArrowUpRight />
            </Link>
          </div>
          <div className="pending">
            {pending.length ? (
              pending.map(({ label, code, path, kind }, i) => (
                <button
                  key={i}
                  onClick={() =>
                    path.startsWith("/objects/")
                      ? open(path.split("/")[2])
                      : navigate(path)
                  }
                >
                  {kind === "location" ? <MapPinOff /> : <CircleAlert />}
                  <span>{label}</span>
                  <small className="right">{code}</small>
                  <ChevronRight />
                </button>
              ))
            ) : (
              <p className="row pad">
                <CircleCheck size={18} />
                No pending checks
              </p>
            )}
          </div>
        </section>
      </div>
      <div className="row wrap command-footer">
        <small>
          Last import ·{" "}
          {brief.imported ? new Date(brief.imported).toLocaleString() : "None"}
        </small>
        <small>Revision {data.watermark}</small>
        {recent.length > 0 && <small>Recently viewed</small>}
        {recent
          .map((id) => data.objects.find((r) => r.id === id))
          .map(
            (r) =>
              r && (
                <button className="link" key={r.id} onClick={() => open(r.id)}>
                  {r.code}
                </button>
              ),
          )}
      </div>
    </div>
  );
}
