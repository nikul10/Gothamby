import { Agency, ChooseInterface, profiles } from "../agency";
import type { Portal } from "../api";
import { Command, Finder, useBrief } from "../command";
import { Intelligence } from "../intelligence";
import { Tools } from "../tools";
import { Access, Catalog } from "../governance";
import { createRoot } from "react-dom/client";
import {
  Component,
  type ReactNode,
  useState,
  useMemo,
  useCallback,
  useRef,
  useEffect,
} from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  BrowserRouter,
  useLocation,
  useNavigate,
  Link,
} from "react-router-dom";
import {
  Radar,
  LayoutDashboard,
  Inbox,
  MessagesSquare,
  ScanSearch,
  BookOpen,
  Presentation,
  Film,
  GitMerge,
  Sun,
  Moon,
  Bell,
  Menu,
  X,
  Bookmark,
  ArrowRight,
  Boxes,
  ChevronRight,
  FileText,
  Globe2,
  Layers3,
  LogOut,
  Map as MapIcon,
  Network,
  PanelLeft,
  Search,
  Table2,
  Upload,
  Warehouse,
  MapPin,
  ShieldCheck,
  ArrowUpDown,
  ChartColumn,
  PackageOpen,
  BriefcaseBusiness,
} from "lucide-react";
import {
  api,
  identify,
  number,
  total,
  selectRows,
  selectionGate,
  type Saved,
  type Account,
  type Dataset,
  type Item,
} from "../api";
import { Modal, Importer, Publish, Profile, Snapshot } from "../panels";
import { MapView, NetworkView } from "../visuals";
import "maplibre-gl/dist/maplibre-gl.css";
import "../style.css";
import "../workspace.css";
import "../intelligence.css";
import "../agency.css";
import "../shift.css";
import "../insights/insights.css";

