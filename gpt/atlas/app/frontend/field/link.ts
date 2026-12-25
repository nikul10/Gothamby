// Receive-only MAVLink 1/2 framing. No control or command channel. Only a verified
// heartbeat or basic system status can update the display. Reject signed frames:
// this pilot has no signatures or keys configured for authentication.
export type Health = {
  source: string;
  count: number;
  last: number;
  heartbeat?: number;
  status?: number;
  battery?: number;
  volts?: number;
  load?: number;
  drop?: number;
};
function checksum(bytes: Uint8Array, extra: number) {
  let crc = 0xffff;
  for (const value of [...bytes, extra]) {
    let t = value ^ (crc & 255);
    t ^= (t << 4) & 255;
    crc = ((crc >> 8) ^ (t << 8) ^ (t << 3) ^ (t >> 4)) & 65535;
  }
  return crc;
}
export class Monitor {
  pending = new Uint8Array();
  invalid = 0;
  ignored = 0;
  health?: Health;
  push(data: Uint8Array, now: number) {
    const bytes = new Uint8Array(this.pending.length + data.length);
    bytes.set(this.pending);
    bytes.set(data, this.pending.length);
    let i = 0;
    while (i < bytes.length) {
      if (bytes[i] !== 253 && bytes[i] !== 254) {
        i++;
        continue;
      }
      const v2 = bytes[i] === 253,
        h = v2 ? 10 : 6;
      if (bytes.length - i < h) break;
      const n = bytes[i + 1],
        flag = v2 ? bytes[i + 2] : 0,
        end = i + h + n,
        len = h + n + 2 + (flag & 1 ? 13 : 0);
      if (bytes.length - i < len) break;
      const id = v2
        ? bytes[i + 7] + bytes[i + 8] * 256 + bytes[i + 9] * 65536
        : bytes[i + 5];
      if (flag || (id !== 0 && id !== 1)) {
        this.ignored++;
        i += len;
        continue;
      }
      const min = id === 0 ? 9 : 31,
        max = id === 0 ? 9 : 43;
      if (
        n < 1 ||
        n > max ||
        (!v2 && n !== min) ||
        checksum(bytes.subarray(i + 1, end), id === 0 ? 50 : 124) !==
          bytes[end] + 256 * bytes[end + 1]
      ) {
        this.invalid++;
        i++;
        continue;
      }
      const src = i + (v2 ? 5 : 3);
      const source = bytes[src] + "." + bytes[src + 1];
      if (!bytes[src] || (this.health && this.health.source !== source)) {
        this.ignored++;
        i += len;
        continue;
      }
      const state: Health = {
        ...this.health,
        source,
        last: now,
        count: (this.health?.count ?? 0) + 1,
      };
      if (id === 0) state.heartbeat = now;
      else {
        // MAVLink 2 may truncate trailing zero bytes.
        const raw = new Uint8Array(max);
        raw.set(bytes.subarray(i + h, end));
        const payload = new DataView(raw.buffer);
        const voltage = payload.getUint16(14, true),
          load = payload.getUint16(12, true),
          drop = payload.getUint16(18, true);
        state.status = now;
        state.volts = voltage === 65535 ? undefined : voltage / 1000;
        state.battery = raw[30] <= 100 ? raw[30] : undefined;
        state.load = load <= 1000 ? load / 10 : undefined;
        state.drop = drop <= 10000 ? drop / 100 : undefined;
      }
      this.health = state;
      i += len;
    }
    this.pending = bytes.slice(i);
  }
}

type Port = {
  open: (opts: { baudRate: number }) => Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  close: () => Promise<void>;
};
export function serialDevice() {
  return (
    navigator as Navigator & { serial?: { requestPort: () => Promise<Port> } }
  ).serial;
}
export async function listen(
  monitor: Monitor,
  baudRate: number,
  signal: AbortSignal,
) {
  const port = await serialDevice()!.requestPort();
  if (signal.aborted) return;
  await port.open({ baudRate });
  try {
    if (signal.aborted) return;
    const reader = port.readable?.getReader();
    if (!reader) throw Error();
    const cancel = () => {
      void reader.cancel().catch(() => {});
    };
    signal.addEventListener("abort", cancel);
    try {
      while (!signal.aborted) {
        const { value, done } = await reader.read();
        if (done) break;
        monitor.push(value, performance.now());
      }
    } finally {
      signal.removeEventListener("abort", cancel);
      reader.releaseLock();
    }
  } finally {
    await port.close();
  }
}
