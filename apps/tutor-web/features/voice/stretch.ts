// The tutor's voice made slower or faster, for the speed the student picks,
// without making it deeper or higher. Playing audio faster raises its pitch,
// like a tape run fast; instead the speech is cut into short overlapping
// slices that are laid down again closer together (faster) or further apart
// (slower). Each slice is shifted a little, to where it best continues the one
// before, so that the voice stays smooth (WSOLA: waveform-similarity overlap-add).
//
// Speech arrives a piece at a time, so the stretcher keeps what it has not
// used yet and gives back what is ready. A slice needs a little speech after
// it, so the last few hundredths of a second wait for `flush` at the end.

/** A slice: 32 ms at Gemini Live's 24 kHz. */
const FRAME = 768;
/** Slices are laid down half a slice apart. */
const HOP = FRAME / 2;
/** How far a slice may be shifted to fit, either way: 10 ms. */
const SEEK = 240;

/** A smooth window, whose halves add up to exactly one where slices overlap. */
const WINDOW = Float32Array.from({ length: FRAME }, (_, n) => 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / FRAME));

/** Speech ready to play, and which samples of what came in (counted from the start) it carries. */
export interface Stretched {
  samples: Float32Array;
  from: number;
  to: number;
}

const NONE = new Float32Array(0);

export class Stretcher {
  /** What has come in and may still be needed, starting at sample `base` of all that has come in. */
  private input = NONE;
  private base = 0;
  /** How many samples have come in. */
  private total = 0;
  /** Where the next slice would start without shifting, in samples that came in. */
  private nominal = 0;
  /** Where the last slice was taken from, or -1 before the first. */
  private last = -1;
  /** The speech being laid down: its first half is ready once the next slice has been added. */
  private acc = new Float32Array(FRAME);
  /** Which samples that came in the speech given back so far carries up to. */
  private given = 0;

  /** `speed` is how much faster than spoken: 0.5 is half speed, 2 is twice as fast. */
  constructor(readonly speed: number) {}

  /** Takes in `chunk`, and gives back the speech that is ready. */
  push(chunk: Float32Array): Stretched {
    this.take(chunk);
    return this.run(false);
  }

  /** Gives back all that is left: the speech has all come in. */
  flush(): Stretched {
    return this.run(true);
  }

  private take(chunk: Float32Array) {
    if (!chunk.length) return;
    // What no slice can need any more is let go, so that what is kept stays short.
    const keepFrom = Math.max(this.base, Math.min(Math.floor(this.nominal) - SEEK, this.last < 0 ? 0 : this.last + HOP));
    const kept = this.input.subarray(keepFrom - this.base);
    const next = new Float32Array(kept.length + chunk.length);
    next.set(kept);
    next.set(chunk, kept.length);
    this.input = next;
    this.base = keepFrom;
    this.total += chunk.length;
  }

  /** The sample at `i` of all that came in (silence past the end). */
  private at(i: number): number {
    return i < this.total ? this.input[i - this.base] : 0;
  }

  /** How well a slice from `from` would continue the speech that followed the last slice: higher is better. */
  private fit(from: number, natural: number, step: number): number {
    let sum = 0;
    for (let n = 0; n < HOP; n += step) sum += this.at(from + n) * this.at(natural + n);
    return sum;
  }

  /** Where to take the next slice from: near where it would be, where it best continues the last one. */
  private place(): number {
    const centre = Math.round(this.nominal);
    if (this.last < 0) return centre;
    const natural = this.last + HOP;
    const lo = Math.max(this.base, centre - SEEK);
    const hi = centre + SEEK;
    // A rough look every other place, then a closer one round the best.
    let best = Math.min(Math.max(centre, lo), hi);
    let bestFit = -Infinity;
    for (let from = lo; from <= hi; from += 2) {
      const f = this.fit(from, natural, 4);
      if (f > bestFit) [best, bestFit] = [from, f];
    }
    let fine = best;
    let fineFit = -Infinity;
    for (let from = Math.max(lo, best - 2); from <= Math.min(hi, best + 2); from++) {
      const f = this.fit(from, natural, 1);
      if (f > fineFit) [fine, fineFit] = [from, f];
    }
    return fine;
  }

  private run(end: boolean): Stretched {
    const out: Float32Array[] = [];
    const from = this.given;
    while (true) {
      const centre = Math.round(this.nominal);
      if (end ? centre >= this.total : centre + SEEK + FRAME > this.total || (this.last >= 0 && this.last + HOP + FRAME > this.total)) break;
      const at = this.place();
      for (let n = 0; n < FRAME; n++) this.acc[n] += WINDOW[n] * this.at(at + n);
      // The first half is complete: nothing more will be laid over it.
      out.push(this.acc.slice(0, HOP));
      this.acc.copyWithin(0, HOP);
      this.acc.fill(0, HOP);
      this.last = at;
      this.nominal += HOP * this.speed;
      this.given = Math.min(this.total, Math.round(this.nominal));
    }
    if (end) {
      // The fading end of the last slice, and nothing is left waiting.
      if (this.last >= 0) out.push(this.acc.slice(0, HOP));
      this.acc.fill(0);
      this.given = this.total;
    }
    const length = out.reduce((n, a) => n + a.length, 0);
    const samples = new Float32Array(length);
    let i = 0;
    for (const a of out) {
      samples.set(a, i);
      i += a.length;
    }
    return { samples, from, to: this.given };
  }
}
