import { useEffect, useRef, useState, useMemo } from "react";
import {
  ArrowLeft,
  Camera,
  ChartNoAxesCombined,
  FileUp,
  Layers,
  ScanLine,
  Radio,
  BookmarkPlus,
  Film,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  X,
  Expand,
} from "lucide-react";
import { MapView } from "./MapView";
import { Receiver } from "./Receiver";
import { ImportSurvey } from "./ImportSurvey";
import { analyze, flags, type Frame } from "./analysis";
import { campus, type Survey } from "./survey";
import {
  Observation,
  fingerprint,
  stamp,
  type ReviewProps,
} from "./Observation";
import "./field.css";

const demo = "/training-flight-v1.mp4";
const empty: Survey = { shapes: [], track: [], span: 200, demo: false };
type Input = { src: string; label: string; file?: File; stream?: MediaStream };
const training: Input = { src: demo, label: "Training flight 01" };
const blank: Input = { src: "", label: "No video" };
const clamp = (t: number, end: number) => Math.min(end, Math.max(0, t));

function Insights({
  rows,
  jump,
  duration,
}: {
  rows: Frame[];
  jump: (t: number) => void;
  duration: number;
}) {
  const [only, filter] = useState(true);
  const alerts = useMemo(() => flags(rows), [rows]);
  const list = only ? alerts : rows;
  return (
    <section className="fr-panel">
      <header className="row wrap">
        <ScanLine size={18} />
        <h2>Frame analysis</h2>
        <small>
          {rows.length} samples · {alerts.length} flags
        </small>
        <select
          aria-label="Show sampled frames"
          className="right"
          value={only ? "flags" : "all"}
          onChange={(e) => filter(e.target.value === "flags")}
        >
          <option value="flags">Flags only</option>
          <option value="all">All frames</option>
        </select>
      </header>
      <div className="fr-pad">
        <p>
          One frame every {(duration / rows.length).toFixed(2)} s. The chart
          compares brightness, pixel change and edge direction between samples.
          Camera movement can trigger a flag. Review the recording before adding
          a note.
        </p>
        <div className="row wrap">
          <small style={{ color: "#65b8ff" }}>● Light</small>
          <small style={{ color: "#f8bd66" }}>● Change</small>
          <small style={{ color: "#b69aff" }}>● Edge shift</small>
        </div>
        <svg
          className="fr-signal"
          role="img"
          aria-label="Brightness in blue and frame change in amber, edge shift in violet"
          viewBox="0 0 1000 100"
          preserveAspectRatio="none"
        >
          {(["light", "change", "edges"] as const).map((key, i) => (
            <polyline
              key={key}
              fill="none"
              stroke={["#65b8ff", "#f8bd66", "#b69aff"][i]}
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
              points={rows
                .map((r, j) =>
                  [
                    (j * 1000) / (rows.length - 1),
                    98 - (r[key] ?? 0) * 0.96,
                  ].join(","),
                )
                .join(" ")}
            />
          ))}
        </svg>
        <div className="fr-results">
          {!list.length && <p>No samples crossed the review thresholds.</p>}
          {list.map((f) => (
            <button key={f.t} onClick={() => jump(f.t)}>
              <img src={f.thumb} alt="" width="114" height="64" />
              <span>
                <b>{f.tag || "Sample"}</b>
                <small>{stamp(f.t)}</small>
                <small>
                  Light {f.light}% · Δ {f.change}% · Edge {f.edges}%
                </small>
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function FieldReview({
  cue,
  portal,
  rows,
  watermark,
  canEdit,
  refresh,
  back,
}: ReviewProps) {
  const localCue = cue && cue.source !== "training-flight-v1";
  const [pendingCue, resume] = useState(cue);
  const [scene, load] = useState(() => (localCue ? empty : campus()));
  const [offset, shift] = useState(0);
  const [sceneVersion, resetScene] = useState(0);
  const [layers, showLayers] = useState(false);
  const [devices, showDevices] = useState(false);
  const [input, select] = useState(localCue ? blank : training);
  const [options, cameras] = useState<MediaDeviceInfo[]>([]);
  const [camera, choose] = useState("");
  const [busy, setBusy] = useState(false);
  const [source, identify] = useState(localCue ? "" : "training-flight-v1");
  const [frames, results] = useState<Frame[]>([]);
  const [progress, report] = useState<number>();
  const [error, fail] = useState("");
  const [note, observe] = useState<number>();
  const [message, announce] = useState("");
  const [videoDuration, duration] = useState(0);
  const [time, move] = useState(0),
    [playing, play] = useState(false),
    [rate, speed] = useState(1);
  const video = useRef<HTMLVideoElement>(null);
  const chooseFile = useRef<HTMLInputElement>(null);
  const scan = useRef<AbortController | null>(null);
  const cameraRequest = useRef(0);
  const activeStream = useRef<MediaStream | undefined>(undefined);
  const end = input.src ? videoDuration : (scene.track.at(-1)?.t ?? 0);
  const live = !!input.stream;
  const linkedTime = input.src ? time + offset : time;
  useEffect(() => {
    const el = video.current;
    if (!el || !input.src) return;
    const update = () => {
      const n = el.duration;
      if (!Number.isFinite(n) || n <= 0 || n > 14400) {
        duration(0);
        fail("Choose a seekable recording of up to four hours.");
        return;
      }
      duration(n);
    };
    el.addEventListener("loadedmetadata", update);
    // A cached source can finish loading before the lazy view commits.
    if (el.readyState >= 1) update();
    else if (el.error)
      fail("Unable to play this video. Try another recording.");
    return () => el.removeEventListener("loadedmetadata", update);
  }, [input]);
  useEffect(() => {
    if (!pendingCue || !videoDuration || !source || !video.current) return;
    if (source !== pendingCue.source) {
      fail(
        "The selected file does not match the observation. Open the original recording to jump to the saved time.",
      );
      return;
    }
    const t = pendingCue.time_ms / 1000;
    if (t > videoDuration) {
      fail("The observation is outside this recording.");
      return;
    }
    video.current.pause();
    video.current.currentTime = t;
    move(t);
    announce(
      (input.file ? "File matches · " : "Training flight · ") +
        pendingCue.tag +
        " at " +
        stamp(t),
    );
    resume(undefined);
  }, [pendingCue, videoDuration, source, input]);
  function stopStream() {
    cameraRequest.current++;
    activeStream.current?.getTracks().forEach((track) => track.stop());
    activeStream.current = undefined;
  }
  useEffect(
    () => () => {
      stopStream();
      scan.current?.abort();
    },
    [],
  );
  useEffect(() => {
    if (input.stream && video.current) {
      video.current.srcObject = input.stream;
      const stream = input.stream;
      function ended() {
        if (stream === activeStream.current) {
          stopStream();
          select(blank);
          fail("Camera disconnected.");
        }
      }
      stream
        .getVideoTracks()
        .forEach((t) => t.addEventListener("ended", ended));
      return () =>
        stream
          .getVideoTracks()
          .forEach((t) => t.removeEventListener("ended", ended));
    }
    if (input.file) {
      let active = true;
      fingerprint(input.file)
        .then((d) => {
          if (active) identify(d);
        })
        .catch(() => {
          if (active)
            fail(
              "Source identification unavailable. Video review still works.",
            );
        });
      return () => {
        active = false;
        URL.revokeObjectURL(input.src);
      };
    }
  }, [input]);
  useEffect(() => {
    if (!playing || input.src || live || !end) return;
    const timer = setInterval(
      () => move((t) => clamp(t + 0.1 * rate, end)),
      100,
    );
    return () => clearInterval(timer);
  }, [playing, input, live, end, rate]);
  useEffect(() => {
    if (!input.src && time >= end) play(false);
  }, [time, end, input]);
  function chooseSource(item: Input) {
    stopStream();
    setBusy(false);
    if (item.stream || item.src === demo) resume(undefined);
    activeStream.current = item.stream;
    scan.current?.abort();
    scan.current = null;
    results([]);
    report(undefined);
    duration(0);
    move(0);
    play(false);
    speed(1);
    fail("");
    announce("");
    observe(undefined);
    identify(item.src === demo ? "training-flight-v1" : "");
    if (scene.demo && item.src !== demo) {
      load(empty);
      shift(0);
    }
    select(item);
  }
  function pause() {
    if (!live) video.current?.pause();
    play(false);
  }
  function jump(t: number) {
    if (live) return;
    const at = clamp(t, end);
    if (video.current && input.src && videoDuration)
      video.current.currentTime = at;
    move(at);
  }
  async function capture() {
    if (!navigator.mediaDevices?.getUserMedia) {
      fail("Camera access requires a secure browser context.");
      return;
    }
    const token = ++cameraRequest.current;
    setBusy(true);
    fail("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: camera ? { deviceId: { exact: camera } } : true,
        audio: false,
      });
      if (token !== cameraRequest.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      chooseSource({ label: "Live camera", stream, src: "" });
      choose(stream.getVideoTracks()[0].getSettings().deviceId || "");
      const local = await navigator.mediaDevices.enumerateDevices();
      if (activeStream.current === stream)
        cameras(local.filter((d) => d.kind === "videoinput"));
    } catch {
      if (token === cameraRequest.current) {
        setBusy(false);
        fail(
          "Camera unavailable. Check browser permission and the video capture device.",
        );
      }
    }
  }
  async function run() {
    if (!input.src || !end) return;
    const controller = new AbortController();
    scan.current = controller;
    fail("");
    report(0);
    results([]);
    try {
      const data = await analyze(input.src, controller.signal, report);
      if (!controller.signal.aborted) results(data);
    } catch (err) {
      if (!controller.signal.aborted) fail((err as Error).message);
    } finally {
      if (scan.current === controller) {
        scan.current = null;
        report(undefined);
      }
    }
  }
  const trackOnly = !input.src && !live;
  return (
    <div className="agency-page fr-shell">
      <div className="row wrap fr-title">
        <button onClick={back} aria-label="Back to workspace">
          <ArrowLeft size={17} />
        </button>
        <div>
          <small className="mono">{portal} / Training workspace</small>
          <h1>Field review</h1>
        </div>
        <div className="row wrap right">
          <button
            onClick={() => {
              pause();
              showLayers(true);
            }}
            disabled={live}
          >
            <Layers size={16} />
            Load survey
          </button>
          <button aria-expanded={devices} onClick={() => showDevices(!devices)}>
            <Radio size={16} />
            Drone link
          </button>
          <button
            onClick={() => {
              chooseSource(training);
              load(campus());
              resetScene((v) => v + 1);
              shift(0);
              if (input === training && video.current) {
                video.current.pause();
                video.current.currentTime = 0;
                video.current.playbackRate = 1;
                duration(video.current.duration || 0);
              }
            }}
          >
            Reset demo
          </button>
        </div>
      </div>
      {pendingCue && localCue && (
        <div className="fr-panel fr-pad">
          <p>
            Reopen the original recording to verify its SHA-256 fingerprint and
            seek to {stamp(pendingCue.time_ms / 1000)}. Only matching files up
            to 128 MiB can resume this observation.
          </p>
          <div className="row">
            <button onClick={() => chooseFile.current?.click()}>
              Select original video
            </button>
            <button
              onClick={() => {
                resume(undefined);
                fail("");
              }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
      {devices && <Receiver />}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <div className="fr-grid">
        {scene !== empty ? (
          <MapView key={sceneVersion} scene={scene} time={linkedTime} />
        ) : (
          <section className="fr-panel fr-placeholder">
            <Layers size={32} />
            <h2>No map paired</h2>
            <p>
              {live
                ? "Live camera preview is separate from recorded maps."
                : "Load a fictional survey to pair this recording with a map and track."}
            </p>
            {!live && (
              <button onClick={() => showLayers(true)}>
                Load survey layers
              </button>
            )}
          </section>
        )}
        <section className="fr-panel fr-video">
          <header className="row wrap">
            <Film size={17} />
            <h2>{input.label}</h2>
            <span className="fr-pill right">
              {live ? "Live" : input.src === demo ? "Simulated" : "Local"}
            </span>
          </header>
          <div className="fr-player">
            {trackOnly ? (
              <p>Open a video to pair with this survey</p>
            ) : (
              <video
                key={input.src || "camera"}
                ref={video}
                src={input.src || undefined}
                muted
                playsInline
                autoPlay={live}
                aria-label="Video preview"
                preload="auto"
                onError={() => {
                  fail(
                    "Unable to play this video. Choose another file or reset the demo.",
                  );
                  duration(0);
                  play(false);
                }}
                onTimeUpdate={(e) => {
                  if (!live) move(e.currentTarget.currentTime);
                }}
                onPause={() => play(false)}
                onPlay={() => {
                  if (!live) play(true);
                }}
                onEnded={() => play(false)}
              />
            )}
            {!trackOnly && (
              <>
                <span>{live ? "LIVE · PREVIEW" : stamp(time)}</span>
                <button
                  aria-label="Fullscreen video"
                  onClick={() =>
                    video.current
                      ?.requestFullscreen?.()
                      .catch(() => fail("Fullscreen unavailable."))
                  }
                >
                  <Expand size={15} />
                </button>
              </>
            )}
          </div>
          <div className="fr-pad">
            <div className="row wrap">
              <input
                ref={chooseFile}
                type="file"
                hidden
                accept="video/mp4,video/webm"
                aria-label="Select local recording"
                onChange={(e) => {
                  const file = e.currentTarget.files?.[0];
                  e.currentTarget.value = "";
                  if (!file) return;
                  if (!file.size || file.size > 2 * 1024 ** 3) {
                    fail("Choose a non-empty recording up to 2 GiB.");
                    return;
                  }
                  chooseSource({
                    src: URL.createObjectURL(file),
                    file,
                    label: "Local recording",
                  });
                }}
              />
              <button onClick={() => chooseFile.current?.click()}>
                <FileUp size={16} />
                Open video
              </button>
              {live ? (
                <button onClick={() => chooseSource(blank)}>
                  <X size={16} />
                  Stop camera
                </button>
              ) : (
                <button disabled={busy} onClick={capture}>
                  <Camera size={16} />
                  {busy ? "Connecting…" : "Start camera"}
                </button>
              )}
              {options.length > 1 && (
                <select
                  aria-label="Camera or capture input"
                  value={camera}
                  onChange={(e) => choose(e.target.value)}
                  disabled={live}
                >
                  {options.map((d, i) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || "Input " + (i + 1)}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {live ? (
              <p>
                Preview only · No audio, recording or transmission. Stop the
                camera before switching inputs.
              </p>
            ) : (
              <>
                <div className="row wrap">
                  {progress !== undefined ? (
                    <button onClick={() => scan.current?.abort()}>
                      Cancel scan · {progress}%
                    </button>
                  ) : (
                    <button
                      className="agency-primary"
                      onClick={run}
                      disabled={!videoDuration}
                    >
                      <ChartNoAxesCombined size={16} />
                      Analyze video
                    </button>
                  )}
                  {canEdit && (
                    <button
                      disabled={!videoDuration || !source}
                      onClick={() => {
                        pause();
                        observe(video.current?.currentTime ?? time);
                      }}
                    >
                      <BookmarkPlus size={16} />
                      Add observation
                    </button>
                  )}
                </div>
                <p>
                  {input.file && input.file.size > 128 * 1024 ** 2
                    ? "Local review only. Observation references require files up to 128 MiB."
                    : "Scan up to 120 frames for changes and exposure issues. Video stays on this device."}
                </p>
              </>
            )}
          </div>
        </section>
      </div>
      {!live && (
        <section className="fr-panel fr-transport">
          <div className="row wrap">
            <button
              aria-label="Back one second"
              disabled={!end}
              onClick={() => {
                pause();
                jump(time - 1);
              }}
            >
              <SkipBack size={15} />
            </button>
            <button
              className="agency-primary"
              disabled={!end}
              aria-label={playing ? "Pause replay" : "Play replay"}
              onClick={() => {
                if (playing) return pause();
                if (time >= end) jump(0);
                if (input.src)
                  video.current
                    ?.play()
                    .catch(() => fail("Playback unavailable."));
                else play(true);
              }}
            >
              {playing ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <button
              aria-label="Forward one second"
              disabled={!end}
              onClick={() => {
                pause();
                jump(time + 1);
              }}
            >
              <SkipForward size={15} />
            </button>
            <b>
              {stamp(time)} <small>/ {stamp(end)}</small>
            </b>
            <select
              aria-label="Playback speed"
              value={rate}
              onChange={(e) => {
                speed(+e.target.value);
                if (video.current) video.current.playbackRate = +e.target.value;
              }}
            >
              {[0.25, 0.5, 1, 1.5, 2].map((r) => (
                <option key={r} value={r}>
                  {r}×
                </option>
              ))}
            </select>
            <small className="right">
              {scene.demo
                ? "Synchronized replay"
                : scene.track.length
                  ? "Flight clock " + linkedTime.toFixed(1) + " s"
                  : "Video clock"}
            </small>
          </div>
          <input
            aria-label="Replay time"
            type="range"
            min={0}
            max={end || 1}
            step={0.01}
            value={time}
            disabled={!end}
            onChange={(e) => jump(+e.target.value)}
          />
        </section>
      )}
      {frames.length > 0 && (
        <Insights
          rows={frames}
          jump={(t) => {
            pause();
            jump(t);
          }}
          duration={end}
        />
      )}
      <small>
        Training only · Fictional data · Imported layers and video are cleared
        when leaving Field review. Saved observations stay in the record
        history.
      </small>
      {layers && (
        <ImportSurvey
          close={() => showLayers(false)}
          apply={(s, n) => {
            if (input.src === demo) chooseSource(blank);
            pause();
            move(0);
            if (video.current) video.current.currentTime = 0;
            load(s);
            resetScene((v) => v + 1);
            shift(n);
            showLayers(false);
          }}
        />
      )}
      {note !== undefined && (
        <Observation
          rows={rows}
          source={source}
          time={note}
          watermark={watermark}
          close={() => observe(undefined)}
          done={() => {
            observe(undefined);
            announce("Observation saved to record history.");
            void refresh();
          }}
        />
      )}
    </div>
  );
}
