import type { AgencyName } from "../agency";
import type { Summary } from "./model";

export const ratings = ["Supports", "Conflicts", "Neutral", "Unclear"] as const;
export type Rating = (typeof ratings)[number] | "";
export type Evidence = Pick<
  Summary,
  "id" | "stream_id" | "title" | "revision"
> & {
  document: boolean;
  action: string;
  note: string;
  ratings: Rating[];
};
export type Draft = {
  record_id: string;
  question: string;
  hypotheses: string[];
  rows: Evidence[];
  judgment: string;
  confidence: string;
  gap: string;
};
export type Saved = {
  id: string;
  created_at: string;
  body: Draft & { actor: string; revision: number };
};
const prompts = {
  Police: [
    "What explains the current request status?",
    "Waiting for a desk assignment",
    "Waiting for a response from the desk",
  ],
  CID: [
    "What explains the current custody entry?",
    "Transfer awaiting receipt",
    "Receipt recorded in another log",
  ],
  Defence: [
    "What explains the service status?",
    "Scheduled maintenance",
    "Unplanned repair",
  ],
};
export function blank(portal: AgencyName, record: Summary): Draft {
  const [question, ...hypotheses] = prompts[portal];
  return {
    question,
    hypotheses,
    record_id: record.id,
    rows: [
      {
        ...record,
        action: "Record",
        document: false,
        note: "",
        ratings: ["", ""],
      },
    ],
    confidence: "",
    judgment: "",
    gap: "",
  };
}
export function complete(d: Draft) {
  const names = d.hypotheses.map((h) => h.trim().toLowerCase());
  return !!(
    d.question.trim() &&
    names.every(Boolean) &&
    new Set(names).size === names.length &&
    d.rows.length &&
    d.rows.every(
      (r) =>
        r.note.trim() &&
        r.ratings.length === names.length &&
        r.ratings.every(Boolean),
    ) &&
    d.judgment.trim() &&
    d.confidence &&
    d.gap.trim()
  );
}

// Each source stream counts once per hypothesis, regardless of how many
// revisions are cited. An unclear cell withholds the entire row from comparison.
export function compare(rows: Evidence[], columns: number, omit = "") {
  const included = rows.filter((r) => r.stream_id !== omit);
  const comparable = included.filter((r) =>
    r.ratings.every((x) => x !== "" && x !== "Unclear"),
  );
  const sources = new Set(comparable.map((r) => r.stream_id));
  const conflicts = Array.from(
    { length: columns },
    (_, i) =>
      new Set(
        comparable
          .filter((r) => r.ratings[i] === "Conflicts")
          .map((r) => r.stream_id),
      ).size,
  );
  const minimum = Math.min(...conflicts);
  const lowest = conflicts.flatMap((v, i) =>
    v === minimum ? ["H" + (i + 1)] : [],
  );
  const result = !sources.size
    ? "Awaiting evidence"
    : lowest.length === columns
      ? "No separation"
      : lowest.join(" / ");
  return {
    result,
    conflicts,
    sources: sources.size,
    skipped: included.length - comparable.length,
    pending: included.reduce(
      (n, r) => n + r.ratings.filter((x) => !x).length,
      0,
    ),
  };
}
export function sensitivity(rows: Evidence[], columns: number) {
  const baseline = compare(rows, columns);
  const streams = Array.from(new Set(rows.map((r) => r.stream_id)));
  return streams.map((stream) => {
    const outcome = compare(rows, columns, stream);
    const labels = rows.flatMap((r, i) =>
      r.stream_id === stream ? ["E" + (i + 1)] : [],
    );
    return {
      stream,
      labels: labels.join(" + "),
      outcome,
      changes: outcome.result !== baseline.result,
    };
  });
}
