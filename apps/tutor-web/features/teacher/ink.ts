import type { Ink, Mark, Size } from "./plan";
import { lengthOf, seeded, type Vec } from "./sketch";

// What the board's pen leaves behind, worked out before anything is shown:
// the colour of each ink, how thick a stroke is and how big writing is, and the
// paths a stroke or an arrow takes, as far as the pen has got with them.

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Each ink as the pen draws it, and as the light wash that fills a shape drawn in it. */
export const INK_COLOR: Record<Ink, { solid: string; wash: string }> = {
  black: { solid: "#1f2340", wash: "#e9eaf0" },
  grey: { solid: "#6b7085", wash: "#eceef0" },
  violet: { solid: "#ae3ec9", wash: "#f3e4f7" },
  indigo: { solid: "#4b2bb3", wash: "#e6e1f6" },
  blue: { solid: "#4465e9", wash: "#e1e6fa" },
  "light-blue": { solid: "#4ba1f1", wash: "#ddedfa" },
  green: { solid: "#099268", wash: "#dbefe8" },
  // A darker yellow than a highlighter, so that a ray or a label drawn in it still shows on the paper.
  yellow: { solid: "#d4a000", wash: "#fbf1cc" },
  orange: { solid: "#e16919", wash: "#fae6d8" },
  red: { solid: "#e03131", wash: "#f8e0e0" },
  "light-red": { solid: "#f87777", wash: "#f8e0e0" },
};

/** How thick the pen draws at each size. */
export const STROKE_PX: Record<Size, number> = { s: 2.5, m: 3.5, l: 5.5, xl: 9 };
/** How big writing is at each size, and the height of its lines as a share of that. */
export const FONT_PX: Record<Size, number> = { s: 18, m: 24, l: 36, xl: 44 };
export const LINE_HEIGHT = 1.35;

const round = (v: number) => Math.round(v * 10) / 10;
const lerp = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** The part of a path the pen has drawn when it is `t` of the way along it (0 to 1), ending where the pen is. */
export function drawnPart(points: Vec[], t: number): Vec[] {
  if (points.length < 2 || t >= 1) return points;
  if (t <= 0) return points.slice(0, 1);
  const want = lengthOf(points) * t;
  const out: Vec[] = [points[0]];
  let run = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (run + d >= want) {
      out.push(lerp(a, b, d ? (want - run) / d : 0));
      return out;
    }
    run += d;
    out.push(b);
  }
  return out;
}

/** An SVG path through `points` that curves smoothly between them, as a pen does, and ends on the last. */
export function smoothPath(points: Vec[], closed = false): string {
  if (!points.length) return "";
  const [first] = points;
  // A single point is still a dot of ink.
  if (points.length === 1) return `M${round(first.x)} ${round(first.y)} l0.01 0`;
  let d = `M${round(first.x)} ${round(first.y)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const mid = lerp(p, points[i + 1], 0.5);
    d += ` Q${round(p.x)} ${round(p.y)} ${round(mid.x)} ${round(mid.y)}`;
  }
  const last = points[points.length - 1];
  d += ` L${round(last.x)} ${round(last.y)}`;
  return closed ? `${d} Z` : d;
}

/**
 * The line of an arrow from `from` to `to`, as points a few units apart. With
 * `bend` it bows out to one side, its middle that far from the straight line
 * (to the right of the way it goes for a positive bend, as seen on the board,
 * which is y down); without, it still bows a hair, as a hand does.
 */
export function arrowLine(from: Vec, to: Vec, bend = 0, seed = ""): Vec[] {
  const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const ux = (to.x - from.x) / len;
  const uy = (to.y - from.y) / len;
  const sag = bend || (seeded(seed)() - 0.5) * 0.03 * len;
  // A curve through the middle point, `sag` out from the line between the ends.
  const control = { x: (from.x + to.x) / 2 - uy * sag * 2, y: (from.y + to.y) / 2 + ux * sag * 2 };
  const steps = Math.max(6, Math.min(40, Math.ceil(len / 9)));
  const out: Vec[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = lerp(from, control, t);
    const b = lerp(control, to, t);
    out.push(lerp(a, b, t));
  }
  return out;
}

/** A path of straight lines through `points`, for the sharp turn at an arrow's tip. */
export function straightPath(points: Vec[]): string {
  return points.map((p, i) => `${i ? "L" : "M"}${round(p.x)} ${round(p.y)}`).join(" ");
}

/**
 * What of an arrow is drawn when the pen is `t` of the way through it (0 to 1):
 * the line first, slowing as it arrives, then the head in one stroke; and where
 * the pen is.
 */
export function arrowDrawn(line: Vec[], head: Vec[], t: number): { line: Vec[]; head: Vec[]; tip: Vec } {
  const split = head.length ? 0.8 : 1;
  const a = Math.min(1, Math.max(0, t) / split);
  const shaft = drawnPart(line, 1 - (1 - a) * (1 - a));
  if (!head.length || t <= split) return { line: shaft, head: [], tip: shaft[shaft.length - 1] };
  const part = drawnPart(head, (t - split) / (1 - split));
  return { line, head: part, tip: part[part.length - 1] };
}

/** The two strokes of an arrow's head at the end of `line`: one barb, the tip, and the other barb. */
export function arrowHead(line: Vec[], thick: number = STROKE_PX.m): Vec[] {
  const tip = line[line.length - 1];
  // The way the line is going as it arrives, from a little way back so a wobble at the very end does not turn the head.
  const back = line[Math.max(0, line.length - 3)];
  const len = Math.hypot(tip.x - back.x, tip.y - back.y) || 1;
  const dx = (tip.x - back.x) / len;
  const dy = (tip.y - back.y) / len;
  const size = Math.min(10 + thick * 2.2, lengthOf(line) * 0.4);
  const barb = (turn: number) => {
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    return { x: tip.x - size * (dx * c - dy * s), y: tip.y - size * (dx * s + dy * c) };
  };
  return [barb(0.48), tip, barb(-0.48)];
}

/** The smallest box round `points`, widened by `pad` on every side. */
export function boxAround(points: Vec[], pad = 0): Box {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const p of points) {
    left = Math.min(left, p.x);
    right = Math.max(right, p.x);
    top = Math.min(top, p.y);
    bottom = Math.max(bottom, p.y);
  }
  if (left > right) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: left - pad, y: top - pad, w: right - left + 2 * pad, h: bottom - top + 2 * pad };
}

/**
 * Where a mark has ink, relative to its block: `size` is how big its writing
 * comes out (writing can be narrower than the width it wraps in).
 */
export function markBox(mark: Mark, size?: { w: number; h: number }): Box {
  switch (mark.type) {
    case "write": {
      const w = Math.min(mark.w, size?.w ?? mark.w);
      const h = size?.h ?? FONT_PX[mark.size] * LINE_HEIGHT * (mark.scale ?? 1);
      return { x: mark.align === "middle" ? mark.x + (mark.w - w) / 2 : mark.x, y: mark.y, w, h };
    }
    case "stroke": {
      const b = boxAround(mark.points, STROKE_PX[mark.thick ?? "m"]);
      return { ...b, x: b.x + mark.x, y: b.y + mark.y };
    }
    case "arrow": {
      const line = arrowLine(mark.from, mark.to, mark.bend, mark.key);
      const b = boxAround(mark.head ? [...line, ...arrowHead(line)] : line, STROKE_PX.m);
      return { ...b, x: b.x + mark.x, y: b.y + mark.y };
    }
    case "widget":
      return { x: mark.x, y: mark.y, w: mark.w, h: mark.h };
  }
}
