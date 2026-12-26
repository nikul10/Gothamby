import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { changes, path, revisions, type Detail } from "./model";
import { utc } from "../insights/shared";
export default function Changes({
  deck,
  member,
}: {
  deck: Detail;
  member: string;
}) {
  const [id, choose] = useState("");
  const query = useQuery({
    queryKey: ["agency-briefing", member, id],
    queryFn: () => api<Detail>(path + "/" + id),
    enabled: !!id,
    retry: false,
  });
  const options = revisions(deck).filter((row) => row.revision < deck.revision);
  if (!options.length) return null;
  const before = query.data;
  const diff = before ? changes(before, deck) : [];
  return (
    <div className="bs-diff">
      <label className="row wrap">
        Compare revisions
        <select value={id} onChange={(e) => choose(e.target.value)}>
          <option value="">Select earlier version</option>
          {options.map((r) => (
            <option value={r.id} key={r.id}>
              v{r.revision} · {r.state} · {utc(r.created_at)}
            </option>
          ))}
        </select>
      </label>
      {id &&
        (query.isError ? (
          <p role="alert">{query.error.message}</p>
        ) : !before ? (
          <small>Opening revision…</small>
        ) : (
          <>
            <small role="status">
              {diff.length} changed fields · Compared by slide position
            </small>
            {diff.map((row) => (
              <article key={row.label}>
                <b>{row.label}</b>
                <div>
                  <p>
                    <small>v{before.revision}</small>
                    {row.before}
                  </p>
                  <p>
                    <small>v{deck.revision}</small>
                    {row.after}
                  </p>
                </div>
              </article>
            ))}
          </>
        ))}
    </div>
  );
}
