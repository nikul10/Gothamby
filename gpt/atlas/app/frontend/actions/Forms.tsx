import { useState } from "react";
import type { Book } from "../agency";
import { api } from "../api";
import { ownerName } from "../followUp";
import {
  after,
  path,
  prompts,
  type Assignment,
  type Detail,
  type Group,
  type Operation,
} from "./model";

type Saved = (id: string, group: Group, message: string) => void;
type Props = {
  book: Book;
  owners: string[];
  publisher: boolean;
  watermark: number;
  saved: Saved;
};
const hours = [1, 4, 8, 24, 48, 72, 168];
function useCommand(saved: Saved) {
  const [key, renew] = useState(() => crypto.randomUUID());
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  function edit() {
    fail("");
    renew(crypto.randomUUID());
  }
  async function send(
    url: string,
    body: object,
    version: number,
    group: Group,
    message: string,
  ) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      const result = await api<{ id: string }>(url, body, version, "POST", key);
      saved(result.id, group, message);
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  return { busy, error, edit, send };
}
function useAssignment(
  book: Book,
  owners: string[],
  publisher: boolean,
  previous?: string,
) {
  const [chosen, assign] = useState(previous ?? "");
  const [window, set] = useState(24);
  const options = book.owners.filter(
    (m) => owners.includes(m.id) && (publisher || m.id === book.member),
  );
  const owner = chosen || options[0]?.id || "";
  const valid = options.some((m) => m.id === owner);
  return {
    owner,
    hours: window,
    valid,
    fields: (
      <>
        <div className="ba-fields">
          <label>
            Action owner
            <select
              value={owner}
              onChange={(e) => assign(e.target.value)}
              disabled={!publisher || !options.length}
            >
              {!valid && (
                <option value={owner}>Select an eligible owner</option>
              )}
              {options.map((m) => (
                <option key={m.id} value={m.id}>
                  {ownerName(m.id, book)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Due within
            <select
              value={window}
              onChange={(e) => set(Number(e.target.value))}
            >
              {hours.map((h) => (
                <option key={h} value={h}>
                  {h < 24 ? h + " h" : h / 24 + (h === 24 ? " day" : " days")}
                </option>
              ))}
            </select>
          </label>
        </div>
        <small>
          {options.length
            ? "The deadline starts on save. A different publisher must verify the work."
            : "No owner with a separate active publisher is available."}
        </small>
      </>
    ),
  };
}
export function Create({
  book,
  owners,
  watermark,
  publisher,
  seed,
  saved,
  cancel,
}: { seed: Assignment; cancel: () => void } & Props) {
  const [title, name] = useState(seed.heading);
  const [note, write] = useState("");
  const { busy, error, edit, send } = useCommand(saved);
  const target = useAssignment(book, owners, publisher);
  return (
    <section className="panel rv-panel">
      <header>
        <h2>New action</h2>
        <small>
          {seed.deck} · v{seed.version} · Slide {seed.position}
        </small>
      </header>
      <fieldset disabled={busy} className="rv-block ba-form" onChange={edit}>
        <label>
          Action title
          <input
            maxLength={120}
            value={title}
            onChange={(e) => name(e.target.value)}
          />
        </label>
        <label>
          Instructions
          <textarea
            value={note}
            maxLength={800}
            onChange={(e) => write(e.target.value)}
            placeholder="What should the owner complete and how will it be checked?"
          />
        </label>
        {target.fields}
        {error && <p role="alert">{error}</p>}
        <div className="row wrap">
          <button onClick={cancel}>Cancel</button>
          <button
            className="agency-primary right"
            disabled={!title.trim() || !note.trim() || !target.valid}
            onClick={() =>
              send(
                path,
                {
                  title,
                  note,
                  briefing: seed.briefing,
                  position: seed.position,
                  owner: target.owner,
                  hours: target.hours,
                },
                watermark,
                "open",
                "Action assigned.",
              )
            }
          >
            Assign action
          </button>
        </div>
      </fieldset>
    </section>
  );
}
export function Respond({
  book,
  owners,
  publisher,
  watermark,
  saved,
  data,
}: Props & { data: Detail }) {
  const [op, choose] = useState<Operation>();
  const [note, write] = useState("");
  const [reviewed, confirm] = useState(false);
  const { busy, error, edit, send } = useCommand(saved);
  const target = useAssignment(book, owners, publisher, data.action.owner);
  if (!data.operations.length)
    return (
      <small>
        {data.action.state === "Submitted"
          ? "Waiting for independent verification."
          : "No further steps are available to you."}
      </small>
    );
  const reassign = op === "Reassign";
  return (
    <fieldset className="rv-block ba-form" onChange={edit} disabled={busy}>
      <div className="row wrap">
        {data.operations.map((value) => (
          <button
            key={value}
            aria-pressed={op === value}
            onClick={() => {
              edit();
              choose(value);
              write("");
              confirm(false);
            }}
          >
            {value}
          </button>
        ))}
      </div>
      {op && (
        <>
          {reassign && target.fields}
          <label>
            {prompts[op]}
            <textarea
              maxLength={800}
              value={note}
              onChange={(e) => {
                write(e.target.value);
                confirm(false);
              }}
            />
          </label>
          {op === "Verify" && (
            <label className="row">
              <input
                type="checkbox"
                checked={reviewed}
                onChange={(e) => confirm(e.target.checked)}
              />
              I checked the submitted work against the original instructions.
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <div>
            <button
              className="agency-primary"
              disabled={
                !note.trim() ||
                (op === "Verify" && !reviewed) ||
                (reassign && !target.valid)
              }
              onClick={() =>
                send(
                  path + "/" + data.action.id,
                  {
                    operation: op,
                    note,
                    reviewed,
                    ...(reassign
                      ? { owner: target.owner, hours: target.hours }
                      : {}),
                  },
                  watermark,
                  after(op),
                  "Action updated.",
                )
              }
            >
              Confirm {op.toLowerCase()}
            </button>
          </div>
        </>
      )}
    </fieldset>
  );
}
