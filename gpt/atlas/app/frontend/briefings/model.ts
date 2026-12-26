import type { Projection, Saved } from "../readiness/model";
export const path = "agency/briefings";
export const layouts = {
  statement: "Statement",
  comparison: "Plan comparison",
  stress: "Delay test",
};
export type Slide = {
  heading: string;
  layout: keyof typeof layouts;
  content: string;
  notes?: string;
};
export type Source = {
  id: string;
  at: string;
  total: number;
  offline: boolean;
  choice: string;
  plans: Projection[];
};
export type Summary = {
  id: string;
  stream_id: string;
  title: string;
  actor: string;
  state: "Draft" | "Published";
  revision: number;
  count: number;
  created_at: string;
};
export type Detail = Summary & {
  source: Source | null;
  watermark: number;
  history: Summary[];
  slides: Slide[];
  comments: {
    id: string;
    actor: string;
    position: number;
    note: string;
    created_at: string;
  }[];
};
export function sourceFor({ snapshot, id, choice }: Saved): Source {
  return {
    id,
    choice,
    at: snapshot.at,
    plans: snapshot.plans,
    total: snapshot.counts.total,
    offline: snapshot.roster === null,
  };
}
export function newSlide(layout: Slide["layout"] = "statement"): Slide {
  return {
    layout,
    heading: {
      statement: "Shift overview",
      comparison: "Workload by plan",
      stress: "If each item takes 25% longer",
    }[layout],
    content: "",
    notes: "",
  };
}
export function move(slides: Slide[], from: number, to: number) {
  if (to < 0 || to >= slides.length || from < 0 || from >= slides.length)
    return slides;
  const result = slides.slice();
  result.splice(to, 0, ...result.splice(from, 1));
  return result;
}
