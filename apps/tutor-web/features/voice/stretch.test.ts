import { describe, expect, it } from "vitest";
import { Stretcher } from "./stretch";

const RATE = 24000;

/** A steady tone, `seconds` long. */
function tone(hz: number, seconds: number): Float32Array {
  return Float32Array.from({ length: Math.round(RATE * seconds) }, (_, n) => 0.5 * Math.sin((2 * Math.PI * hz * n) / RATE));
}

/** Everything a stretcher gives back for `input`, sent in pieces `size` long, then flushed. */
function stretch(speed: number, input: Float32Array, size = 960) {
  const s = new Stretcher(speed);
  const pieces = [];
  for (let i = 0; i < input.length; i += size) pieces.push(s.push(input.subarray(i, i + size)));
  pieces.push(s.flush());
  const samples = new Float32Array(pieces.reduce((n, p) => n + p.samples.length, 0));
  let i = 0;
  for (const p of pieces) {
    samples.set(p.samples, i);
    i += p.samples.length;
  }
  return { samples, pieces };
}

/** How many times a second the sound crosses zero going up: its pitch, for a steady tone. */
function pitch(samples: Float32Array): number {
  // The middle only, away from the fades at either end.
  const mid = samples.subarray(Math.floor(samples.length * 0.2), Math.floor(samples.length * 0.8));
  let ups = 0;
  for (let n = 1; n < mid.length; n++) if (mid[n - 1] < 0 && mid[n] >= 0) ups++;
  return ups / (mid.length / RATE);
}

describe("Stretcher", () => {
  it("makes speech take twice as long at half speed, and half as long at twice the speed", () => {
    const input = tone(220, 2);
    expect(stretch(0.5, input).samples.length / RATE).toBeCloseTo(4, 1);
    expect(stretch(2, input).samples.length / RATE).toBeCloseTo(1, 1);
    expect(stretch(1.5, input).samples.length / RATE).toBeCloseTo(2 / 1.5, 1);
  });

  it("keeps the voice at the same pitch", () => {
    const input = tone(220, 2);
    for (const speed of [0.5, 1.5, 2]) expect(pitch(stretch(speed, input).samples)).toBeCloseTo(220, -1);
  });

  it("keeps the sound smooth: no clicks where slices join", () => {
    const { samples } = stretch(0.5, tone(220, 1));
    const mid = samples.subarray(2000, samples.length - 2000);
    // A 220 Hz tone at 0.5 changes by at most about 0.03 from one sample to the next.
    let jump = 0;
    for (let n = 1; n < mid.length; n++) jump = Math.max(jump, Math.abs(mid[n] - mid[n - 1]));
    expect(jump).toBeLessThan(0.06);
  });

  it("gives the same speech however the input is cut into pieces", () => {
    const input = tone(180, 1);
    const a = stretch(1.5, input, 480).samples;
    const b = stretch(1.5, input, 4800).samples;
    expect(a.length).toBe(b.length);
    let diff = 0;
    for (let n = 0; n < a.length; n++) diff = Math.max(diff, Math.abs(a[n] - b[n]));
    expect(diff).toBeLessThan(1e-6);
  });

  it("says which of the input each piece carries, end to end, ending at the last sample", () => {
    const input = tone(200, 1.3);
    const { pieces } = stretch(2, input);
    let at = 0;
    for (const p of pieces) {
      expect(p.from).toBe(at);
      expect(p.to).toBeGreaterThanOrEqual(p.from);
      at = p.to;
    }
    expect(at).toBe(input.length);
  });

  it("gives back nothing for nothing", () => {
    const s = new Stretcher(2);
    expect(s.push(new Float32Array(0)).samples.length).toBe(0);
    expect(s.flush().samples.length).toBe(0);
  });
});
