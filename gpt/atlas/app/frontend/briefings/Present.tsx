import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Radio } from "lucide-react";
import { api } from "../api";
import { Modal } from "../panels";
import { path, type Detail } from "./model";
import { SlideView, Controls } from "./SlideView";

export default function Present({
  deck,
  portal,
  member,
  publisher,
  start,
  close,
  refresh,
}: {
  deck: Detail;
  portal: string;
  member: string;
  publisher: boolean;
  start: number;
  close: () => void;
  refresh: () => void;
}) {
  const [local, go] = useState(start);
  const [follow, watch] = useState(false);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const live = deck.state === "Published";
  const url = path + "/" + deck.id + "/stage";
  const stage = useQuery({
    queryKey: ["presentation", member, deck.id],
    queryFn: () => api<{ position: number | null; watermark: number }>(url),
    enabled: live,
    refetchInterval: 3000,
    retry: false,
  });
  const active = stage.data?.position;
  const index = follow && active ? active - 1 : local;
  function move(i: number) {
    watch(false);
    go(i);
  }
  async function share(position: number | null) {
    if (!stage.data || busy) return;
    wait(true);
    fail("");
    try {
      await api(url, { position }, stage.data.watermark);
      refresh();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      await stage.refetch();
      wait(false);
    }
  }
  return (
    <Modal title={deck.title} close={close}>
      <div className="rv-block">
        {stage.isError ? (
          <p role="alert">Presentation unavailable. Close and check access.</p>
        ) : (
          <>
            <SlideView
              slide={deck.slides[index]}
              source={deck.source}
              index={index}
              count={deck.count}
              portal={portal}
            />
            <div className="row wrap">
              <Controls index={index} count={deck.count} go={move} />
              {live && (
                <button
                  className="right"
                  aria-pressed={follow}
                  onClick={() => (follow ? move(index) : watch(true))}
                >
                  <Radio size={15} />
                  {follow ? "Stop following" : "Follow presenter"}
                </button>
              )}
              {publisher && live && (
                <>
                  <button
                    className="agency-primary"
                    disabled={busy || !stage.data || follow}
                    onClick={() => share(index + 1)}
                  >
                    Share this slide
                  </button>
                  {!!active && (
                    <button disabled={busy} onClick={() => share(null)}>
                      End sharing
                    </button>
                  )}
                </>
              )}
            </div>
            {live && (
              <small role="status">
                {active
                  ? "Shared slide " + active + " · Expires after 15 minutes"
                  : "No shared slide"}
                {follow ? " · Following" : " · Local navigation"}
              </small>
            )}
            {error && <p role="alert">{error}</p>}
          </>
        )}
      </div>
    </Modal>
  );
}
