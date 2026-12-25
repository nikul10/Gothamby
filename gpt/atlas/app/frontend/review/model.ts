import type { Entry } from "../agency";

export type Summary = Pick<
  Entry,
  "id" | "stream_id" | "created_at" | "revision" | "title"
>;
export type Edge = {
  id: string;
  stream_id: string;
  revision: number;
  type: string;
  label: string;
  detail: string;
  relation: string;
};
export type ReviewData = {
  record: Summary;
  watermark: number;
  connections: Edge[];
  documents: number;
  reports: number;
  reported_revision: number | null;
  draft: {
    title: string;
    text: string;
    references: { id: string; title: string; label: string }[];
  };
  saved: (Summary & { base: string })[];
};
export type TimelineData = {
  page: number;
  total: number;
  events: (Summary & {
    action: string;
    detail: string;
    actor: string | null;
    document: boolean;
    state: string;
    seal: string | null;
    task: string | null;
  })[];
};
export type Open = (id: string) => void;
export function layout(edges: Edge[]) {
  // Anchor the root in the centre. Each side has at most three nodes.
  return edges.map((edge, index) => {
    const right = index % 2 === 1;
    const count = right
      ? Math.floor(edges.length / 2)
      : Math.ceil(edges.length / 2);
    const y = 50 + (Math.floor(index / 2) - (count - 1) / 2) * 32;
    const x = right ? 83 : 17;
    const path =
      "M50,50 C" +
      (right ? 72 : 28) +
      ",50 " +
      (right ? 59 : 41) +
      "," +
      y +
      " " +
      x +
      "," +
      y;
    return { edge, x, y, path };
  });
}
export const keyOf = (e: Edge) => [e.type, e.id, e.label].join("/");
export const reviewPath = (id: string) =>
  "agency/review/" + encodeURIComponent(id);
