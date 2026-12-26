import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUp,
  ArrowDown,
  Plus,
  Trash2,
  Save,
  Presentation,
} from "lucide-react";
import { Modal } from "../panels";
import { utc } from "../insights/shared";
import { api } from "../api";
import type { Book } from "../agency";
import type { Saved } from "../readiness/model";
import {
  path,
  move,
  newSlide,
  sourceFor,
  layouts,
  type Detail,
  type Slide,
} from "./model";
import { SlideView, Controls } from "./SlideView";
export default function Editor({
  book,
  portal,
  initial,
  base,
  cancel,
  saved,
}: {
  book: Book;
  portal: string;
  initial?: Saved;
  base?: Detail;
  cancel: () => void;
  saved: (id: string) => void;
}) {
  const [slides, update] = useState<Slide[]>(() => {
    if (base) return base.slides;
    const items = [newSlide()];
    if (initial) {
      items.push(newSlide("comparison"));
      if (initial.snapshot.plans.every((plan) => plan.stress))
        items.push(newSlide("stress"));
    }
    return items;
  });
  const [title, name] = useState(base?.title ?? portal + " shift briefing");
  const [index, go] = useState(0);
  const [source, attach] = useState(
    () => base?.source ?? (initial ? sourceFor(initial) : null),
  );
  const [preview, show] = useState(false);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [key, renew] = useState(() => crypto.randomUUID());
  const plans = useQuery({
    queryKey: ["agency-plans", book.member, book.watermark],
    queryFn: () => api<Saved[]>("agency/readiness/plans"),
  });
  const options = plans.data?.map(sourceFor) ?? [];
  if (source && !options.some((o) => o.id === source.id))
    options.unshift(source);
  const current = slides[index];
  const charts = slides.some((s) => s.layout !== "statement");
  const stress = source?.plans.every((p) => !!p.stress);
  const ready =
    !!title.trim() &&
    slides.every(
      (s) => s.heading.trim() && (s.layout !== "stress" || stress),
    ) &&
    (!charts || !!source);
  function edit() {
    renew(crypto.randomUUID());
    fail("");
  }
  function patch(value: Partial<Slide>) {
    edit();
    update(slides.map((s, i) => (i === index ? { ...s, ...value } : s)));
  }
  function add(layout: Slide["layout"]) {
    edit();
    update([...slides, newSlide(layout)]);
    go(slides.length);
  }
  function shift(to: number) {
    edit();
    update(move(slides, index, to));
    go(to);
  }
  async function save(copy = false) {
    if (!ready || busy) return;
    wait(true);
    fail("");
    try {
      const result = await api<{ id: string }>(
        path,
        {
          title,
          plan_id: source?.id ?? null,
          slides,
          previous_id: copy ? null : base?.id || null,
        },
        book.watermark,
        "POST",
        copy ? crypto.randomUUID() : key,
      );
      saved(result.id);
    } catch (e) {
      fail((e as Error).message + " Your edits are still here.");
      wait(false);
    }
  }
  const canvas = (
    <SlideView
      slide={current}
      source={source}
      index={index}
      count={slides.length}
      portal={portal}
    />
  );
  return (
    <div className="rv-stack">
      <div className="row wrap">
        <b className="mono">
          {base?.id ? "Editing revision " + base.revision : "New briefing"}
        </b>
        <button className="right" disabled={busy} onClick={cancel}>
          Cancel edit
        </button>
        <button onClick={() => show(true)}>
          <Presentation size={15} />
          Audience preview
        </button>
        <button
          className="agency-primary"
          disabled={!ready || busy}
          onClick={() => save()}
        >
          <Save size={15} />
          Save draft
        </button>
      </div>
      {error && (
        <div role="alert" className="row wrap">
          <p>{error}</p>
          {base && (
            <button disabled={!ready || busy} onClick={() => save(true)}>
              Save as separate briefing
            </button>
          )}
        </div>
      )}
      <div className="bs-editor">
        <fieldset className="panel rv-block bs-form" disabled={busy}>
          <label>
            Briefing title
            <input
              maxLength={100}
              value={title}
              onChange={(e) => {
                edit();
                name(e.target.value);
              }}
            />
          </label>
          <label>
            Saved decision
            <select
              value={source?.id ?? ""}
              onChange={(e) => {
                edit();
                attach(options.find((o) => o.id === e.target.value) ?? null);
              }}
            >
              <option value="" disabled={charts}>
                No decision · text only
              </option>
              {options.map((o) => (
                <option
                  key={o.id}
                  value={o.id}
                  disabled={
                    !o.plans.every((p) => p.stress) &&
                    slides.some((s) => s.layout === "stress")
                  }
                >
                  Plan {o.choice} · {o.total} items · {utc(o.at)}
                </option>
              ))}
            </select>
          </label>
          {plans.isError ? (
            <p role="alert">{plans.error.message}</p>
          ) : (
            !source && (
              <small>
                Save a decision in Readiness planner to add charts. Only its
                frozen estimates are included.
              </small>
            )
          )}
          <div className="row wrap">
            {(Object.keys(layouts) as Slide["layout"][]).map((layout) => (
              <button
                key={layout}
                disabled={
                  slides.length >= 12 ||
                  (layout === "comparison" && !source) ||
                  (layout === "stress" && !stress)
                }
                onClick={() => add(layout)}
              >
                <Plus size={13} />
                {layouts[layout]}
              </button>
            ))}
          </div>
          <div className="bs-rail" aria-label="Slide order">
            {slides.map((s, i) => (
              <button key={i} aria-pressed={i === index} onClick={() => go(i)}>
                {i + 1} · {s.heading || "Untitled"}
              </button>
            ))}
          </div>
          <div className="row wrap">
            <strong>{layouts[current.layout]}</strong>
            <button
              className="right"
              aria-label="Move earlier"
              disabled={!index}
              onClick={() => shift(index - 1)}
            >
              <ArrowUp size={14} />
            </button>
            <button
              aria-label="Move later"
              disabled={index === slides.length - 1}
              onClick={() => shift(index + 1)}
            >
              <ArrowDown size={14} />
            </button>
            <button
              aria-label="Remove slide"
              disabled={slides.length === 1}
              onClick={() => {
                edit();
                update(slides.filter((_, i) => i !== index));
                go(Math.max(0, index - 1));
              }}
            >
              <Trash2 size={14} />
            </button>
          </div>
          <label>
            Slide heading
            <input
              maxLength={100}
              value={current.heading}
              onChange={(e) => patch({ heading: e.target.value })}
            />
          </label>
          <label>
            Audience text
            <textarea
              maxLength={700}
              value={current.content}
              onChange={(e) => patch({ content: e.target.value })}
            />
          </label>
          <label>
            Speaker notes · editors only
            <textarea
              maxLength={800}
              value={current.notes ?? ""}
              onChange={(e) => patch({ notes: e.target.value })}
            />
          </label>
        </fieldset>
        <div className="rv-stack bs-live">
          {canvas}
          <small>
            Preview · Up to 12 slides. Only a publisher can release a saved
            draft. Use fictional training data.
          </small>
        </div>
      </div>
      {preview && (
        <Modal title="Audience preview" close={() => show(false)}>
          <div className="rv-block">
            {canvas}
            <Controls index={index} count={slides.length} go={go} />
          </div>
        </Modal>
      )}
    </div>
  );
}
