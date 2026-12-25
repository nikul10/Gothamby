import { useRef, useState, useEffect } from "react";
import { Radio } from "lucide-react";
import { Monitor, listen, serialDevice } from "./link";
export function Receiver() {
  const session = useRef<AbortController | null>(null);
  const [baud, rate] = useState(57600);
  const [monitor, watch] = useState<Monitor>();
  const [time, clock] = useState(0);
  const [message, notify] = useState("");
  useEffect(() => () => session.current?.abort(), []);
  useEffect(() => {
    if (!monitor) return;
    const timer = setInterval(() => clock(performance.now()), 500);
    return () => clearInterval(timer);
  }, [monitor]);
  async function connect() {
    const stop = new AbortController();
    session.current = stop;
    const link = new Monitor();
    watch(link);
    notify("");
    try {
      await listen(link, baud, stop.signal);
      if (!stop.signal.aborted) notify("Device disconnected.");
    } catch {
      if (!stop.signal.aborted)
        notify(
          "No stream opened or connection lost. Check device permissions, baud rate and port use.",
        );
    } finally {
      if (session.current === stop) {
        watch(undefined);
        session.current = null;
      }
    }
  }
  const h = monitor?.health;
  const fresh = (t?: number) => t !== undefined && time - t < 5000;
  const status = fresh(h?.status) ? h : undefined;
  return (
    <section className="fr-panel fr-receiver">
      <div className="row wrap">
        <Radio size={18} />
        <h2>Drone health</h2>
        <span className="fr-pill">Read only</span>
        <select
          aria-label="Serial baud rate"
          className="right"
          disabled={!!monitor}
          value={baud}
          onChange={(e) => rate(+e.target.value)}
        >
          {[9600, 38400, 57600, 115200, 230400, 921600].map((n) => (
            <option key={n} value={n}>
              {n} baud
            </option>
          ))}
        </select>
        {monitor ? (
          <button onClick={() => session.current?.abort()}>Disconnect</button>
        ) : (
          <button disabled={!serialDevice()} onClick={connect}>
            Connect USB
          </button>
        )}
      </div>
      <p>
        Use a bench telemetry receiver streaming unsigned MAVLink 1 or 2. The
        first supported system and component are shown separately from replay.
        No flight commands or device authentication.
      </p>
      {!serialDevice() && (
        <p>
          Web Serial is unavailable. Use a compatible desktop Chromium browser
          over HTTPS or localhost with a local USB device.
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {monitor && (
        <>
          <b>
            {h
              ? fresh(h.last)
                ? "Receiving · " + h.source
                : "Stale · check connection"
              : "Waiting for device or packets"}
          </b>
          <div className="fr-stats">
            {[
              ["Heartbeat", fresh(h?.heartbeat) ? "Seen" : "—"],
              ["Battery", status?.battery != null ? status.battery + "%" : "—"],
              [
                "Voltage",
                status?.volts != null ? status.volts.toFixed(2) + " V" : "—",
              ],
              ["CPU", status?.load != null ? status.load + "%" : "—"],
              ["Link loss", status?.drop != null ? status.drop + "%" : "—"],
            ].map(([k, v]) => (
              <div key={k}>
                <small>{k}</small>
                <b>{v}</b>
              </div>
            ))}
          </div>
          <small>
            {h?.count ?? 0} valid packets · {monitor.invalid} invalid ·{" "}
            {monitor.ignored} ignored · readings expire after 5 s
          </small>
          {(status?.battery ?? 100) <= 20 && (
            <p role="alert">Low reported battery · 20% or less</p>
          )}
        </>
      )}
    </section>
  );
}
