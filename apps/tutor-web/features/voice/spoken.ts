// What the student has heard of the tutor so far, word by word, as it plays.
//
// The tutor's speech arrives several times faster than it is spoken, with its
// transcript alongside. The board uses what has actually been heard to draw a
// diagram piece by piece as the tutor talks about it (see teacher/gate.ts), so
// that what the student sees and what they hear stay together.

/** Where the tutor's speech has got to, for those who follow it. */
export interface Heard {
  /** The number of the turn now being spoken, counting from 1 (0 before the first). */
  turn: number;
  /** That turn's words the student has heard so far. */
  text: string;
  /** Whether speech is playing now. */
  playing: boolean;
  /** The turn the last board change belongs to: the speech that explains it. */
  toolTurn: number;
}

/** Something to follow the tutor's speech by. */
export interface SpeechFeed {
  get(): Heard;
  subscribe(listener: () => void): () => void;
}

const NONE: Heard = { turn: 0, text: "", playing: false, toolTurn: 0 };

/** A SpeechFeed that the voice hook keeps up to date. */
export class HeardFeed implements SpeechFeed {
  private now: Heard = NONE;
  private listeners = new Set<() => void>();

  get = (): Heard => this.now;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  set(next: Heard): void {
    const was = this.now;
    if (was.turn === next.turn && was.text === next.text && was.playing === next.playing && was.toolTurn === next.toolTurn) return;
    this.now = next;
    for (const listener of this.listeners) listener();
  }
}

/** A stretch of a turn's speech queued to play: from `startAt` (playback time) for `duration`, carrying `from` to `to` seconds of the turn. */
interface Played {
  startAt: number;
  duration: number;
  from: number;
  to: number;
}

/**
 * Works out how much of the current turn's transcript has been heard. The
 * transcript is matched to the speech by how much speech had arrived when each
 * piece of it came; playback time then says how far into that speech the
 * student is.
 */
export class SpeechClock {
  private turnNo = 0;
  private toolNo = 0;
  private text = "";
  private marks: { chars: number; seconds: number }[] = [];
  private played: Played[] = [];

  get turn(): number {
    return this.turnNo;
  }

  get toolTurn(): number {
    return this.toolNo;
  }

  /** The first speech of a new turn has arrived. */
  begin(): void {
    this.turnNo++;
    this.text = "";
    this.marks = [];
    this.played = [];
  }

  /**
   * A tool call has arrived. Tools come before speech, so unless this turn's
   * speech has begun already it belongs with the speech still to come.
   */
  toolCall(beforeSpeech: boolean): void {
    this.toolNo = beforeSpeech ? this.turnNo + 1 : this.turnNo;
  }

  /** The turn's transcript so far is `text`, and `seconds` of its speech had arrived by then. */
  said(text: string, seconds: number): void {
    this.text = text;
    this.marks.push({ chars: text.length, seconds });
  }

  /** Seconds `from` to `to` of the turn are queued to play at `startAt`, lasting `duration`. */
  queued(startAt: number, duration: number, from: number, to: number): void {
    if (to > from && duration > 0) this.played.push({ startAt, duration, from, to });
  }

  /** Nothing from `seconds` into the turn onwards will be heard. */
  cut(seconds: number): void {
    this.played = this.played.flatMap((p) => {
      if (p.to <= seconds) return [p];
      if (p.from >= seconds) return [];
      const share = (seconds - p.from) / (p.to - p.from);
      return [{ ...p, duration: p.duration * share, to: seconds }];
    });
  }

  /** Playback stopped at `now`: what had not been heard by then never will be. */
  stop(now: number): void {
    this.played = this.played.flatMap((p) => {
      if (p.startAt >= now) return [];
      if (p.startAt + p.duration <= now) return [p];
      const share = (now - p.startAt) / p.duration;
      return [{ ...p, duration: now - p.startAt, to: p.from + (p.to - p.from) * share }];
    });
  }

  /** How many seconds into the turn's speech the student has heard by `now`. */
  secondsAt(now: number): number {
    let heard = 0;
    for (const p of this.played) {
      if (now < p.startAt) continue;
      const share = Math.min(1, (now - p.startAt) / p.duration);
      heard = Math.max(heard, p.from + (p.to - p.from) * share);
    }
    return heard;
  }

  /** The turn's words the student has heard by `now`. */
  heardAt(now: number): string {
    const seconds = this.secondsAt(now);
    let chars = 0;
    for (const mark of this.marks) if (mark.seconds <= seconds + 1e-6) chars = Math.max(chars, mark.chars);
    return this.text.slice(0, Math.min(chars, this.text.length));
  }
}
