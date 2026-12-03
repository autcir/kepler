// An audio file's waveform for the agent player: one peak per bar, 0 to 1, read from the decoded samples. The server
// works it out once per file (convex/inbox.ts canvasPeaks) and both apps draw it, filling it in as playback runs.

/** How many bars the player draws. */
export const BARS = 48;

/**
 * The peaks of a WAV file (integer PCM of 8 to 32 bits, or 32/64-bit float, plain or extensible): the loudest sample
 * across every channel in each of `bars` equal slices, scaled so the loudest bar is 1. Null for anything that isn't a
 * WAV it can read. A long file is sampled every few frames, so the cost stays flat.
 */
export function wavPeaks(bytes: Uint8Array, bars = BARS): number[] | null {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
  let fmt: { format: number; channels: number; bits: number } | null = null;
  let data: { at: number; size: number } | null = null;
  for (let at = 12; at + 8 <= bytes.length; ) {
    const id = tag(at), size = dv.getUint32(at + 4, true), body = at + 8;
    if (id === 'fmt ' && size >= 16) {
      const raw = dv.getUint16(body, true);
      fmt = { format: raw === 0xfffe && size >= 26 ? dv.getUint16(body + 24, true) : raw, channels: dv.getUint16(body + 2, true), bits: dv.getUint16(body + 14, true) };
    } else if (id === 'data') {
      data = { at: body, size: Math.min(size, bytes.length - body) };
      break;
    }
    at = body + size + (size % 2);
  }
  if (!fmt || !data || !fmt.channels) return null;
  const { format, channels, bits } = fmt, width = bits / 8;
  const read =
    format === 3 && bits === 32 ? (o: number) => dv.getFloat32(o, true)
    : format === 3 && bits === 64 ? (o: number) => dv.getFloat64(o, true)
    : format !== 1 ? null
    : bits === 8 ? (o: number) => (dv.getUint8(o) - 128) / 128
    : bits === 16 ? (o: number) => dv.getInt16(o, true) / 32768
    : bits === 24 ? (o: number) => ((dv.getUint8(o) | (dv.getUint8(o + 1) << 8) | (dv.getInt8(o + 2) << 16)) / 8388608)
    : bits === 32 ? (o: number) => dv.getInt32(o, true) / 2147483648
    : null;
  if (!read) return null;
  const frame = width * channels, frames = Math.floor(data.size / frame);
  if (!frames) return null;
  const step = Math.max(1, Math.floor(frames / (bars * 2000)));
  const peaks = Array.from({ length: bars }, (_, b) => {
    let peak = 0;
    for (let f = Math.floor((b * frames) / bars), end = Math.floor(((b + 1) * frames) / bars); f < end; f += step)
      for (let ch = 0; ch < channels; ch++) peak = Math.max(peak, Math.abs(read(data!.at + f * frame + ch * width)));
    return peak;
  });
  const top = Math.max(...peaks);
  return peaks.map((p) => (top ? Math.round((p / top) * 100) / 100 : 0));
}

const n = (x: number) => Math.round(x * 100) / 100;

/**
 * The play triangle and pause bars for a round button `d` across, as SVG paths in a d×d box, drawn filled and stroked
 * `stroke` wide with round joins so the corners soften. Centring the triangle's box looks too far left and centring its
 * centroid (a third of its width in from the flat side) looks too far right, so it sits halfway between: its box moved
 * right of centre by a twelfth of its width. The pause bars match its height.
 */
export function playerGlyphs(d: number): { play: string; pause: string; stroke: number } {
  const stroke = n(d * 0.05), h = d * 0.36, w = h * 0.9, x = (d - w) / 2 + w / 12, y = (d - h) / 2;
  const bw = d * 0.09, gap = d * 0.13, bx = (d - 2 * bw - gap) / 2;
  const bar = (left: number) => `M${n(left)} ${n(y)}h${n(bw)}v${n(h)}h${n(-bw)}Z`;
  return { play: `M${n(x)} ${n(y)}L${n(x + w)} ${n(d / 2)}L${n(x)} ${n(y + h)}Z`, pause: bar(bx) + bar(bx + bw + gap), stroke };
}

/** How tall a bar draws, as a share of the waveform's height: never so short that a quiet bar disappears. */
export const barHeight = (peak: number): number => 0.12 + 0.88 * Math.min(1, Math.max(0, peak));

/**
 * Keeps a player on a link that still works. Capy signs a Captain file's link for 10 minutes, but a chat stays open for
 * hours, so a player that kept the link it was handed when the message drew plays nothing once that lapses. `load`
 * asks for the current link each time the player loads (its first play, or after a failed load); `heal` asks once
 * more when the link fails mid-play, then gives up until playback starts again (`playing`), so a file that's really
 * gone doesn't retry forever.
 */
export function linkKeeper(link: () => Promise<string>): { load: () => Promise<string>; heal: () => Promise<string | null>; playing: () => void } {
  let healed = false;
  return {
    load: link,
    heal: async () => {
      if (healed) return null;
      healed = true;
      return link();
    },
    playing: () => void (healed = false),
  };
}

/** Where a click or tap at `x` of `width` lands in a track of `seconds`. */
export const seekTime = (x: number, width: number, seconds: number): number => Math.min(seconds, Math.max(0, (x / Math.max(1, width)) * seconds));

/** A playback time as m:ss, counting whole seconds down so the clock never reads 0:60. */
export const clock = (seconds: number): string => {
  const t = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/** How far one arrow key or VoiceOver swipe moves the seek bar. */
export const SEEK_STEP = 5;
