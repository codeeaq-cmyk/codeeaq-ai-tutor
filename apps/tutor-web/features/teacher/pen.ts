import { endOf } from "@/features/board/writing";
import { arrowDrawn, arrowHead, arrowLine, drawnPart, FONT_PX, LINE_HEIGHT, markBox, STROKE_PX, type Box } from "./ink";
import type { MarkStore } from "./marks";
import type { Mark } from "./plan";
import { piecesOf } from "./rich";
import { lengthOf, type Vec } from "./sketch";

// The tutor's pen on the board. Marks are made one after another, at the pace
// of a hand: words written a piece at a time, strokes drawn along their path,
// arrows run out from their tail and finished with a flick for the head. The
// tutor's pen, with their name, follows the tip as it goes. It stands still
// while the lesson is paused, and hurries when it has fallen behind what the
// tutor is saying.

export type { Box };

/** How fast a stroke is drawn and an arrow grows, in board units a millisecond. */
const STROKE_SPEED = 0.95;
const ARROW_SPEED = 0.75;
/** How long a mark takes to fade as it is rubbed out (see teacher.css). */
const ERASE_MS = 280;

export interface PenOptions {
  /** Called as each mark is begun, with where it will be on the board, so the board can keep it in view. */
  onMark?: (bounds: Box) => void;
  /** Called each time the tip of the pen moves, with where it is on the board. */
  onTip?: (at: Vec) => void;
}

/**
 * A job for the pen. `ms` is roughly how long it takes. A job in a `lane`
 * (the pieces of one drawing) is done in turn with the others in its lane, and
 * only once it is `ready`; until then the pen gets on with the jobs behind it.
 */
type Task = { run: () => Promise<void>; ms: number; lane?: string; ready?: () => boolean };

export interface JobOptions {
  /** Jobs in the same lane are done in the order they were given. */
  lane?: string;
  /** Whether the job may be done yet. A job that has to wait does not count towards how far behind the pen is. */
  ready?: () => boolean;
}

/** How often the pen looks again at jobs that are waiting to be ready. */
const READY_POLL_MS = 100;

export class Pen {
  private queue: Task[] = [];
  private busy = false;
  private paused = false;
  private disposed = true;
  private backlog = 0;
  private tip: Vec = { x: 0, y: 0 };
  private poll: ReturnType<typeof setTimeout> | null = null;
  /** How fast the tutor is speaking, as the student chose: the pen keeps pace with it. */
  private pace = 1;

  constructor(
    private store: MarkStore,
    private options: PenOptions = {},
  ) {}

  /** Starts on the marks waiting, if any. Call it from an effect. */
  start() {
    this.disposed = false;
    void this.next();
  }

  /** Stops the pen. The marks still waiting are kept, for if it starts again. */
  dispose() {
    this.disposed = true;
  }

  setPaused(paused: boolean) {
    this.paused = paused;
  }

  /** Writes and draws at `pace` times a hand's speed, to keep up with the tutor's voice at the speed chosen. */
  setPace(pace: number) {
    this.pace = pace > 0 ? pace : 1;
  }

  /** Whether the lesson is paused, and the pen with it. */
  get held(): boolean {
    return this.paused;
  }

  /** What to call as each mark is begun. */
  setOnMark(onMark: PenOptions["onMark"]) {
    this.options = { ...this.options, onMark };
  }

  /** What to call as the tip moves. */
  setOnTip(onTip: PenOptions["onTip"]) {
    this.options = { ...this.options, onTip };
  }

  /** Where the pen is now, on the board. */
  get at(): Vec {
    return this.tip;
  }

  /** Whether the pen still has marks to make. */
  get drawing(): boolean {
    return this.busy || this.queue.length > 0;
  }

  /**
   * Puts a job in line behind the marks already waiting; `ms` is roughly how
   * long it takes. A job that waits until it is `ready` (a later piece of a
   * drawing, waiting for the tutor to reach it: see gate.ts) lets the jobs
   * behind it go first, and is drawn on time, so the pen need not hurry for it.
   */
  enqueue(ms: number, job: () => Promise<void>, options: JobOptions = {}) {
    this.queue.push({ run: job, ms, ...options });
    if (!options.ready) this.backlog += ms;
    void this.next();
  }

  /** The first job that can be done now: not waiting to be ready, and not behind another in its lane. */
  private takeNext(): Task | undefined {
    const ahead = new Set<string>();
    for (let i = 0; i < this.queue.length; i++) {
      const task = this.queue[i];
      if (task.lane !== undefined) {
        if (ahead.has(task.lane)) continue;
        ahead.add(task.lane);
      }
      if (!task.ready || task.ready()) return this.queue.splice(i, 1)[0];
    }
    return undefined;
  }

  private async next() {
    if (this.busy || this.disposed) return;
    const task = this.takeNext();
    if (!task) {
      // Some jobs are waiting: look again in a moment.
      if (this.queue.length && !this.poll) {
        this.poll = setTimeout(() => {
          this.poll = null;
          void this.next();
        }, READY_POLL_MS);
      }
      return;
    }
    this.busy = true;
    try {
      await task.run();
    } catch (err) {
      console.warn("The pen could not make a mark:", err);
    }
    if (!task.ready) this.backlog = Math.max(0, this.backlog - task.ms);
    this.busy = false;
    void this.next();
  }

  /** How much faster than a hand the pen is going: at the tutor's pace, and up to three times that when it has a lot to catch up. */
  private get speed() {
    return this.pace * Math.min(3, 1 + this.backlog / 7000);
  }

