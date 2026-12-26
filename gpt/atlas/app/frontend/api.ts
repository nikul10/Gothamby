export type Portal = "Police" | "CID" | "Defence" | "Logistics";
export type Space = {
  portal: Portal;
  id: string;
  name: string;
  tenant: string;
};
export type Account = {
  epoch: number;
  can_export: boolean;
  user_id: string;
  email: string;
  role: string;
  workspace: string;
  workspaces: Space[];
  csrf: string;
};
export type Item = {
  id: string;
  kind: string;
  name: string;
  code: string;
  cartons: number;
  region: string;
  point: [number, number] | null;
  inspection: string;
  revision: number;
};
export type Edge = { origin_id: string; target_id: string; kind: string };
export type Report = {
  pending: boolean;
  approvable?: boolean;
  id: string;
  title: string;
  watermark: number;
  created_at: string;
};
export type Saved = {
  id: string;
  title: string;
  body: { search: string; region: string; minimum: string };
};
export type Dataset = {
  filters: Saved[];
  objects: Item[];
  links: Edge[];
  reports: Report[];
  watermark: number;
  partial: boolean;
};
export type Evidence = {
  row: number;
  digest: string;
  format: string;
  cells: Record<string, string>;
  mapping: Record<string, string>;
  warnings: { field: string }[];
};
export type Preview = {
  fields: string[];
  headers: string[];
  count: number;
  rows: Record<string, string>[];
  mapping: Record<string, string>;
};
export type Receipt = {
  id: string;
  added: number;
  corrected?: number;
  unchanged: number;
  warnings: { code: string; field: string }[];
};
export const total = (rows: Item[]) => rows.reduce((s, r) => s + r.cartons, 0);
export const number = (n: number) => n.toLocaleString("en-US");
export const selectRows = (
  objects: Item[],
  search: string,
  region: string,
  minimum: string,
) =>
  objects.filter(
    (o) =>
      o.kind === "warehouse" &&
      (!region || region === o.region) &&
      o.cartons >= Number(minimum) &&
      [o.name, o.code]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase().trim()),
  );
let user: Account | undefined;
export function identify(account: Account) {
  user = account;
}
export async function api<T>(
  path: string,
  body?: unknown,
  revision?: number | string,
  method = body ? "POST" : "GET",
  commandKey = crypto.randomUUID(),
): Promise<T> {
  const response = await fetch("/api/v1/" + path, {
    method,
    body: JSON.stringify(body),
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-CSRF-Token":
        user?.csrf ||
        document.querySelector<HTMLMetaElement>("meta[name=csrf-token]")!
          .content,
      "X-Workspace": user?.workspace || "",
      ...(user ? { "X-Access-Epoch": String(user.epoch) } : {}),
      "Idempotency-Key": commandKey,
      ...(revision === undefined ? {} : { "If-Match": '"' + revision + '"' }),
    },
  });
  const epoch = response.headers.get("X-Access-Epoch");
  if (epoch && user && epoch !== String(user.epoch)) {
    location.reload();
    throw new Error("Permissions changed. Refreshing access.");
  }
  if (response.status === 204) return undefined as T;
  if (response.status === 401 && user) location.replace("/sign-in");
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw new Error(data?.error?.message || "Unable to load data. Try again.");
  return data;
}

// Each intent invalidates pending selections, including local table edits.
export function selectionGate() {
  let version = 0;
  return (commit: (ids: string[]) => void) => {
    const request = ++version;
    return (ids: string[]) => {
      if (request !== version) return;
      ++version;
      commit([...new Set(ids)]);
    };
  };
}

export function calendarDownload(id: string) {
  return downloadAgency(id, "calendar");
}
export function reportDownload(id: string) {
  return downloadAgency(id, "report");
}
export function briefingDownload(id: string) {
  return downloadAgency(id, "briefing");
}
async function downloadAgency(
  id: string,
  kind: "calendar" | "report" | "briefing",
) {
  const file = {
    report: {
      type: "application/pdf",
      name: "atlas-training-report.pdf",
      path: "reports/" + encodeURIComponent(id) + "/download",
    },
    briefing: {
      type: "text/html",
      name: "atlas-training-briefing.html",
      path: "briefings/" + encodeURIComponent(id) + "/download",
    },
    calendar: {
      type: "text/calendar",
      name: "atlas-follow-up.ics",
      path: encodeURIComponent(id) + "/reminder",
    },
  }[kind];
  if (!user?.can_export) throw Error("Export is unavailable.");
  const response = await fetch("/api/v1/agency/" + file.path, {
    headers: {
      "X-Workspace": user.workspace,
      "X-Access-Epoch": String(user.epoch),
      Accept: file.type,
    },
  });
  if (
    !response.ok ||
    !response.headers.get("Content-Type")?.startsWith(file.type)
  )
    throw Error(
      "Download unavailable. Refresh to check the source and permissions.",
    );
  const url = URL.createObjectURL(await response.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
