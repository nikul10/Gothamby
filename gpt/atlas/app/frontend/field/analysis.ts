export type Frame = {
  t: number;
  light: number;
  change: number;
  tag: string;
  edges?: number;
  thumb?: string;
};
export function compare(rgba: Uint8ClampedArray, prior?: Uint8ClampedArray) {
  let light = 0,
    change = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const value =
      rgba[i] * 0.2126 + rgba[i + 1] * 0.7152 + rgba[i + 2] * 0.0722;
    light += value;
    if (prior)
      change += Math.abs(
        value -
          prior[i] * 0.2126 -
          prior[i + 1] * 0.7152 -
          prior[i + 2] * 0.0722,
      );
  }
  const factor = 400 / (rgba.length * 255);
  return {
    light: Math.round(light * factor),
    change: Math.round(change * factor),
  };
}
// Compare weighted edge orientations. A pan can move every pixel without
// changing the overall orientation pattern. Use a circular histogram so
// small rotations across the end of a bin don't create artificial cuts.
export function orientation(pixels: Uint8ClampedArray, width: number) {
  const bins = new Float64Array(12);

  const stride = width * 4;
  for (let i = stride; i < pixels.length - stride; i += 4) {
    if (i % stride === 0 || i % stride === stride - 4) continue;
    const dx = pixels[i + 5] - pixels[i - 3],
      dy = pixels[i + stride + 1] - pixels[i - stride + 1];
    const weight = Math.hypot(dx, dy);
    if (weight < 20) continue;
    const theta = (Math.atan2(dy, dx) / Math.PI + 1) * bins.length;
    const j = Math.floor(theta),
      f = theta - j;
    bins[j % bins.length] += (1 - f) * weight;
    bins[(j + 1) % bins.length] += f * weight;
  }
  return bins;
}
export function edgeChange(a: Float64Array, b: Float64Array) {
  // Normalize jointly so a loss of detail is visible even if dominant
  // orientations are unchanged. Suppress noise on nearly uniform frames.
  const mass = a.reduce((total, v, i) => total + v + b[i], 0);
  const difference = a.reduce((total, v, i) => total + Math.abs(v - b[i]), 0);
  return Math.round((100 * difference) / Math.max(10000, mass));
}
export function flags(rows: Frame[]) {
  const median = (values: number[]) =>
    values.sort((a, b) => a - b)[Math.floor(values.length / 2)] || 0;
  const baseline = median(rows.slice(1).map((r) => r.change));
  const edgeBase = median(rows.slice(1).map((r) => r.edges ?? 0));
  const result: Frame[] = [];
  let last = "";
  for (const r of rows) {
    const tag =
      r.light <= 10
        ? "Dark frame"
        : r.light >= 93
          ? "Bright frame"
          : r.change >= Math.max(12, baseline * 1.6) ||
              ((r.edges ?? 0) >= Math.max(10, edgeBase * 3) && r.change >= 5)
            ? "Scene change"
            : "";
    if (tag && tag !== last) result.push({ ...r, tag });
    last = tag;
  }
  return result;
}
function event(video: HTMLVideoElement, name: string, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(Error("Cancelled"));
      return;
    }
    const timer = setTimeout(fail, 8000);
    function clean() {
      clearTimeout(timer);
      video.removeEventListener(name, ok);
      video.removeEventListener("error", fail);
      signal.removeEventListener("abort", fail);
    }
    function ok() {
      clean();
      resolve();
    }
    function fail() {
      clean();
      reject(
        Error("Cannot decode frames. Try a browser-compatible MP4 or WebM."),
      );
    }
    video.addEventListener(name, ok);
    video.addEventListener("error", fail);
    signal.addEventListener("abort", fail);
  });
}
// A separate muted decoder avoids moving the analyst's playhead. Bound CPU and
// thumbnail memory even on a four-hour source. No canvas pixels leave the tab.
export async function analyze(
  src: string,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  const video = document.createElement("video");
  video.muted = true;
  video.preload = "auto";
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 72;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const rows: Frame[] = [];
  try {
    const ready = event(video, "loadeddata", signal);
    video.src = src;
    await ready;
    const duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0 || duration > 14400)
      throw Error("Select a recording up to four hours.");
    const count = Math.max(2, Math.min(120, Math.ceil(duration * 2)));
    let prev: Uint8ClampedArray | undefined;
    let prior: Float64Array | undefined;
    for (let i = 0; i < count; i++) {
      const t = (i * duration) / count;
      if (i) {
        const seek = event(video, "seeked", signal);
        video.currentTime = t;
        await seek;
      }
      ctx.drawImage(video, 0, 0, 128, 72);
      const pixels = ctx.getImageData(0, 0, 128, 72).data;
      const bins = orientation(pixels, 128);
      rows.push({
        edges: prior ? edgeChange(bins, prior) : 0,
        t,
        ...compare(pixels, prev),
        tag: "",
        thumb: canvas.toDataURL("image/jpeg", 0.65),
      });
      prior = bins;
      prev = pixels;
      progress(Math.round(((i + 1) / count) * 100));
    }
    return rows;
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}