  /** Calls `frame` with the time gone from 0 to 1 over `ms`, counting only time the lesson was not paused. */
  private animate(ms: number, frame: (t: number) => void): Promise<void> {
    return new Promise((resolve) => {
      let elapsed = 0;
      let last = performance.now();
      const tick = (now: number) => {
        if (this.disposed) return resolve();
        // A frame's time can be a little before the moment the animation began.
        const dt = Math.max(0, Math.min(100, now - last));
        last = Math.max(last, now);
        if (!this.paused) elapsed += dt * this.speed;
        const t = Math.max(0, Math.min(1, elapsed / Math.max(1, ms)));
        frame(t);
        if (t >= 1) resolve();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  private moveTip(p: Vec) {
    this.tip = p;
    this.options.onTip?.(p);
  }

  /** Where a point of mark `id` (relative to the mark) is on the board, wherever its block has moved to. */
  private onBoard(id: string, group: string, fallback: Mark, p: Vec): Vec {
    const o = this.store.originOf(group);
    const mark = this.store.get(id)?.mark ?? fallback;
    return { x: o.x + mark.x + p.x, y: o.y + mark.y + p.y };
  }

  /** How long a mark takes to make, before the pen hurries. */
  static timeOf(mark: Mark): number {
    switch (mark.type) {
      case "write":
        return endOf(piecesOf(mark.text)) + 120;
      case "stroke":
        return Math.min(1600, Math.max(160, lengthOf(mark.points) / STROKE_SPEED)) + 60;
      case "arrow":
        return Math.min(900, Math.max(220, Math.hypot(mark.to.x - mark.from.x, mark.to.y - mark.from.y) / ARROW_SPEED)) + 60;
      case "widget":
        return mark.widget.kind === "picture" ? 260 : 420;
    }
  }

  /**
   * Makes `mark` as mark `id` of block `group` on the board. `size` is how big
   * the mark's writing comes out.
   */
  async make(mark: Mark, id: string, group: string, size?: { w: number; h: number }): Promise<void> {
    this.store.add({ id, group, mark, size });
    const o = this.store.originOf(group);
    const b = markBox(mark, size);
    this.options.onMark?.({ ...b, x: b.x + o.x, y: b.y + o.y });
    switch (mark.type) {
      case "write":
        await this.write(mark, id, group);
        break;
      case "stroke":
        await this.stroke(mark, id, group);
        break;
      case "arrow":
        await this.arrow(mark, id, group);
        break;
      case "widget":
        await this.widget(mark, id, group);
        break;
    }
    this.store.setDrawn(id, 1);
  }

  private async write(mark: Extract<Mark, { type: "write" }>, id: string, group: string) {
    const pieces = piecesOf(mark.text);
    const total = Math.max(1, endOf(pieces));
    const scale = mark.scale ?? 1;
    // The pen goes to the words themselves, so it waits for them to be on the page.
    await this.store.mounted(id);
    await this.animate(total, (t) => {
      this.store.setDrawn(id, t);
      const now = t * total;
      let at = -1;
      for (let i = 0; i < pieces.length; i++) if (pieces[i].kind !== "space" && pieces[i].start <= now) at = i;
      const span = at >= 0 ? (this.store.elementOf(id)?.children[at] as HTMLElement | undefined) : undefined;
      if (!span) {
        this.moveTip(this.onBoard(id, group, mark, { x: 0, y: FONT_PX[mark.size] * LINE_HEIGHT * 0.8 * scale }));
        return;
      }
      // Part way along the word being written, at the foot of its letters.
      const p = pieces[at];
      const along = Math.min(1, Math.max(0, (now - p.start) / Math.max(1, p.dur)));
      this.moveTip(this.onBoard(id, group, mark, { x: (span.offsetLeft + span.offsetWidth * along) * scale, y: (span.offsetTop + span.offsetHeight * 0.8) * scale }));
    });
  }

  private async stroke(mark: Extract<Mark, { type: "stroke" }>, id: string, group: string) {
    const points = mark.points.length ? mark.points : [{ x: 0, y: 0 }];
    await this.animate(Pen.timeOf(mark) - 60, (t) => {
      this.store.setDrawn(id, t);
      const part = drawnPart(points, t);
      this.moveTip(this.onBoard(id, group, mark, part[part.length - 1]));
    });
  }

  private async arrow(mark: Extract<Mark, { type: "arrow" }>, id: string, group: string) {
    const line = arrowLine(mark.from, mark.to, mark.bend, mark.key);
    const head = mark.head ? arrowHead(line, STROKE_PX.m) : [];
    await this.animate(Pen.timeOf(mark) - 60, (t) => {
      this.store.setDrawn(id, t);
      this.moveTip(this.onBoard(id, group, mark, arrowDrawn(line, head, t).tip));
    });
  }

  private async widget(mark: Extract<Mark, { type: "widget" }>, id: string, group: string) {
    await this.animate(Pen.timeOf(mark), (t) => {
      this.store.setDrawn(id, t);
      // The pen sweeps across what comes up, as if drawing it.
      this.moveTip(this.onBoard(id, group, mark, { x: mark.w * t, y: mark.h * (0.5 + 0.3 * Math.sin(t * Math.PI * 3)) }));
    });
  }

  /** Rubs out `ids`: they fade, then are gone. */
  async erase(ids: string[]) {
    const here = ids.filter((id) => this.store.has(id));
    if (!here.length) return;
    this.store.leave(here);
    await new Promise((resolve) => setTimeout(resolve, ERASE_MS));
    this.store.remove(here);
  }
}

/** The id of a mark of a block, unique to that version of the block. */
export const markId = (page: number, block: string, born: number, key: string) => `p${page}-${block}-${born}-${key}`;
