import { describe, expect, it } from 'vitest';
import { barHeight, clock, linkKeeper, playerGlyphs, seekTime, wavPeaks } from './waveform';

/** A WAV of `bits` PCM (or float when format is 3) holding `samples` per channel, interleaved. */
function wav(samples: number[][], bits: number, format = 1, extensible = false): Uint8Array {
  const channels = samples.length, frames = samples[0]!.length, width = bits / 8;
  const fmtSize = extensible ? 40 : 16, dataSize = frames * channels * width;
  const out = new Uint8Array(12 + 8 + fmtSize + 8 + dataSize);
  const dv = new DataView(out.buffer);
  const put = (at: number, s: string) => [...s].forEach((c, i) => (out[at + i] = c.charCodeAt(0)));
  put(0, 'RIFF'); dv.setUint32(4, out.length - 8, true); put(8, 'WAVE');
  put(12, 'fmt '); dv.setUint32(16, fmtSize, true);
  dv.setUint16(20, extensible ? 0xfffe : format, true); dv.setUint16(22, channels, true); dv.setUint32(24, 8000, true);
  dv.setUint32(28, 8000 * channels * width, true); dv.setUint16(32, channels * width, true); dv.setUint16(34, bits, true);
  if (extensible) dv.setUint16(20 + 24, format, true);
  const d = 20 + fmtSize;
  put(d, 'data'); dv.setUint32(d + 4, dataSize, true);
  for (let f = 0; f < frames; f++)
    for (let ch = 0; ch < channels; ch++) {
      const o = d + 8 + (f * channels + ch) * width, x = samples[ch]![f]!;
      if (format === 3) dv.setFloat32(o, x, true);
      else if (bits === 16) dv.setInt16(o, Math.round(x * 32767), true);
      else if (bits === 24) { const n = Math.round(x * 8388607); out[o] = n & 255; out[o + 1] = (n >> 8) & 255; out[o + 2] = (n >> 16) & 255; }
      else if (bits === 8) out[o] = Math.round(x * 127 + 128);
    }
  return out;
}

const ramp = (n: number) => Array.from({ length: n }, (_, i) => (i % 2 ? -1 : 1) * ((i + 1) / n));

describe('wavPeaks', () => {
  it('reads 16-bit PCM into bars that rise with the signal, the loudest at 1', () => {
    const p = wavPeaks(wav([ramp(400)], 16), 4)!;
    expect(p).toHaveLength(4);
    expect(p[3]).toBe(1);
    expect(p[0]).toBeCloseTo(0.25, 1);
    expect(p.every((x, i) => i === 0 || x > p[i - 1]!)).toBe(true);
  });

  it('takes the loudest channel, and reads 8 and 24-bit PCM and float, plain or extensible', () => {
    const quiet = Array(100).fill(0.1), loud = [...Array(50).fill(0.1), ...Array(50).fill(-0.8)];
    expect(wavPeaks(wav([quiet, loud], 16), 2)).toEqual([0.13, 1]);
    for (const [bits, format, ext] of [[8, 1, false], [24, 1, false], [32, 3, false], [24, 1, true]] as const) expect(wavPeaks(wav([loud], bits, format, ext), 2)![0]).toBeCloseTo(0.13, 1);
  });

  it('gives up on anything that isn’t a WAV it can read', () => {
    expect(wavPeaks(new TextEncoder().encode('ID3\u0004 an mp3'))).toBeNull();
    expect(wavPeaks(new Uint8Array(0))).toBeNull();
    const alaw = wav([ramp(10)], 16); new DataView(alaw.buffer).setUint16(20, 6, true);
    expect(wavPeaks(alaw)).toBeNull();
  });

  it('keeps quiet bars visible and clamps a seek to the track', () => {
    expect(barHeight(0)).toBeCloseTo(0.12);
    expect(barHeight(1)).toBe(1);
    expect(seekTime(50, 200, 10)).toBe(2.5);
    expect(seekTime(-5, 200, 10)).toBe(0);
    expect(seekTime(300, 200, 10)).toBe(10);
  });

  it('reads the clock in whole seconds, never 0:60', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(59.6)).toBe('0:59');
    expect(clock(133.6)).toBe('2:13');
    expect(clock(3725)).toBe('62:05');
    expect(clock(-1)).toBe('0:00');
    expect(clock(Number.NaN)).toBe('0:00');
  });
});

describe('playerGlyphs', () => {
  it('sits the play triangle halfway between centring its box and centring its centroid', () => {
    const nums = playerGlyphs(30).play.match(/-?[\d.]+/g)!.map(Number);
    const [x0, y0, tip, mid, , y1] = nums as [number, number, number, number, number, number];
    const box = (x0 + tip) / 2, centroid = (2 * x0 + tip) / 3;
    expect(mid).toBe(15);
    expect((y0 + y1) / 2).toBe(15);
    expect(box).toBeGreaterThan(15);
    expect(centroid).toBeLessThan(15);
    expect((box + centroid) / 2).toBeCloseTo(15, 1);
  });
});

describe('linkKeeper', () => {
  it('asks for the current link every time the player loads', async () => {
    let n = 0;
    const keeper = linkKeeper(async () => `https://signed.example/a.mp3?v=${++n}`);
    expect(await keeper.load()).toBe('https://signed.example/a.mp3?v=1');
    expect(await keeper.load()).toBe('https://signed.example/a.mp3?v=2');
  });

  it('heals a link that fails mid-play once, and again only after playback started', async () => {
    let n = 0;
    const keeper = linkKeeper(async () => `u${++n}`);
    expect(await keeper.heal()).toBe('u1');
    expect(await keeper.heal()).toBeNull();
    keeper.playing();
    expect(await keeper.heal()).toBe('u2');
    expect(n).toBe(2);
  });
});
