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

export function revisions(deck: Detail) {
  return deck.history.some((row) => row.id === deck.id)
    ? deck.history
    : [...deck.history, deck];
}
type Comparable = Pick<Detail, "slides" | "title" | "source" | "state">;
export function changes(before: Comparable, after: Comparable) {
  const differences: { label: string; before: string; after: string }[] = [];
  function check(label: string, a?: string, b?: string) {
    if ((a ?? "") !== (b ?? ""))
      differences.push({ label, before: a || "—", after: b || "—" });
  }
  check("Briefing title", before.title, after.title);
  check("Status", before.state, after.state);
  check("Saved decision", before.source?.id, after.source?.id);
  for (
    let i = 0;
    i < Math.max(before.slides.length, after.slides.length);
    i++
  ) {
    const a = before.slides[i],
      b = after.slides[i];
    const prefix = "Slide " + (i + 1) + " · ";
    check(prefix + "Heading", a?.heading, b?.heading);
    check(prefix + "Layout", a && layouts[a.layout], b && layouts[b.layout]);
    check(prefix + "Audience text", a?.content, b?.content);
    check(prefix + "Speaker notes", a?.notes, b?.notes);
  }
  return differences;
}
