import type { Heard, SpeechFeed } from "@/features/voice/spoken";
import { findCue } from "./cues";

// When each piece of a diagram may be drawn. The first piece the tutor puts up
// in a turn is drawn at once, so there is something to look at while they
// begin. Each piece after it waits until the student hears the tutor come to
// it, so a process is built up box by box, arrow by arrow, as it is explained:
//
// - when the tutor says a word that names the piece (see cues.ts);
// - or, if they never do, once they have talked for STEP_MS since the last piece;
// - and whatever is left once they stop talking.
//
// MAX_WAIT_MS is a backstop for a turn in which nothing is said at all. Time
// only counts while the lesson is not paused.

/** Talking this long since the last piece, without naming the next, brings the next piece anyway. */
export const STEP_MS = 7000;
/** The longest a piece waits, whatever is heard. */
export const MAX_WAIT_MS = 20_000;
/** Time between two looks at the speech counts for at most this much. */
const MAX_LOOK_GAP_MS = 500;
/** A piece brought by time looks for its successor's words this far back in what has been said. */
const LOOK_BACK_CHARS = 30;

/** How far one version of a block has got: which pieces may be drawn, and where in the speech to look for the next. */
interface Version {
  /** The turn whose speech explains it. */
  turn: number;
  /** The last piece that may be drawn. */
  released: number;
  /** The turn whose words are being looked through, and from which character. */
  fromTurn: number;
  from: number;
  /** How long the tutor has been heard talking since the last piece was brought. */
  spoke: number;
  /** Whether the tutor has been heard talking since this version came. */
  heardTalking: boolean;
}

export class SpeechGate {
  private versions = new Map<string, Version>();
  private disposed = true;

  /** With no feed (a board shown without a voice) nothing waits. */
  constructor(private feed: SpeechFeed | null) {}

  /** Whether pieces wait for the speech at all. */
  get on(): boolean {
    return this.feed !== null;
  }

  /** A version of a block has come, whose first new piece is `first`: that one is drawn at once. */
  open(version: string, first: number): void {
    if (!this.feed || this.versions.has(version)) return;
    const { toolTurn } = this.feed.get();
    this.versions.set(version, { turn: toolTurn, released: first, fromTurn: -1, from: 0, spoke: 0, heardTalking: false });
  }

  /**
   * One look at the speech: whether piece `part` of `version`, named by
   * `cues`, may be drawn now. `dt` is the time since the last look and
   * `waited` the time this piece has waited, both in ms.
   */
  step(version: string, part: number, cues: string[], heard: Heard, dt: number, waited: number): boolean {
    const v = this.versions.get(version);
    if (!v || part <= v.released) return true;
    if (heard.turn >= v.turn) {
      if (heard.turn !== v.fromTurn) {
        v.fromTurn = heard.turn;
        v.from = 0;
      }
      if (heard.playing) {
        v.heardTalking = true;
        v.spoke += dt;
      }
      const said = findCue(heard.text, v.from, cues);
      if (said !== -1) {
        v.from = said;
        return this.release(v, part);
      }
      if (v.spoke >= STEP_MS) {
        v.from = Math.max(v.from, heard.text.length - LOOK_BACK_CHARS);
        return this.release(v, part);
      }
      // The tutor has finished talking: the rest of the drawing goes up now.
      if (v.heardTalking && !heard.playing) {
        v.released = Number.POSITIVE_INFINITY;
        return true;
      }
    }
    return waited >= MAX_WAIT_MS ? this.release(v, part) : false;
  }

  private release(v: Version, part: number): true {
    v.released = Math.max(v.released, part);
    v.spoke = 0;
    return true;
  }

  /**
   * Whether piece `part` of `version` may be drawn, asked as often as the pen
   * likes: true once it may, or once there is no voice to wait for. Time does
   * not count while `paused()`.
   */
  readiness(version: string, part: number, cues: string[], paused: () => boolean): () => boolean {
    let waited = 0;
    let last = performance.now();
    let ready = false;
    return () => {
      if (ready || !this.feed || this.disposed) return true;
      const now = performance.now();
      // The first look, and a look after a long gap, count as a short while.
      const dt = Math.min(MAX_LOOK_GAP_MS, now - last);
      last = now;
      if (paused()) return false;
      waited += dt;
      ready = this.step(version, part, cues, this.feed.get(), dt, waited);
      return ready;
    };
  }

  /** Pieces wait from now on. Call it from an effect. */
  start(): void {
    this.disposed = false;
  }

  /** Nothing waits any longer. */
  dispose(): void {
    this.disposed = true;
  }
}
