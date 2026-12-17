import { markBox, type Box } from "./ink";
import type { Mark } from "./plan";
import type { Vec } from "./sketch";

// What is on the board: every mark the pen has made or is making, in the block
// it belongs to. A block sits where the board's layout puts it, and its marks
// go with it when it moves. How far the pen has got with a mark changes many
// times a second while it is drawn, so that is told only to the mark itself;
// everything else (a mark made, moved or rubbed out) is told to the whole board.

export interface Item {
  id: string;
  /** The block the mark belongs to (see `place`). */
  group: string;
  mark: Mark;
  /** How big its writing comes out, for writing. */
  size?: { w: number; h: number };
  /** Being rubbed out. */
  leaving?: boolean;
}

export interface Group {
  key: string;
  origin: Vec;
  items: Item[];
}

type Listener = () => void;

export class MarkStore {
  private groups = new Map<string, Vec>();
  private items = new Map<string, Item>();
  private drawn = new Map<string, number>();
  private listeners = new Set<Listener>();
  private drawnListeners = new Map<string, Set<(t: number) => void>>();
  private elements = new Map<string, HTMLElement>();
  private waiting = new Map<string, () => void>();
  private snap: Group[] | null = null;

  /** Every block with its marks, in the order they were made: the same list until something changes. */
  readonly snapshot = (): Group[] => {
    if (this.snap) return this.snap;
    const byGroup = new Map<string, Item[]>();
    for (const key of this.groups.keys()) byGroup.set(key, []);
    for (const item of this.items.values()) byGroup.get(item.group)?.push(item);
    this.snap = [...byGroup].filter(([, items]) => items.length).map(([key, items]) => ({ key, origin: this.groups.get(key)!, items }));
    return this.snap;
  };

  readonly subscribe = (fn: Listener) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  private changed() {
    this.snap = null;
    for (const fn of this.listeners) fn();
  }

  /** Puts block `key` with its top-left corner at `origin`, or moves it there. */
  place(key: string, origin: Vec) {
    const was = this.groups.get(key);
    if (was && Math.abs(was.x - origin.x) < 0.5 && Math.abs(was.y - origin.y) < 0.5) return;
    this.groups.set(key, { ...origin });
    this.changed();
  }

  originOf(key: string): Vec {
    return this.groups.get(key) ?? { x: 0, y: 0 };
  }

  has(id: string) {
    return this.items.has(id);
  }

  get(id: string) {
    return this.items.get(id);
  }

  /** Begins a mark, with the pen not yet started on it. */
  add(item: Item) {
    this.items.set(item.id, item);
    this.drawn.set(item.id, 0);
    this.changed();
  }

  /**
   * Gives mark `id` a new shape where it is, as far drawn as it was (the board
   * laid out again at a new width): or, for a mark not there before, puts it
   * up already drawn.
   */
  redo(item: Item) {
    const had = this.items.has(item.id);
    this.items.set(item.id, item);
    if (!had) this.drawn.set(item.id, 1);
    this.changed();
  }

  /** Moves a mark within its block. */
  moveMark(id: string, x: number, y: number) {
    const item = this.items.get(id);
    if (!item || (Math.abs(item.mark.x - x) < 0.5 && Math.abs(item.mark.y - y) < 0.5)) return;
    this.items.set(id, { ...item, mark: { ...item.mark, x, y } });
    this.changed();
  }

  /** Starts rubbing out `ids`. */
  leave(ids: string[]) {
    let any = false;
    for (const id of ids) {
      const item = this.items.get(id);
      if (!item || item.leaving) continue;
      this.items.set(id, { ...item, leaving: true });
      any = true;
    }
    if (any) this.changed();
  }

  remove(ids: string[]) {
    let any = false;
    for (const id of ids) {
      if (!this.items.delete(id)) continue;
      this.drawn.delete(id);
      this.elements.delete(id);
      any = true;
    }
    if (!any) return;
    // A block with nothing left in it goes too.
    const used = new Set([...this.items.values()].map((i) => i.group));
    for (const key of this.groups.keys()) if (!used.has(key)) this.groups.delete(key);
    this.changed();
  }

  /** How far the pen has got with a mark, from 0 to 1. */
  drawnOf(id: string): number {
    return this.drawn.get(id) ?? 1;
  }

  setDrawn(id: string, t: number) {
    if (!this.items.has(id)) return;
    this.drawn.set(id, t);
    for (const fn of this.drawnListeners.get(id) ?? []) fn(t);
  }

  onDrawn(id: string, fn: (t: number) => void) {
    let set = this.drawnListeners.get(id);
    if (!set) this.drawnListeners.set(id, (set = new Set()));
    set.add(fn);
    return () => {
      set.delete(fn);
      if (!set.size) this.drawnListeners.delete(id);
    };
  }

  /** The page element a mark is drawn in, once it is on the page. */
  elementOf(id: string): HTMLElement | undefined {
    return this.elements.get(id);
  }

  setElement(id: string, el: HTMLElement | null) {
    if (el) {
      this.elements.set(id, el);
      this.waiting.get(id)?.();
      this.waiting.delete(id);
    } else this.elements.delete(id);
  }

  /** Waits for a mark to be on the page, for no more than `ms`. */
  mounted(id: string, ms = 250): Promise<void> {
    if (this.elements.has(id)) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        resolve();
      }, ms);
      this.waiting.set(id, done);
    });
  }

  /** Where a mark has ink, on the board. */
  boxOf(id: string): Box | null {
    const item = this.items.get(id);
    if (!item) return null;
    const o = this.originOf(item.group);
    const b = markBox(item.mark, item.size);
    return { ...b, x: b.x + o.x, y: b.y + o.y };
  }

  /** How far down the board the writing reaches, or `fallback` on an empty board. */
  bottom(fallback: number): number {
    let bottom = -Infinity;
    for (const item of this.items.values()) {
      if (item.leaving) continue;
      const b = this.boxOf(item.id)!;
      bottom = Math.max(bottom, b.y + b.h);
    }
    return bottom === -Infinity ? fallback : bottom;
  }
}
