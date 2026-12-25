import { useState } from "react";
import { CalendarDays, ClipboardList } from "lucide-react";
import type { Book, Entry, Launch } from "./agency";
import {
  currentTask,
  ownerName,
  localInput,
  deadline,
  type FollowUp,
} from "./followUp";
import { calendarDownload } from "./api";

export function TaskFields({ book, task }: { book: Book; task?: FollowUp }) {
  const [start] = useState(() => new Date(Date.now() + 4 * 3600000));
  return (
    <>
      {task ? (
        <strong>{task.subject}</strong>
      ) : (
        <label>
          Follow-up title
          <input
            name="subject"
            required
            maxLength={120}
            placeholder="Describe the next step"
          />
        </label>
      )}
      <label>
        Follow-up owner
        <select
          name="owner"
          defaultValue={
            task && book.owners.some((m) => m.id === task.owner)
              ? task.owner
              : book.member
          }
          required
        >
          {book.owners.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
              {m.id === book.member ? " (you)" : ""}
            </option>
          ))}
        </select>
      </label>
      <label>
        Due in local time
        <input
          type="datetime-local"
          name="due"
          defaultValue={localInput(start)}
          required
        />
      </label>
      <p>
        Choose a future time within 90 days. The owner must accept before
        completing. Changing the assignment requires a new acceptance.
      </p>
    </>
  );
}

export function FollowUpPanel({
  row,
  book,
  launch,
  canEdit,
  publisher,
  canExport,
}: {
  row: Entry;
  book: Book;
  launch: Launch;
  canEdit: boolean;
  publisher: boolean;
  canExport: boolean;
}) {
  const [message, notify] = useState("");
  const t = row.body.follow_up;
  const active = currentTask(row);
  const finished = ["Resolved", "Closed"].includes(row.body.state);
  const button = (label: string) => (
    <button onClick={() => launch(label, row)}>{label}</button>
  );
  if (!t && (finished || !canEdit)) return null;
  return (
    <section className="panel pad follow-up">
      <div className="row wrap">
        <ClipboardList size={16} />
        <b>Follow-up</b>
        {t && <span className="tag right">{t.state}</span>}
      </div>
      {t && (
        <>
          <strong>{t.subject}</strong>
          <small>
            Owner · {ownerName(t.owner, book)} · Due {deadline(t.due)}
          </small>
        </>
      )}
      {canEdit && (
        <div className="row wrap">
          {!active && !finished && button("Add follow-up")}
          {active?.owner === book.member &&
            button(
              active.state === "Assigned"
                ? "Accept follow-up"
                : "Complete follow-up",
            )}
          {active && (publisher || active.creator === book.member) && (
            <>
              {button("Reassign follow-up")}
              {button("Cancel follow-up")}
            </>
          )}
          {active?.owner === book.member && canExport && (
            <button
              onClick={async () => {
                try {
                  await calendarDownload(row.id);
                  notify(
                    "Private calendar event downloaded. Later changes do not sync.",
                  );
                } catch (e) {
                  notify((e as Error).message);
                }
              }}
            >
              <CalendarDays size={15} />
              Download .ics
            </button>
          )}
        </div>
      )}
      {active && (
        <small>
          Finish or cancel this follow-up before closing an incident or file.
        </small>
      )}
      {message && <small role="status">{message}</small>}
    </section>
  );
}