const client = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: true, gcTime: 0 },
  },
});
function Brand() {
  return (
    <strong className="brand">
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M1 28 15 3h3l-4 10-8 15zM11 28l8-18 12 18h-6l-5-8-4 8z" />
      </svg>
      ATLAS
    </strong>
  );
}
function Login() {
  const [portal, choose] = useState<Portal>();
  if (!portal) return <ChooseInterface brand={<Brand />} choose={choose} />;
  return <SignIn key={portal} portal={portal} back={() => choose(undefined)} />;
}
function SignIn({ portal, back }: { portal: Portal; back: () => void }) {
  const [mode, setMode] = useState("session");
  const [notice, setNotice] = useState("");
  const title =
    mode === "session"
      ? "Sign in"
      : mode === "activate"
        ? "Set password"
        : "Request recovery code";
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <main className="login">
      <section className="hero">
        <Brand />
        <svg
          viewBox="0 0 600 700"
          aria-hidden="true"
          preserveAspectRatio="xMidYMid slice"
        >
          {Array.from({ length: 45 }, (_, i) => (
            <ellipse
              key={i}
              cx={460 - i * 3}
              cy={260 + i * 5}
              rx={120 + i * 7}
              ry={80 + i * 4}
              transform={`rotate(${-30 + i} 420 300)`}
              fill="none"
              stroke="#86d2cb"
              strokeOpacity=".25"
            />
          ))}
          <path
            d="M80 340 205 212 380 276 510 155"
            stroke="#79e3da"
            strokeWidth="2"
            fill="none"
            strokeDasharray="6 5"
          />
          {[
            [80, 340],
            [205, 212],
            [380, 276],
            [510, 155],
          ].map(([x, y]) => (
            <g key={x}>
              <circle cx={x} cy={y} r="15" fill="#52ccbe" fillOpacity=".3" />
              <circle cx={x} cy={y} r="5" fill="#94fff2" />
            </g>
          ))}
        </svg>
        <div>
          <small>ATLAS / {portal.toUpperCase()}</small>
          <h1>{profiles[portal].heading}</h1>
          <p>{profiles[portal].description}</p>
        </div>
      </section>
      <section className="signin">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              const result = await api<{ message: string }>(mode, {
                ...Object.fromEntries(new FormData(e.currentTarget)),
                portal,
              });
              if (mode === "recovery") {
                setNotice(result.message);
                setError("");
                setBusy(false);
                setMode("activate");
              } else
                location.replace(mode === "session" ? "/home" : "/sign-in");
            } catch (e) {
              setError((e as Error).message);
              setBusy(false);
            }
          }}
        >
          <Brand />
          <h1>{title}</h1>
          {notice && <p role="status">{notice}</p>}
          <button
            type="button"
            className="change-portal"
            disabled={busy}
            onClick={back}
          >
            ← {portal} · Change interface
          </button>
          <label>
            Email address
            <input
              name="email"
              autoComplete="username"
              type="email"
              required
              placeholder="name@example.invalid"
            />
          </label>
          {mode === "activate" && (
            <label>
              Single-use code
              <input required name="token" autoComplete="one-time-code" />
            </label>
          )}
          {mode !== "recovery" && (
            <label>
              {mode === "activate" ? "New password (12–72 bytes)" : "Password"}
              <input
                name="password"
                type="password"
                key={mode}
                autoComplete={
                  mode === "activate" ? "new-password" : "current-password"
                }
                required
              />
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {title} <ArrowRight size={17} />
          </button>
          {["session", "activate", "recovery"]
            .filter((k) => k !== mode)
            .map((k) => (
              <button
                key={k}
                type="button"
                disabled={busy}
                onClick={() => {
                  setMode(k);
                  setError("");
                  setNotice("");
                }}
              >
                {k === "session"
                  ? "Back to sign in"
                  : k === "activate"
                    ? "Use a code"
                    : "Forgot password?"}
              </button>
            ))}
          <p className="row">
            <ShieldCheck size={16} />
            Invite-only access · Local demo
          </p>
        </form>
      </section>
    </main>
  );
}
function App() {
  const me = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const u = await api<Account>("me");
      identify(u);
      return u;
    },
    // A refetch with no account re-enters pending state and unmounts
    // the sign-in or recovery form. Successful sign-in reloads /home.
    refetchInterval: (query) => (query.state.data ? 10000 : false),
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: (query) => !!query.state.data,
    refetchOnReconnect: (query) => (query.state.data ? "always" : false),
  });
  if (me.isPending) return <p className="pad">Opening ATLAS…</p>;
  if (me.error || !me.data) return <Login />;
  const user = me.data;
  const portal = user.workspaces.find((w) => w.id === user.workspace)?.portal;
  if (
    portal &&
    portal !== "Logistics" &&
    !["administrator", "auditor"].includes(user.role)
  ) {
    return (
      <Agency
        key={user.workspace + user.epoch + user.user_id}
        account={user}
        portal={portal}
        brand={<Brand />}
      />
    );
  }
  return (
    <Workspace
      key={me.data.workspace + me.data.user_id + me.data.epoch}
      account={me.data}
    />
  );
}
const nav = [
  ["/home", "Command center", LayoutDashboard, "Workspace"],
  ["/browse", "Inventory", Boxes],
  ["/graph", "Graph", Network],
  ["/maps", "Map", MapIcon],
  ["/explore", "Explore", ChartColumn],
  ["/intelligence", "Intelligence", Radar],
  ["/lookup", "Source lookup", ScanSearch],
  ["/inbox", "Inbox", Inbox, "Operations"],
  ["/cases", "Cases", BriefcaseBusiness],
  ["/chat", "Discussion", MessagesSquare],
  ["/tools/dossier", "Documents", BookOpen],
  ["/slides", "Slides", Presentation],
  ["/reports", "Reports", FileText],
  ["/media", "Media", Film],
  ["/imports", "Imports", Upload, "Data"],
  ["/catalog", "Catalog", Layers3],
  ["/resolve", "Resolve", GitMerge],
] as const;
const toolRoutes: Record<string, string> = {
  explore: "explore",
  lookup: "lookup",
  chat: "message",
  inbox: "watch",
  media: "media",
  slides: "deck",
  cases: "case",
  resolve: "resolve",
};
function Workspace({ account }: { account: Account }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [path, id] = pathname.slice(1).split("/");
  const [light, setLight] = useState(
    () => localStorage.getItem("atlas-tone") === "light",
  );
  const [menu, setMenu] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);

  function dismissMenu() {
    setMenu(false);
    requestAnimationFrame(() => menuButton.current?.focus());
  }
  function followLink() {
    setMenu(false);
    requestAnimationFrame(() => {
      if (!document.querySelector("dialog[open]")) content.current?.focus();
    });
  }
  useEffect(() => {
    if (!menu) return;
    const rail = navigation.current;
    (
      rail?.querySelector<HTMLElement>("a.active") || rail?.querySelector("a")
    )?.focus();
    const desktop = window.matchMedia("(min-width: 768px)");
    const close = () => setMenu(false);
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, [menu]);
  const [recent, remember] = useState<string[]>([]);
  const [collapsed, collapse] = useState(false);
  const [search, searchFor] = useState("");
  const [region, filter] = useState("");
  const [minimum, setMinimum] = useState("");
  const [sort, order] = useState(0);
  const [selection, commitSelection] = useState<string[]>([]);
  const begin = useMemo(selectionGate, []);
  const select = (ids: string[]) => begin(commitSelection)(ids);
  const start = () => begin(commitSelection);
  const [modal, setModal] = useState("");
  const [failure, setFailure] = useState("");
  const [revision, setRevision] = useState(0);
  function launch(name: string) {
    setRevision(data!.watermark);
    setFailure("");
    setModal(name);
  }
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const allowed = ["analyst", "steward", "reader", "publisher"].includes(
    account.role,
  );
  const canImport = ["analyst", "steward"].includes(account.role);
  const canPublish = ["analyst", "publisher"].includes(account.role);
  const {
    data,
    error: failed,
    dataUpdatedAt,
    refetch,
  } = useQuery({
    queryKey: ["data", account.workspace],
    queryFn: () => api<Dataset>("objects"),
    enabled: allowed,
    refetchInterval: 15000,
  });
  const brief = useBrief(account, allowed ? data?.watermark : undefined);
  const current = account.workspaces.find((w) => w.id === account.workspace)!;
  const [share, showShare] = useState("");
  const shared = useQuery({
    queryKey: ["collection", account.workspace, id],
    queryFn: () => api<Saved>("collections/" + id),
    enabled: !!(allowed && path === "browse" && id),
  });
  useEffect(() => {
    if (path !== "browse" || !id || !shared.data) return;
    const filterValues = shared.data.body;
    begin(commitSelection)([]);
    searchFor(filterValues.search);
    filter(filterValues.region);
    setMinimum(filterValues.minimum);
    navigate("/browse", { replace: true });
  }, [shared.data, id, path, begin, navigate]);
  const [columns, chooseColumns] = useState({
    region: true,
    location: true,
    inspection: true,
  });
  const [delayed, delay] = useState(search);
  useEffect(() => {
    const timer = setTimeout(() => delay(search), 200);
    return () => clearTimeout(timer);
  }, [search]);
  const query = { region, search: delayed, minimum, sort, include_links: true };
  const paged = !!data?.partial;
  const pageKey = JSON.stringify([query, data?.watermark]);
  const [paging, paginate] = useState({ key: "", stack: [] as string[] });
  useEffect(() => {
    if (paged) begin(commitSelection)([]);
  }, [pageKey, paged, begin]);
  const stack = paging.key === pageKey ? paging.stack : [];
  const cursor = stack.at(-1);
  const page = useQuery({
    queryKey: ["inventory-page", account.workspace, pageKey, cursor],
    enabled: paged && allowed && search === delayed,
    queryFn: () =>
      api<{
        rows: Item[];
        next_cursor?: string;
        buckets: { count: number; sum: number }[];
        related: Item[];
        links: Dataset["links"];
        truncated: boolean;
      }>("queries", { ...query, cursor }),
  });
  const result = search === delayed ? page.data : undefined;
  const pageData =
    data && paged && result
      ? {
          ...data,
          objects: [
            ...result.rows,
            ...result.related.filter(
              (r) => !result.rows.some((s) => s.id === r.id),
            ),
          ],
          links: result.links,
        }
      : data;
  function movePage(stack: string[]) {
    select([]);
    paginate({ key: pageKey, stack });
  }
  const rows = useMemo(() => {
    if (paged) return result?.rows ?? [];
    const list = selectRows(data?.objects || [], search, region, minimum);
    return sort ? list.sort((a, b) => (a.cartons - b.cartons) * sort) : list;
  }, [paged, result, data, search, region, minimum, sort]);
  const visible = useMemo(
    () =>
      selection.length ? rows.filter((r) => selection.includes(r.id)) : rows,
    [rows, selection],
  );
  const maxStock = useMemo(
    () => Math.max(1, ...rows.map((x) => x.cartons)),
    [rows],
  );
  const open = useCallback(
    (id: string) => {
      remember((list) => [id, ...list.filter((x) => x !== id)].slice(0, 5));
      navigate("/objects/" + id, {
        state: {
          from: location.pathname.startsWith("/objects/")
            ? history.state?.usr?.from || "/browse"
            : location.pathname,
        },
      });
    },
    [navigate],
  );
  const state = useLocation().state;
  const view =
    path === "objects"
      ? state?.from?.split("/")[1] || "browse"
      : path || "home";
  const tool =
    view === "tools"
      ? path === "objects"
        ? state?.from?.split("/")[2]
        : id
      : toolRoutes[view];
  const currentPath =
    view === "tools"
      ? tool === "dossier"
        ? "/tools/dossier"
        : "/" +
          (Object.keys(toolRoutes).find((k) => toolRoutes[k] === tool) ||
            "explore")
      : "/" + view;
  useEffect(() => {
    if (path === "imports" && canImport && data && !modal) launch("import");
  }, [path, canImport, data?.watermark]);

  useEffect(() => {
    function focus(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key === "k" &&
        !menu &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        if (input.current) input.current.focus();
        else if (allowed && data) setModal("finder");
      }
    }
    window.addEventListener("keydown", focus);
    return () => window.removeEventListener("keydown", focus);
  }, [allowed, data, menu]);
  function reset() {
    select([]);
    searchFor("");
    filter("");
    setMinimum("");
  }
  async function switchTo(workspace?: string) {
    try {
      if (workspace) await api("workspace-switches", { workspace });
      else await api("session", undefined, undefined, "DELETE");
      location.replace(workspace ? "/browse" : "/sign-in");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <div
      className={
        "layout " +
        (light ? "light " : "night ") +
        (menu ? "menu-open " : "") +
        (collapsed ? "compact" : "")
      }
      onKeyDown={(e) => {
        if (!menu) return;
        if (e.key === "Escape") dismissMenu();
        if (e.key === "Tab") {
          const links =
            navigation.current?.querySelectorAll<HTMLElement>("button,a[href]");
          if (!links?.length) return;
          const first = links[0],
            last = links[links.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }}
    >
      {!menu && (
        <button className="skip-nav" onClick={() => content.current?.focus()}>
          Skip to workspace
        </button>
      )}
      {menu && (
        <div className="scrim" aria-hidden="true" onClick={dismissMenu} />
      )}
      <aside
        id="workspace-nav"
        ref={navigation}
        role={menu ? "dialog" : undefined}
        aria-modal={menu || undefined}
        aria-label={menu ? "Workspace menu" : undefined}
      >
        <Brand />
        {menu && (
          <button
            className="close-nav"
            aria-label="Close menu"
            onClick={dismissMenu}
          >
            <X size={18} />
          </button>
        )}
        <nav aria-label="Main navigation">
          {allowed &&
            nav.map(([href, label, Icon, section]) =>
              (href === "/imports" && !canImport) ||
              (href === "/resolve" && account.role !== "steward") ? null : (
                <div key={href}>
                  {section && <small>{section}</small>}
                  <Link
                    title={label}
                    aria-label={label}
                    to={href}
                    onClick={followLink}
                    aria-current={currentPath === href ? "page" : undefined}
                    className={currentPath === href ? "active" : ""}
                  >
                    <Icon size={17} />
                    <span>{label}</span>
                    {href === "/inbox" && !!brief.data?.unread && (
                      <span className="count right">{brief.data.unread}</span>
                    )}
                  </Link>
                </div>
              ),
            )}
          {!allowed && (
            <Link
              to={account.role === "auditor" ? "/audit" : "/admin/access"}
              className="active"
              onClick={followLink}
            >
              <ShieldCheck size={18} />
              <span>
                {account.role === "auditor" ? "Audit" : "Administration"}
              </span>
            </Link>
          )}
        </nav>
        <div className="bottom">
          <div className="user">
            <b>{account.role[0].toUpperCase()}</b>
            <div>
              <strong>{account.role}</strong>
              <small>{account.email}</small>
            </div>
          </div>
          <button title="Sign out" onClick={() => switchTo()}>
            <LogOut size={16} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
      <main inert={menu}>
        <header className="bar row">
          <button
            title="Menu"
            aria-controls="workspace-nav"
            ref={menuButton}
            className="mobile-menu"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X size={18} /> : <Menu size={18} />}
          </button>
          <button
            className="rail-button"
            title="Toggle navigation"
            aria-controls="workspace-nav"
            aria-expanded={!collapsed}
            onClick={() => collapse(!collapsed)}
          >
            <PanelLeft size={17} />
          </button>
          <span className="tenant">{current.tenant}</span>
          <ChevronRight className="tenant" size={14} />
          <select
            aria-label="Workspace"
            value={account.workspace}
            onChange={(e) => switchTo(e.target.value)}
          >
            {account.workspaces.map((w) => (
              <option value={w.id} key={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          {allowed && data && !failed && (
            <button
              className="omni"
              aria-label="Find a record"
              onClick={() => setModal("finder")}
            >
              <Search size={16} />
              <span>Search workspace</span>
              <kbd>⌘ K</kbd>
            </button>
          )}
          <small className={"status" + (failed ? " offline" : "")}>
            <i />
            {failed ? "Disconnected" : "Connected"}
          </small>
          <button
            title={light ? "Dark mode" : "Light mode"}
            onClick={() => {
              setLight(!light);
              localStorage.setItem("atlas-tone", light ? "dark" : "light");
            }}
          >
            {light ? <Moon size={17} /> : <Sun size={17} />}
          </button>
          {allowed && (
            <Link className="bell" aria-label="Open notifications" to="/inbox">
              <Bell size={17} />
              {!!brief.data?.unread && <i />}
            </Link>
          )}
          <span className="avatar">{account.role.charAt(0).toUpperCase()}</span>
        </header>
        <div
          className="page"
          tabIndex={-1}
          ref={content}
          role="region"
          aria-label="Workspace content"
        >
          {(error || failed) && (
            <p role="alert">
              {error || failed?.message}{" "}
              <button onClick={() => location.reload()}>Reload</button>
            </p>
          )}
          {!allowed ? (
            <Access account={account} />
          ) : !data || failed ? (
            <p>Checking access…</p>
          ) : view === "home" || view === "sign-in" ? (
            <Command
              account={account}
              data={data}
              open={open}
              brief={brief.data}
              error={brief.error?.message}
              updated={dataUpdatedAt}
              refresh={() => {
                refetch();
                brief.refetch();
              }}
              retry={brief.refetch}
              recent={recent}
              go={(to, region) => {
                reset();
                if (region) filter(region);
                navigate(to);
              }}
            />
          ) : view === "intelligence" ? (
            <Intelligence
              account={account}
              revision={data.watermark}
              regions={Object.keys(brief.data?.regions ?? {})}
              open={open}
            />
          ) : view === "tools" || tool ? (
            <Tools
              key={tool}
              tool={tool}
              account={account}
              revision={data.watermark}
              refresh={() => refetch()}
            />
          ) : view === "catalog" || pathname === "/admin/catalog" ? (
            <Catalog
              account={account}
              revision={data.watermark}
              refresh={() => refetch()}
            />
          ) : view === "reports" || path === "documents" ? (
            <>
              <h1>Inventory reports</h1>
              <p>Frozen inventory snapshots for this workspace.</p>
              <section className="card pad">
                {!data.reports.length && <p>No published reports yet.</p>}
                {data.reports.map((r) => (
                  <button
                    className="relation"
                    key={r.id}
                    onClick={() => navigate("/documents/" + r.id)}
                  >
                    <FileText size={17} />
                    {r.title}
                    <small>
                      {r.pending ? "In review · " : "Published · "}Revision{" "}
                      {r.watermark}
                    </small>
                    <ChevronRight size={16} />
                  </button>
                ))}
              </section>
              {id && (
                <Snapshot
                  key={id}
                  revision={data.watermark}
                  approved={(published) => {
                    refetch();
                    navigate("/documents/" + published);
                  }}
                  workspace={account.workspace}
                  id={id}
                  canExport={account.can_export}
                  close={() => navigate("/reports")}
                />
              )}
            </>
          ) : (
            <>
              <div className="row spread wrap heading">
                <div>
                  <h1>
                    {view === "graph"
                      ? "Relationship graph"
                      : view === "maps"
                        ? "Warehouse map"
                        : "Warehouse inventory"}
                  </h1>
                </div>
                <div className="row wrap">
                  {canImport && (
                    <button onClick={() => launch("import")}>
                      <Upload size={16} />
                      Import CSV
                    </button>
                  )}
                  {canPublish && (
                    <button
                      className="primary"
                      disabled={
                        !visible.length ||
                        (paged && !rows.some((r) => selection.includes(r.id)))
                      }
                      onClick={() => launch("publish")}
                    >
                      <FileText size={16} />
                      Prepare report
                    </button>
                  )}
                </div>
              </div>
              {data.partial && (
                <div className="card row pad wrap">
                  {page.error ? (
                    <span role="alert">
                      {page.error.message}{" "}
                      <button onClick={() => movePage([])}>Restart</button>
                    </span>
                  ) : result ? (
                    <>
                      <strong>
                        {number(
                          result.buckets.reduce((n, b) => n + b.count, 0),
                        )}{" "}
                        matching warehouses ·{" "}
                        {number(result.buckets.reduce((n, b) => n + b.sum, 0))}{" "}
                        cartons
                      </strong>
                      <button
                        disabled={!stack.length}
                        onClick={() => movePage(stack.slice(0, -1))}
                      >
                        Previous page
                      </button>
                      <span>Page {stack.length + 1}</span>
                      <button
                        disabled={!result.next_cursor}
                        onClick={() =>
                          movePage([...stack, result.next_cursor!])
                        }
                      >
                        Next page
                      </button>
                      <small>
                        Metrics, graph and map show this page. Select rows here
                        to publish.
                      </small>
                      {result.truncated && (
                        <span role="alert">
                          Showing the first 500 links. Narrow the search.
                        </span>
                      )}
                    </>
                  ) : (
                    <span role="status">Searching all warehouses…</span>
                  )}
                </div>
              )}
              {path === "browse" && id && shared.error && (
                <p role="alert">Filter unavailable in this workspace.</p>
              )}
              {share && (
                <label>
                  Workspace filter link
                  <input
                    readOnly
                    onFocus={(e) => e.target.select()}
                    value={share}
                  />
                </label>
              )}
              <Metrics items={visible} />
              <section className="card">
                <div className="tabs row">
                  {[
                    [Table2, "Table", "browse"],
                    [Network, "Graph", "graph"],
                    [Globe2, "Map", "maps"],
                  ].map(([Icon, label, target]) => (
                    <Link
                      key={String(target)}
                      className={view === target ? "chosen" : ""}
                      to={"/" + target}
                    >
                      <Icon size={16} />
                      {String(label)}
                    </Link>
                  ))}
                  <small className="live">
                    <i />
                    Live · v{data.watermark}
                  </small>
                </div>
                <div className="tools row wrap">
                  <label className="find">
                    <Search size={16} />
                    <input
                      type="search"
                      ref={input}
                      placeholder="Search warehouses"
                      aria-label="Search warehouses"
                      value={search}
                      onChange={(e) => {
                        select([]);
                        searchFor(e.target.value);
                      }}
                    />
                  </label>
                  <select
                    aria-label="Region"
                    value={region}
                    onChange={(e) => {
                      select([]);
                      filter(e.target.value);
                    }}
                  >
                    <option value="">All regions</option>
                    {[
                      ...new Set(
                        paged
                          ? Object.keys(brief.data?.regions ?? {})
                          : data.objects.map((o) => o.region).filter(Boolean),
                      ),
                    ]
                      .sort()
                      .map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                  </select>
                  <input
                    type="number"
                    min="0"
                    aria-label="Minimum cartons"
                    placeholder="Min cartons"
                    value={minimum}
                    onChange={(e) => {
                      select([]);
                      setMinimum(e.target.value);
                    }}
                  />
                  {data.filters.length > 0 && (
                    <select
                      aria-label="Saved filters"
                      value=""
                      onChange={(e) => {
                        const saved = data.filters.find(
                          (f) => f.id === e.target.value,
                        )!;
                        select([]);
                        searchFor(saved.body.search);
                        filter(saved.body.region);
                        setMinimum(saved.body.minimum);
                      }}
                    >
                      <option value="" disabled>
                        Saved filters
                      </option>
                      {data.filters.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.title}
                        </option>
                      ))}
                    </select>
                  )}
                  {canPublish && (
                    <button
                      title="Save live filter"
                      aria-label="Save live filter"
                      onClick={() => launch("save")}
                    >
                      <Bookmark size={17} />
                    </button>
                  )}
                  {selection.length || region || search || minimum ? (
                    <button onClick={reset}>Clear</button>
                  ) : null}
                </div>
                {view === "browse" && (
                  <details className="column-picker">
                    <summary>Columns</summary>
                    <div className="row wrap">
                      {(["region", "location", "inspection"] as const).map(
                        (k) => (
                          <label key={k} className="row">
                            <input
                              type="checkbox"
                              checked={columns[k]}
                              onChange={() =>
                                chooseColumns({ ...columns, [k]: !columns[k] })
                              }
                            />
                            {k}
                          </label>
                        ),
                      )}
                    </div>
                  </details>
                )}
                {paged && !result ? null : !rows.length ? (
                  <div className="empty">
                    <PackageOpen />
                    <h3>
                      {data.objects.length
                        ? "No matching warehouses"
                        : "No warehouses yet"}
                    </h3>
                    <p>
                      {data.objects.length
                        ? "Try a different filter."
                        : "Import a generated CSV to start exploring."}
                    </p>
                  </div>
                ) : view === "graph" ? (
                  <NetworkView
                    key={String(light)}
                    rows={visible}
                    objects={pageData!.objects}
                    links={pageData!.links}
                    revision={data.watermark}
                    edit={canPublish}
                    refresh={refetch}
                    select={select}
                    open={open}
                  />
                ) : view === "maps" ? (
                  <MapView
                    key={String(light)}
                    rows={visible}
                    open={open}
                    revision={data.watermark}
                    edit={canPublish}
                    refresh={refetch}
                    select={select}
                    start={start}
                  />
                ) : (
                  <div className="scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>
                            <input
                              type="checkbox"
                              aria-label={
                                paged
                                  ? "Select this page"
                                  : "Select all results"
                              }
                              checked={selection.length === rows.length}
                              onChange={(e) =>
                                select(
                                  e.target.checked ? rows.map((r) => r.id) : [],
                                )
                              }
                            />
                          </th>
                          <th>Warehouse</th>
                          {columns.region && <th>Region</th>}
                          <th>
                            <button
                              className="link"
                              onClick={() => {
                                if (paged) select([]);
                                order(sort === 1 ? -1 : 1);
                              }}
                            >
                              Stock (cartons)
                              <ArrowUpDown size={13} />
                            </button>
                          </th>
                          {columns.location && <th>Location</th>}
                          {columns.inspection && <th>Last inspection</th>}
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr
                            key={r.id}
                            className={
                              selection.includes(r.id) ? "selected" : ""
                            }
                          >
                            <td>
                              <input
                                type="checkbox"
                                aria-label={"Select " + r.code}
                                checked={selection.includes(r.id)}
                                onChange={(e) =>
                                  select(
                                    e.target.checked
                                      ? [...selection, r.id]
                                      : selection.filter((i) => i !== r.id),
                                  )
                                }
                              />
                            </td>
                            <td>
                              <button
                                className="link"
                                onClick={() => open(r.id)}
                              >
                                <span className="code">{r.code}</span>
                                {r.name}
                              </button>
                            </td>
                            {columns.region && <td>{r.region || "—"}</td>}
                            <td>
                              <div className="stock">
                                {number(r.cartons)}
                                <span>
                                  <b
                                    style={{
                                      width: (100 * r.cartons) / maxStock + "%",
                                    }}
                                  />
                                </span>
                              </div>
                            </td>
                            {columns.location && (
                              <td>
                                <span className={r.point ? "mapped" : "muted"}>
                                  <MapPin size={13} />
                                  {r.point ? "Plotted" : "Unplotted"}
                                </span>
                              </td>
                            )}
                            {columns.inspection && (
                              <td>{r.inspection || "—"}</td>
                            )}
                            <td>
                              <button
                                title={"Inspect " + r.code}
                                className="link"
                                onClick={() => open(r.id)}
                              >
                                <ChevronRight size={16} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="pad muted">
                  {selection.length
                    ? selection.length + " selected"
                    : rows.length + " warehouses"}{" "}
                  · {number(total(visible))} cartons
                </div>
              </section>
              {modal === "save" && (
                <Modal title="Save live filter" close={() => setModal("")}>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        const shared = new FormData(e.currentTarget).has(
                          "share",
                        );
                        const saved = await api<{ id: string }>(
                          "collections",
                          {
                            title: new FormData(e.currentTarget).get("title"),
                            shared,
                            filter: { search, region, minimum },
                          },
                          revision,
                        );
                        showShare(
                          shared ? location.origin + "/browse/" + saved.id : "",
                        );
                        setModal("");
                        refetch();
                      } catch (e) {
                        setFailure((e as Error).message);
                      }
                    }}
                  >
                    <label>
                      Filter name
                      <input name="title" required maxLength={90} />
                    </label>
                    <p>
                      Includes future matches. Individual row selections are
                      excluded. Your filter is private by default.
                    </p>
                    <label className="row">
                      <input type="checkbox" name="share" />
                      Share filter criteria with workspace readers by link
                    </label>
                    {failure && <p role="alert">{failure}</p>}
                    <footer>
                      <button className="primary">Save filter</button>
                    </footer>
                  </form>
                </Modal>
              )}
              {modal === "publish" && (
                <Publish
                  revision={revision}
                  close={() => setModal("")}
                  rows={visible}
                  done={(id) => {
                    setModal("");
                    refetch();
                    navigate("/documents/" + id);
                  }}
                />
              )}
            </>
          )}
          {data && !failed && allowed && (
            <>
              {" "}
              {path === "objects" && id && (
                <Profile
                  key={id}
                  contribute={canImport}
                  steward={account.role === "steward"}
                  refresh={() => refetch()}
                  id={id}
                  data={
                    pageData?.objects.some((r) => r.id === id) ? pageData : data
                  }
                  open={open}
                  close={() => navigate(state?.from || "/browse")}
                />
              )}
              {modal === "import" && (
                <Importer
                  steward={account.role === "steward"}
                  revision={revision}
                  refresh={() => {
                    reset();
                    refetch().then((result) => {
                      if (result.data) setRevision(result.data.watermark);
                    });
                  }}
                  close={() => {
                    setModal("");
                    if (path === "imports") navigate("/browse");
                  }}
                />
              )}
              {modal === "finder" && (
                <Finder data={data} close={() => setModal("")} open={open} />
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
function Metrics({ items }: { items: Item[] }) {
  const mapped = items.filter((r) => r.point).length;
  const stats = [
    [Warehouse, "Warehouses", items.length],
    [BriefcaseBusiness, "Total cartons", number(total(items))],
    [
      Layers3,
      "Regions",
      new Set(items.map((r) => r.region).filter(Boolean)).size,
    ],
    [ChartColumn, "Mapped", mapped + " / " + items.length],
  ] as const;
  return (
    <section className="metrics">
      {stats.map(([Icon, label, value]) => (
        <div key={label}>
          <span>
            <Icon size={19} />
          </span>
          <div>
            <small>{label}</small>
            <strong>{value}</strong>
          </div>
        </div>
      ))}
    </section>
  );
}
class ShellBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <main className="pad">
          <h1>Unable to display this view</h1>
          <p role="alert">
            Your session will be checked again on reload. Unsaved changes may be
            lost.
          </p>
          <button onClick={() => location.replace("/browse")}>
            Reload inventory
          </button>
        </main>
      );
    return this.props.children;
  }
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <BrowserRouter>
      <ShellBoundary>
        <App />
      </ShellBoundary>
    </BrowserRouter>
  </QueryClientProvider>,
);
