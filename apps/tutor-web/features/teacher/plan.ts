// How a block goes on the board: the marks a teacher makes for it, in the
// order they are made, each placed relative to the block's top-left corner.
// A mark is a line of writing, a stroke of the pen, an arrow, or something the
// app draws in one go (a formula, a table, a graph, a picture). The board lays
// the blocks out with the size worked out here, before any of it is drawn, so
// nothing has to move while the pen is writing.
//
// Every mark has a key that names it within its block. When a block is sent
// again (notes with a line added, a diagram built up a step at a time), marks
// that are just as they were stay on the board, and only new ones are drawn.

import type { BoardBlock, BoardColor, CalloutTone, DiagramShape, FlowStep, Panel, PictureLabel, SimName } from "@codeeaq/shared-types";
import { DIAGRAM_HEIGHT, DIAGRAM_WIDTH } from "@codeeaq/shared-types";
import { band, span } from "../board/band";
import { simLayout } from "../sims/layout";
import { explorerLayout } from "../sims/explorers/layout";
import { box, diamond, dot, line, outline, oval, underline, type Vec } from "./sketch";

/** The pen colours of the board (see ink.ts). */
export type Ink = "black" | "grey" | "violet" | "indigo" | "blue" | "light-blue" | "green" | "yellow" | "orange" | "red" | "light-red";
/** Sizes of writing: 18, 24, 36 and 44 units high before line spacing. */
export type Size = "s" | "m" | "l" | "xl";

/** Things drawn in one go rather than stroke by stroke. */
export type Widget =
  | { kind: "math"; latex: string }
  | { kind: "table"; headers: string[]; rows: string[][] }
  | { kind: "graph"; block: Extract<BoardBlock, { kind: "graph" }> }
  | { kind: "number_line"; block: Extract<BoardBlock, { kind: "number_line" }> }
  | { kind: "picture"; picture: string }
  | { kind: "pie"; parts: number; shaded: number; color?: BoardColor }
  | { kind: "bar"; parts: number; shaded: number; color?: BoardColor }
  /** An explorer the student plays with. It finds its block, with the values the tutor last set, by its id. */
  | { kind: "sim"; id: string; sim: SimName }
  /** An explorer the tutor filled in, or an activity: found by its id, like an explorer. */
  | { kind: "explorer"; id: string };

export type Mark =
  /** Writing, word by word. `w` is the width it wraps at; with `align` "middle" its lines are centred in it. */
  | { type: "write"; key: string; x: number; y: number; w: number; text: string; size: Size; ink: Ink; bold?: boolean; align?: "start" | "middle"; scale?: number }
  /** A stroke of the pen along `points`. A closed stroke can be filled once it is drawn. */
  | { type: "stroke"; key: string; x: number; y: number; points: Vec[]; ink: Ink; thick?: Size; closed?: boolean; fill?: boolean; dashed?: boolean }
  /** An arrow from `from` to `to`, drawn from its tail. Without `head` it is a plain line. */
  | { type: "arrow"; key: string; x: number; y: number; from: Vec; to: Vec; ink: Ink; head?: boolean; bend?: number; dashed?: boolean }
  | { type: "widget"; key: string; x: number; y: number; w: number; h: number; widget: Widget };

export interface Sketch {
  w: number;
  h: number;
  marks: Mark[];
}

/** The part of a sketch that has ink on it: its writing as far as the words go, not the width they may wrap in. */
export function inkBox(sketch: Sketch, measure: Measure): { x: number; y: number; w: number; h: number } {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  const take = (x: number, y: number) => {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  };
  for (const m of sketch.marks) {
    if (m.type === "write") {
      const t = measure.text(m.text, m.size, m.w, { bold: m.bold, scale: m.scale });
      const x = m.align === "middle" ? m.x + (m.w - t.w) / 2 : m.x;
      take(x, m.y);
      take(x + t.w, m.y + t.h);
    } else if (m.type === "stroke") for (const p of m.points) take(m.x + p.x, m.y + p.y);
    else if (m.type === "arrow") for (const p of [m.from, m.to]) take(m.x + p.x, m.y + p.y);
    else {
      take(m.x, m.y);
      take(m.x + m.w, m.y + m.h);
    }
  }
  if (left > right) return { x: 0, y: 0, w: sketch.w, h: sketch.h };
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** Sizes the board can only know by laying text out in its own fonts. */
export interface Measure {
  /** The size of a line of board text (with $maths$ and ==marks==) written at `size`, wrapped at `maxWidth` if given. */
  text(text: string, size: Size, maxWidth: number | null, opts?: { bold?: boolean; scale?: number }): { w: number; h: number };
  /** The size a formula or table takes up. */
  widget(widget: Extract<Widget, { kind: "math" | "table" }>, maxWidth: number): { w: number; h: number };
}

export const INK: Record<BoardColor, Ink> = {
  accent: "violet",
  blue: "blue",
  green: "green",
  amber: "orange",
  red: "red",
  gray: "grey",
  violet: "violet",
  indigo: "indigo",
  yellow: "yellow",
  orange: "orange",
};

export const CALLOUT: Record<CalloutTone, { label: string; ink: Ink }> = {
  why: { label: "Why this matters", ink: "violet" },
  problem: { label: "The problem", ink: "red" },
  apply: { label: "Using it", ink: "green" },
  tip: { label: "Tip", ink: "blue" },
  remember: { label: "Remember", ink: "orange" },
  example: { label: "Example", ink: "green" },
  question: { label: "Your turn", ink: "violet" },
};

/** The colours panels take in turn when none is asked for. */
const PANEL_INKS: Ink[] = ["blue", "green", "orange", "red"];
export const LETTERS = ["A", "B", "C", "D"];

/** What is drawn stands in the middle of the page; what is written starts at its left edge. */
export const CENTRED_KINDS: ReadonlySet<BoardBlock["kind"]> = new Set(["table", "number_line", "graph", "diagram", "panels", "flow", "labelled", "chart", "sim", "formula_explorer", "graph_explorer", "process", "sentence", "sort", "order"]);

const LINE_GAP = 8;

/** The marks for `block`, laid out to be `width` wide at most. */
export function sketchBlock(block: BoardBlock, width: number, measure: Measure): Sketch {
  const seed = block.id;
  switch (block.kind) {
    case "heading": {
      const t = measure.text(block.text, "l", width, { bold: true });
      return {
        w: width,
        h: t.h + 16,
        marks: [
          { type: "write", key: "text", x: 0, y: 0, w: width, text: block.text, size: "l", ink: "black", bold: true },
          { type: "stroke", key: "under", x: 0, y: t.h + 6, points: underline(Math.max(80, t.w), seed), ink: "violet", thick: "m" },
        ],
      };
    }
    case "text": {
      const t = measure.text(block.text, "m", width);
      return { w: width, h: t.h, marks: [{ type: "write", key: "text", x: 0, y: 0, w: width, text: block.text, size: "m", ink: "black" }] };
    }
    case "notes":
      return lines(block.title, block.points, false, width, measure, seed);
    case "textbook":
      return textbook(block.points, width, measure, seed);
    case "list":
      return lines(block.title, block.items, block.ordered === true, width, measure, seed);
    case "callout":
      return callout(block.tone, block.text, width, measure, seed);
    case "choice":
      return choice(block.text, block.options, width, measure);
    case "math": {
      const size = measure.widget({ kind: "math", latex: block.latex }, width);
      const w = Math.min(width, size.w);
      return { w: width, h: size.h, marks: [{ type: "widget", key: "math", x: Math.max(0, (width - w) / 2), y: 0, w, h: size.h, widget: { kind: "math", latex: block.latex } }] };
    }
    case "table": {
      const widget = { kind: "table" as const, headers: block.headers, rows: block.rows };
      const size = measure.widget(widget, width);
      const w = Math.min(width, size.w);
      return { w, h: size.h, marks: [{ type: "widget", key: "table", x: 0, y: 0, w, h: size.h, widget }] };
    }
    case "graph": {
      const w = Math.min(width, 560);
      const h = (w * 260) / 400;
      return { w, h, marks: [{ type: "widget", key: "graph", x: 0, y: 0, w, h, widget: { kind: "graph", block } }] };
    }
    case "number_line": {
      const w = Math.min(width, 560);
      const h = (w * 70) / 400;
      return { w, h, marks: [{ type: "widget", key: "line", x: 0, y: 0, w, h, widget: { kind: "number_line", block } }] };
    }
    case "diagram":
      return diagram(block.shapes, block.caption, width, measure, seed);
    case "flow":
      return flow(block.steps, block.loop === true, block.caption, width, measure, seed);
    case "labelled":
      return labelled(block.picture, block.title, block.labels, width, measure, seed);
    case "panels":
      return panels(block.panels, width, measure, seed);
    case "chart":
      return chart(block, width, measure, seed);
    case "sim": {
      // Its marks never change when the tutor sets new values: the explorer moves to them itself.
      const { w, h } = simLayout(block.sim, width, Boolean(block.caption));
      return { w, h, marks: [{ type: "widget", key: "sim", x: 0, y: 0, w, h, widget: { kind: "sim", id: block.id, sim: block.sim } }] };
    }
    case "formula_explorer":
    case "graph_explorer":
    case "process":
    case "sentence":
    case "sort":
    case "order": {
      // Like an explorer, its marks never change when the tutor moves it on: it moves itself.
      const { w, h } = explorerLayout(block, width);
      return { w, h, marks: [{ type: "widget", key: "explorer", x: 0, y: 0, w, h, widget: { kind: "explorer", id: block.id } }] };
    }
  }
}

/** Notes or a list: an optional title, then a line at a time, each after a dot or its number. */
function lines(title: string | undefined, items: string[], ordered: boolean, width: number, measure: Measure, seed: string): Sketch {
  const marks: Mark[] = [];
  let y = 0;
  if (title) {
    const t = measure.text(title, "m", width, { bold: true });
    marks.push({ type: "write", key: "title", x: 0, y, w: width, text: title, size: "m", ink: "violet", bold: true });
    y += t.h + 6;
  }
  const indent = ordered ? 36 : 28;
  items.forEach((item, i) => {
    const t = measure.text(item, "m", width - indent);
    if (ordered) marks.push({ type: "write", key: `n${i}`, x: 0, y, w: indent, text: `${i + 1}.`, size: "m", ink: "violet" });
    else marks.push({ type: "stroke", key: `dot${i}`, x: 6, y: y + 13, points: dot(`${seed}:${i}`), ink: "violet", thick: "s", closed: true, fill: true });
    marks.push({ type: "write", key: `line${i}`, x: indent, y, w: width - indent, text: item, size: "m", ink: "black" });
    y += t.h + LINE_GAP;
  });
  return { w: width, h: Math.max(0, y - LINE_GAP), marks };
}

/**
 * The textbook's words, under the notes: under its label, each term in blue with its
 * definition beneath it, and a margin line down the left that grows with each one.
 */
function textbook(points: string[], width: number, measure: Measure, seed: string): Sketch {
  const marks: Mark[] = [];
  const indent = 22;
  const inner = width - indent;
  const label = "Textbook words";
  const l = measure.text(label, "s", inner, { bold: true });
  marks.push({ type: "write", key: "title", x: indent, y: 0, w: inner, text: label, size: "s", ink: "blue", bold: true });
  let y = l.h + 8;
  points.forEach((point, i) => {
    const top = y;
    // "Term: definition" is written as the term, then its definition under it.
    const split = point.match(/^([^:]{1,48}):\s*(.+)$/);
    const [term, meaning] = split ? [split[1].trim(), split[2].trim()] : [null, point];
    if (term) {
      const t = measure.text(term, "m", inner, { bold: true });
      marks.push({ type: "write", key: `term${i}`, x: indent, y, w: inner, text: term, size: "m", ink: "blue", bold: true });
      y += t.h + 2;
    }
    const m = measure.text(meaning, "m", inner);
    marks.push({ type: "write", key: `meaning${i}`, x: indent, y, w: inner, text: meaning, size: "m", ink: "black" });
    y += m.h;
    marks.push({ type: "stroke", key: `bar${i}`, x: 4, y: top + 2, points: line({ x: 0, y: 0 }, { x: 0, y: y - top - 4 }, `${seed}:${i}`), ink: "blue", thick: "m" });
    y += 14;
  });
  return { w: width, h: y - 14, marks };
}

/** A box of its own for something to remember, an example, a tip or a question. */
function callout(tone: CalloutTone, text: string, width: number, measure: Measure, seed: string): Sketch {
  const { label, ink } = CALLOUT[tone];
  const pad = 20;
  const l = measure.text(label, "s", null, { bold: true });
  const t = measure.text(text, "m", width - 2 * pad);
  const h = pad + l.h + 4 + t.h + pad;
  return {
    w: width,
    h,
    marks: [
      { type: "stroke", key: "box", x: 0, y: 0, points: box(width, h, seed, 14), ink, thick: "m", closed: true, fill: true },
      { type: "write", key: "label", x: pad, y: pad, w: width - 2 * pad, text: label, size: "s", ink, bold: true },
      { type: "write", key: "text", x: pad, y: pad + l.h + 4, w: width - 2 * pad, text, size: "m", ink: "black" },
    ],
  };
}

/** A question with its answers written under it, lettered. The student taps one off the board. */
function choice(text: string | undefined, options: string[], width: number, measure: Measure): Sketch {
  const marks: Mark[] = [];
  let y = 0;
  if (text) {
    const t = measure.text(text, "m", width, { bold: true });
    marks.push({ type: "write", key: "text", x: 0, y, w: width, text, size: "m", ink: "black", bold: true });
    y += t.h + 10;
  }
  options.forEach((option, i) => {
    const line = `${LETTERS[i]})  ${option}`;
    const t = measure.text(line, "m", width - 16);
    marks.push({ type: "write", key: `option${i}`, x: 16, y, w: width - 16, text: line, size: "m", ink: "blue" });
    y += t.h + 4;
  });
  return { w: width, h: Math.max(0, y - 4), marks };
}

// --- Drawn blocks -----------------------------------------------------------

/** Where an arrow between two boxes leaves or meets one: the point on its edge towards `toward`. */
function edgePoint(b: { x: number; y: number; w: number; h: number }, toward: Vec, gap = 6, outline: "box" | "oval" | "diamond" = "box"): Vec {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const dx = toward.x - cx;
  const dy = toward.y - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  // How far along the line to the other box its outline (and the gap beyond it) is.
  const rx = Math.abs(dx) / (b.w / 2 + gap);
  const ry = Math.abs(dy) / (b.h / 2 + gap);
  const s = 1 / (outline === "oval" ? Math.hypot(rx, ry) : outline === "diamond" ? rx + ry : Math.max(rx, ry));
  return { x: cx + dx * s, y: cy + dy * s };
}

/** A labelled drawing on a narrow board: a row of labels above the thing in the middle and a row below, joined to it by arrows. */
function labelledStacked(
  picture: string | undefined,
  title: string | undefined,
  above: { l: PictureLabel; i: number }[],
  below: { l: PictureLabel; i: number }[],
  width: number,
  measure: Measure,
  seed: string,
): Sketch {
  const marks: Mark[] = [];
  const gap = 16;
  const arrowLen = 54;
  const pic = 34;
  const centerW = Math.min(200, width * 0.5);
  const row = (list: typeof above) => {
    const cellW = list.length ? (width - (list.length - 1) * gap) / list.length : 0;
    const size: Size = cellW < 150 ? "s" : "m";
    return list.map(({ l, i }, k) => {
      const t = measure.text(l.text, size, cellW);
      return { l, i, x: k * (cellW + gap), w: cellW, size, t, h: (l.picture ? pic + 4 : 0) + t.h };
    });
  };
  const top = row(above);
  const bottom = row(below);
  const topH = top.length ? Math.max(...top.map((c) => c.h)) : 0;
  const ringPad = 16;
  const center = boxContent("c", { picture, title: title ?? "" }, 0, 0, centerW, measure, { pictureSize: 64 });
  const cy = (top.length ? topH + arrowLen : 0) + ringPad;
  const cx = (width - centerW) / 2;
  const core = { x: cx - ringPad, y: cy - ringPad, w: centerW + 2 * ringPad, h: center.h + 2 * ringPad };
  const bottomY = core.y + core.h + (bottom.length ? arrowLen : 0);
  const bottomH = bottom.length ? Math.max(...bottom.map((c) => c.h)) : 0;

  marks.push(...boxContent("c", { picture, title: title ?? "" }, cx, cy, centerW, measure, { pictureSize: 64 }).marks.filter((m) => m.type !== "write" || m.text));
  marks.push({ type: "stroke", key: "ring", x: core.x, y: core.y, points: oval(core.w, core.h, seed), ink: "violet", thick: "m" });

  const place = (cells: ReturnType<typeof row>, y0: number, rowH: number, isTop: boolean) => {
    for (const c of cells) {
      const y = isTop ? y0 + rowH - c.h : y0;
      if (c.l.picture) marks.push({ type: "widget", key: `pic${c.i}`, x: c.x + (c.w - pic) / 2, y, w: pic, h: pic, widget: { kind: "picture", picture: c.l.picture } });
      marks.push({ type: "write", key: `label${c.i}`, x: c.x, y: y + (c.l.picture ? pic + 4 : 0), w: c.w, text: c.l.text, size: c.size, ink: "black", align: "middle" });
      const near = { x: c.x + c.w / 2, y: isTop ? y0 + rowH + 6 : y0 - 6 };
      const far = edgePoint(core, near, 4, "oval");
      const [from, to] = c.l.arrow === "out" ? [far, near] : c.l.arrow === "in" ? [near, far] : isTop ? [near, far] : [far, near];
      marks.push({ type: "arrow", key: `arrow${c.i}`, x: 0, y: 0, from, to, ink: "violet", head: c.l.arrow !== "none" });
    }
  };
  place(top, 0, topH, true);
  place(bottom, bottomY, bottomH, false);
  return { w: width, h: bottomY + bottomH, marks };
}

/** How much of a chart box's width and height its words can use, for the shape it is drawn in. */
const ROOM: Record<string, { w: number; h: number }> = {
  diamond: { w: 0.62, h: 0.66 },
  circle: { w: 0.72, h: 0.78 },
  round: { w: 0.8, h: 0.74 },
};
const roomOf = (shape?: string) => ROOM[shape ?? ""] ?? { w: 1, h: 1 };
const outlineOf = (shape?: string) => (shape === "diamond" ? "diamond" : shape === "circle" || shape === "round" ? "oval" : "box");

/** What goes inside a box: a picture, a name and a note under it, centred and stacked. */
function boxContent(
  key: string,
  parts: { picture?: string; title: string; text?: string },
  x: number,
  y: number,
  w: number,
  measure: Measure,
  opts: { titleSize?: Size; pictureSize?: number } = {},
): { marks: Mark[]; h: number } {
  const marks: Mark[] = [];
  const size = opts.titleSize ?? "m";
  const pic = opts.pictureSize ?? 44;
  let top = y;
  if (parts.picture) {
    marks.push({ type: "widget", key: `${key}pic`, x: x + (w - pic) / 2, y: top, w: pic, h: pic, widget: { kind: "picture", picture: parts.picture } });
    top += pic + 4;
  }
  const t = measure.text(parts.title, size, w, { bold: true });
  marks.push({ type: "write", key: `${key}name`, x, y: top, w, text: parts.title, size, ink: "black", bold: true, align: "middle" });
  top += t.h;
  if (parts.text) {
    const n = measure.text(parts.text, "s", w);
    marks.push({ type: "write", key: `${key}note`, x, y: top + 2, w, text: parts.text, size: "s", ink: "grey", align: "middle" });
    top += n.h + 2;
  }
  return { marks, h: top - y };
}

/** A process or a cycle: steps in boxes joined by arrows, across the board if they fit, else down it. */
function flow(steps: FlowStep[], loop: boolean, caption: string | undefined, width: number, measure: Measure, seed: string): Sketch {
  const n = steps.length;
  const pad = 14;
  const thens = steps.map((s, i) => (i < n - 1 || loop ? s.then : undefined));
  const thenWidth = Math.max(0, ...thens.map((t) => (t ? measure.text(t, "s", 150).w : 0)));
  const gap = Math.min(170, Math.max(64, thenWidth + 20));
  const across = width >= n * 150 + (n - 1) * gap;
  const boxW = across ? Math.min(240, (width - (n - 1) * gap) / n) : Math.min(width - 150, 360);
  const contents = steps.map((s) => boxContent("", { picture: s.picture, title: s.label, text: s.note }, 0, 0, boxW - 2 * pad, measure, { pictureSize: 40 }));
  const marks: Mark[] = [];
  const boxes: { x: number; y: number; w: number; h: number }[] = [];

  if (across) {
    const boxH = Math.max(...contents.map((c) => c.h)) + 2 * pad;
    const top = thens.some(Boolean) ? 34 : 0;
    steps.forEach((_, i) => boxes.push({ x: i * (boxW + gap), y: top, w: boxW, h: boxH }));
  } else {
    // Down the board, with room on the left for the arrow back round a cycle.
    const left = loop ? 56 : 0;
    let y = 0;
    steps.forEach((_, i) => {
      const h = contents[i].h + 2 * pad;
      boxes.push({ x: left, y, w: boxW, h });
      const then = thens[i];
      const thenH = then ? measure.text(then, "s", width - left - boxW / 2 - 24).h : 0;
      y += h + Math.max(58, thenH + 24);
    });
  }

  steps.forEach((step, i) => {
    const b = boxes[i];
    marks.push({ type: "stroke", key: `box${i}`, x: b.x, y: b.y, points: box(b.w, b.h, `${seed}:${i}`), ink: "black", thick: "m" });
    const c = boxContent(`s${i}`, { picture: step.picture, title: step.label, text: step.note }, b.x + pad, b.y + pad + (b.h - 2 * pad - contents[i].h) / 2, b.w - 2 * pad, measure, { pictureSize: 40 });
    marks.push(...c.marks);
    if (i === n - 1) return;
    const next = boxes[i + 1];
    const from = across ? { x: b.x + b.w + 8, y: b.y + b.h / 2 } : { x: b.x + b.w / 2, y: b.y + b.h + 8 };
    const to = across ? { x: next.x - 8, y: next.y + next.h / 2 } : { x: next.x + next.w / 2, y: next.y - 8 };
    marks.push({ type: "arrow", key: `arrow${i}`, x: 0, y: 0, from, to, ink: "violet", head: true });
    const then = thens[i];
    if (then) {
      if (across) marks.push({ type: "write", key: `then${i}`, x: from.x - 6, y: 0, w: to.x - from.x + 12, text: then, size: "s", ink: "violet", align: "middle" });
      else marks.push({ type: "write", key: `then${i}`, x: from.x + 16, y: (from.y + to.y) / 2 - 12, w: width - from.x - 20, text: then, size: "s", ink: "violet" });
    }
  });

  let h = Math.max(...boxes.map((b) => b.y + b.h));
  if (loop && n > 1) {
    const first = boxes[0];
    const last = boxes[n - 1];
    if (across) {
      const y = last.y + last.h + 8;
      marks.push({ type: "arrow", key: "back", x: 0, y: 0, from: { x: last.x + last.w / 2, y }, to: { x: first.x + first.w / 2, y }, ink: "violet", head: true, bend: -Math.min(70, 26 + n * 8) });
      h += 70;
      const then = thens[n - 1];
      if (then) {
        marks.push({ type: "write", key: "thenback", x: 0, y: h - 6, w: Math.max(...boxes.map((b) => b.x + b.w)), text: then, size: "s", ink: "violet", align: "middle" });
        h += measure.text(then, "s", width).h;
      }
    } else {
      // Out of the last box's side and round, through the room kept on the left, into the first.
      const x = first.x - 6;
      marks.push({ type: "arrow", key: "back", x: 0, y: 0, from: { x, y: last.y + last.h / 2 }, to: { x, y: first.y + first.h / 2 }, ink: "violet", head: true, bend: -Math.min(44, x - 4) });
    }
  }
  const w = Math.max(...boxes.map((b) => b.x + b.w));
  return withCaption({ w, h, marks }, caption, width, measure);
}

/** One thing in the middle, ringed, with what goes into it, comes out of it or belongs to it either side. */
function labelled(picture: string | undefined, title: string | undefined, labels: PictureLabel[], width: number, measure: Measure, seed: string): Sketch {
  const marks: Mark[] = [];
  const centerW = labels.length ? Math.min(190, width * 0.34) : Math.min(260, width);
  const center = boxContent("c", { picture, title: title ?? "" }, 0, 0, centerW, measure, { pictureSize: 76 });
  if (!labels.length) {
    const x = (width - centerW) / 2;
    const c = boxContent("c", { picture, title: title ?? "" }, x, 0, centerW, measure, { pictureSize: 76 });
    return { w: width, h: c.h, marks: c.marks.filter((m) => m.type !== "write" || m.text) };
  }
  const arrowLen = Math.min(80, width * 0.1);
  const sideW = (width - centerW - 2 * arrowLen - 40) / 2;
  const left = labels.map((l, i) => ({ l, i })).filter(({ l }) => l.side === "left");
  const right = labels.map((l, i) => ({ l, i })).filter(({ l }) => l.side === "right");
  // Too narrow for words beside it (a phone): what goes in is written above it, and what comes out below.
  if (sideW - 42 < 130) return labelledStacked(picture, title, left, right, width, measure, seed);
  const sized = (list: typeof left) =>
    list.map(({ l, i }) => {
      const pic = l.picture ? 34 : 0;
      const t = measure.text(l.text, "m", sideW - (pic ? pic + 8 : 0));
      return { l, i, pic, h: Math.max(t.h, pic) };
    });
  const L = sized(left);
  const R = sized(right);
  const stack = (list: ReturnType<typeof sized>) => list.reduce((total, s) => total + s.h, 0) + Math.max(0, list.length - 1) * 22;
  const h = Math.max(center.h + 40, stack(L), stack(R));
  const cx = sideW + 20 + arrowLen;
  const cy = (h - center.h) / 2;
  const ringPad = 18;
  const core = { x: cx - ringPad, y: cy - ringPad, w: centerW + 2 * ringPad, h: center.h + 2 * ringPad };

  marks.push(...boxContent("c", { picture, title: title ?? "" }, cx, cy, centerW, measure, { pictureSize: 76 }).marks.filter((m) => m.type !== "write" || m.text));
  marks.push({ type: "stroke", key: "ring", x: core.x, y: core.y, points: oval(core.w, core.h, seed), ink: "violet", thick: "m" });

  const place = (list: ReturnType<typeof sized>, side: "left" | "right") => {
    let y = (h - stack(list)) / 2;
    for (const { l, i, pic, h: lh } of list) {
      const x0 = side === "left" ? 0 : cx + centerW + arrowLen + 20;
      const textX = side === "left" ? x0 : x0 + (pic ? pic + 8 : 0);
      const textW = sideW - (pic ? pic + 8 : 0);
      if (pic) marks.push({ type: "widget", key: `pic${i}`, x: side === "left" ? x0 + textW + 8 : x0, y: y + (lh - pic) / 2, w: pic, h: pic, widget: { kind: "picture", picture: l.picture! } });
      marks.push({ type: "write", key: `label${i}`, x: textX, y: y + (lh - measure.text(l.text, "m", textW).h) / 2, w: textW, text: l.text, size: "m", ink: "black", align: side === "left" ? "middle" : "start" });
      const near = { x: side === "left" ? sideW + 8 : x0 - 8, y: y + lh / 2 };
      const far = edgePoint(core, near, 4, "oval");
      const [from, to] = l.arrow === "out" ? [far, near] : [near, far];
      marks.push({ type: "arrow", key: `arrow${i}`, x: 0, y: 0, from, to, ink: "violet", head: l.arrow !== "none" });
      y += lh + 22;
    }
  };
  place(L, "left");
  place(R, "right");
  return { w: width, h, marks };
}

/** Two to four kinds, cases or examples side by side, each in its own coloured box. */
function panels(list: Panel[], width: number, measure: Measure, seed: string): Sketch {
  const n = list.length;
  const gap = 22;
  const cols = width >= n * 170 + (n - 1) * gap ? n : Math.min(2, n);
  const w = (width - (cols - 1) * gap) / cols;
  const pad = 14;
  const contents = list.map((p) => boxContent("", { picture: p.picture, title: p.title, text: p.text }, 0, 0, w - 2 * pad, measure));
  const marks: Mark[] = [];
  let y = 0;
  for (let row = 0; row * cols < n; row++) {
    const items = list.slice(row * cols, row * cols + cols);
    const rowH = Math.max(...items.map((_, k) => contents[row * cols + k].h)) + 2 * pad;
    items.forEach((p, k) => {
      const i = row * cols + k;
      const x = k * (w + gap);
      const ink = p.color ? INK[p.color] : PANEL_INKS[i % PANEL_INKS.length];
      marks.push({ type: "stroke", key: `box${i}`, x, y, points: box(w, rowH, `${seed}:${i}`, 16), ink, thick: "m", closed: true, fill: true });
      marks.push(...boxContent(`p${i}`, { picture: p.picture, title: p.title, text: p.text }, x + pad, y + pad, w - 2 * pad, measure).marks);
    });
    y += rowH + gap;
  }
  return { w: width, h: y - gap, marks };
}

/** A drawing on the model's 400-wide canvas, scaled to the board and cut to the part with something on it. */
/** No drawing is drawn taller than this, however small it was laid out. */
const MOST_HIGH = 2 * DIAGRAM_HEIGHT;

function diagram(shapes: DiagramShape[], caption: string | undefined, width: number, measure: Measure, seed: string): Sketch {
  const { top, height } = band(shapes);
  const { left, width: wide } = span(shapes);
  // Writing is as big as the page allows, up to twice the size it was laid out at.
  const base = Math.min(width / DIAGRAM_WIDTH, 2);
  // A drawing that takes up only part of its canvas is drawn bigger, its writing not, so that its parts
  // have room round their labels. It grows in steps, so that it seldom changes size as it is built up.
  const room = Math.min(width / (wide * base), MOST_HIGH / (height * base));
  const k = base * (room >= 2 ? 2 : room >= 1.5 ? 1.5 : 1);
  const W = wide * k;
  const X = (x: number) => (x - left) * k;
  const Y = (y: number) => (y - top) * k;
  const marks: Mark[] = [];
  const label = (key: string, text: string, cx: number, cy: number, maxW: number) => {
    const scale = base * 0.62;
    const t = measure.text(text, "m", maxW, { scale });
    marks.push({ type: "write", key, x: cx - maxW / 2, y: cy - t.h / 2, w: maxW, text, size: "m", ink: "black", align: "middle", scale });
  };
  shapes.forEach((s, i) => {
    const key = `shape${i}`;
    const ink = "color" in s && s.color ? INK[s.color] : "black";
    switch (s.type) {
      case "rect":
        marks.push({ type: "stroke", key, x: X(s.x), y: Y(s.y), points: box(s.w * k, s.h * k, `${seed}:${i}`, 6), ink, thick: "m", closed: s.filled, fill: s.filled });
        if (s.label) label(`${key}label`, s.label, X(s.x + s.w / 2), Y(s.y + s.h / 2), Math.max(40, s.w * k - 8));
        break;
      case "circle":
        marks.push({ type: "stroke", key, x: X(s.x - s.r), y: Y(s.y - s.r), points: oval(2 * s.r * k, 2 * s.r * k, `${seed}:${i}`), ink, thick: "m", closed: s.filled, fill: s.filled });
        if (s.label) label(`${key}label`, s.label, X(s.x), Y(s.y), Math.max(40, s.r * 1.8 * k));
        break;
      case "line":
        // Placed by where it starts, so that it only moves, and is not drawn again, if the drawing shifts.
        marks.push({ type: "arrow", key, x: X(s.x1), y: Y(s.y1), from: { x: 0, y: 0 }, to: { x: X(s.x2) - X(s.x1), y: Y(s.y2) - Y(s.y1) }, ink, head: s.arrow === true, dashed: s.dashed });
        break;
      case "polygon": {
        const xs = s.points.map((p) => X(p.x));
        const ys = s.points.map((p) => Y(p.y));
        const x0 = Math.min(...xs);
        const y0 = Math.min(...ys);
        const pts = s.points.map((p) => ({ x: X(p.x) - x0, y: Y(p.y) - y0 }));
        marks.push({ type: "stroke", key, x: x0, y: y0, points: outline(pts, `${seed}:${i}`), ink, thick: "m", closed: true, fill: s.filled });
        break;
      }
      case "text": {
        const scale = ((s.size ?? 14) / 24) * base;
        const t = measure.text(s.text, "m", null, { scale });
        const w = Math.min(t.w + 4, width);
        const x = Math.max(0, Math.min(W - w, X(s.x) - w / 2));
        marks.push({ type: "write", key, x, y: Y(s.y) - t.h / 2, w, text: s.text, size: "m", ink, align: "middle", scale });
        break;
      }
      case "picture": {
        const size = (s.size ?? 40) * k;
        marks.push({ type: "widget", key, x: X(s.x) - size / 2, y: Y(s.y) - size / 2, w: size, h: size, widget: { kind: "picture", picture: s.picture } });
        if (s.label) label(`${key}label`, s.label, X(s.x), Y(s.y) + size / 2 + 12 * k, Math.max(60, size * 2.2));
        break;
      }
      case "pie":
        marks.push({ type: "widget", key, x: X(s.x - s.r), y: Y(s.y - s.r), w: 2 * s.r * k, h: 2 * s.r * k, widget: { kind: "pie", parts: s.parts, shaded: s.shaded, color: s.color } });
        break;
      case "bar":
        marks.push({ type: "widget", key, x: X(s.x), y: Y(s.y), w: s.w * k, h: s.h * k, widget: { kind: "bar", parts: s.parts, shaded: s.shaded, color: s.color } });
        break;
    }
  });
  return withCaption({ w: W, h: height * k, marks }, caption, width, measure);
}

/** A caption written small under a drawing. */
function withCaption(sketch: Sketch, caption: string | undefined, width: number, measure: Measure): Sketch {
  if (!caption) return sketch;
  const w = Math.max(sketch.w, Math.min(width, 320));
  const t = measure.text(caption, "s", w);
  return { w, h: sketch.h + 12 + t.h, marks: [...sketch.marks, { type: "write", key: "caption", x: 0, y: sketch.h + 12, w, text: caption, size: "s", ink: "grey", align: "middle" }] };
}

// --- Charts -----------------------------------------------------------------

type ChartBlock = Extract<BoardBlock, { kind: "chart" }>;

/**
 * The rank of each node of a chart: how many links lead down to it from the
 * top. Links that would go back up (in a cycle) do not count.
 */
export function chartRanks(nodes: { id: string }[], links: { from: string; to: string }[]): Map<string, number> {
  const ids = nodes.map((n) => n.id);
  const into = new Map(ids.map((id) => [id, 0]));
  const out = new Map<string, string[]>(ids.map((id) => [id, []]));
  // Back links found by a walk from the first node keep a cycle from ranking forever.
  const back = new Set<string>();
  const state = new Map<string, 1 | 2>();
  const visit = (id: string) => {
    state.set(id, 1);
    for (const l of links.filter((l) => l.from === id)) {
      if (state.get(l.to) === 1) back.add(`${l.from}>${l.to}`);
      else if (!state.has(l.to)) visit(l.to);
    }
    state.set(id, 2);
  };
  for (const id of ids) if (!state.has(id)) visit(id);
  for (const l of links) {
    if (back.has(`${l.from}>${l.to}`) || l.from === l.to) continue;
    out.get(l.from)?.push(l.to);
    into.set(l.to, (into.get(l.to) ?? 0) + 1);
  }
  const rank = new Map<string, number>();
  const queue = ids.filter((id) => into.get(id) === 0);
  for (const id of queue) rank.set(id, 0);
  while (queue.length) {
    const id = queue.shift()!;
    for (const next of out.get(id) ?? []) {
      rank.set(next, Math.max(rank.get(next) ?? 0, (rank.get(id) ?? 0) + 1));
      into.set(next, (into.get(next) ?? 0) - 1);
      if (into.get(next) === 0) queue.push(next);
    }
  }
  for (const id of ids) if (!rank.has(id)) rank.set(id, 0);
  return rank;
}

/** A flowchart, tree or map of ideas: boxes in rows by rank, joined by arrows, each box drawn just before its arrows in. */
function chart(block: ChartBlock, width: number, measure: Measure, seed: string): Sketch {
  const rank = chartRanks(block.nodes, block.links);
  const rows: string[][] = [];
  for (const n of block.nodes) (rows[rank.get(n.id) ?? 0] ??= []).push(n.id);
  const across = block.direction === "right" && rows.length * 170 <= width;
  const marks: Mark[] = [];
  const pad = 12;
  const node = new Map(block.nodes.map((n) => [n.id, n]));
  const boxes = new Map<string, { x: number; y: number; w: number; h: number }>();
  const widest = Math.max(...rows.map((r) => r.length));

  // Each box is as big as its words, within the room its row (or column) has.
  const size = (id: string, maxW: number) => {
    const n = node.get(id)!;
    const room = roomOf(n.shape);
    const inner = Math.max(70, maxW * room.w - 2 * pad);
    const t = measure.text(n.text, "m", inner, { bold: n.shape !== "note" });
    const pic = n.picture ? 38 : 0;
    let w = Math.min(maxW, (t.w + 2 * pad) / room.w);
    let h = (t.h + pic + 2 * pad) / room.h;
    if (n.shape === "circle") w = h = Math.max(w, h);
    w = Math.max(w, n.shape === "diamond" ? 150 : 100);
    h = Math.max(h, n.shape === "diamond" ? 96 : 56);
    return { w, h, t, pic };
  };

  if (!across) {
    const gapX = 26;
    const gapY = 64;
    const maxW = Math.min(250, (width - (widest - 1) * gapX) / widest);
    let y = 0;
    for (const row of rows) {
      const sizes = row.map((id) => size(id, maxW));
      const rowW = sizes.reduce((t, s) => t + s.w, 0) + (row.length - 1) * gapX;
      const rowH = Math.max(...sizes.map((s) => s.h));
      let x = (width - rowW) / 2;
      row.forEach((id, k) => {
        boxes.set(id, { x, y: y + (rowH - sizes[k].h) / 2, w: sizes[k].w, h: sizes[k].h });
        x += sizes[k].w + gapX;
      });
      y += rowH + gapY;
    }
  } else {
    const gapX = 70;
    const gapY = 24;
    const maxW = Math.min(220, (width - (rows.length - 1) * gapX) / rows.length);
    const cols = rows.map((row) => row.map((id) => size(id, maxW)));
    const colH = cols.map((c) => c.reduce((t, s) => t + s.h, 0) + (c.length - 1) * gapY);
    const tallest = Math.max(...colH);
    let x = 0;
    rows.forEach((row, r) => {
      const colW = Math.max(...cols[r].map((s) => s.w));
      let y = (tallest - colH[r]) / 2;
      row.forEach((id, k) => {
        boxes.set(id, { x: x + (colW - cols[r][k].w) / 2, y, w: cols[r][k].w, h: cols[r][k].h });
        y += cols[r][k].h + gapY;
      });
      x += colW + gapX;
    });
  }

  const drawNode = (id: string) => {
    const n = node.get(id)!;
    const b = boxes.get(id)!;
    const ink = n.color ? INK[n.color] : n.shape === "diamond" ? "orange" : n.shape === "note" ? "grey" : "black";
    const s = `${seed}:${id}`;
    const points = n.shape === "diamond" ? diamond(b.w, b.h, s) : n.shape === "circle" || n.shape === "round" ? oval(b.w, b.h, s) : box(b.w, b.h, s, n.shape === "note" ? 4 : 12);
    const fill = n.shape === "note" || !!n.color;
    marks.push({ type: "stroke", key: `node${id}`, x: b.x, y: b.y, points, ink, thick: "m", closed: fill, fill, dashed: n.shape === "note" });
    // The words wrap just as they did when the box was sized for them.
    const inner = Math.max(70, b.w * roomOf(n.shape).w - 2 * pad) + 2;
    const c = boxContent(`n:${id}:`, { picture: n.picture, title: n.text }, b.x + (b.w - inner) / 2, 0, inner, measure, { pictureSize: 38 });
    const shift = b.y + (b.h - c.h) / 2;
    marks.push(...c.marks.map((m) => ({ ...m, y: m.y + shift }) as Mark).map((m) => (m.type === "write" && n.shape === "note" ? { ...m, bold: false } : m)));
  };

  // Down the chart rank by rank, each box with the arrows into it, so the pen moves on as it would by hand.
  const order = [...block.nodes].sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
  const drawnNodes = new Set<string>();
  // An arrow back up the chart (round a loop) goes round the outside of the boxes it passes, not through them.
  let reach = { right: 0, bottom: 0 };
  const around = (l: { from: string; to: string }) => {
    const a = boxes.get(l.from)!;
    const b = boxes.get(l.to)!;
    const lo = Math.min(rank.get(l.from) ?? 0, rank.get(l.to) ?? 0);
    const hi = Math.max(rank.get(l.from) ?? 0, rank.get(l.to) ?? 0);
    const passed = block.nodes.filter((n) => (rank.get(n.id) ?? 0) >= lo && (rank.get(n.id) ?? 0) <= hi).map((n) => boxes.get(n.id)!);
    if (across) {
      // Under the boxes, from the bottom of one to the bottom of the other; travelling left, a negative bend bows down.
      const from = { x: a.x + a.w / 2, y: a.y + a.h + 6 };
      const to = { x: b.x + b.w / 2, y: b.y + b.h + 6 };
      const chordY = (from.y + to.y) / 2;
      const bend = Math.min(110, Math.max(36, Math.max(...passed.map((p) => p.y + p.h)) + 30 - chordY));
      reach = { ...reach, bottom: Math.max(reach.bottom, chordY + bend + 8) };
      return { from, to, bend: -bend, mid: { x: (from.x + to.x) / 2, y: chordY + bend } };
    }
    // Down the board: up the side with more room, from the side of one box to the side of the other.
    const minLeft = Math.min(...passed.map((p) => p.x));
    const maxRight = Math.max(...passed.map((p) => p.x + p.w));
    const onRight = width - maxRight >= minLeft;
    const from = onRight ? { x: a.x + a.w + 6, y: a.y + a.h / 2 } : { x: a.x - 6, y: a.y + a.h / 2 };
    const to = onRight ? { x: b.x + b.w + 6, y: b.y + b.h / 2 } : { x: b.x - 6, y: b.y + b.h / 2 };
    const chordX = (from.x + to.x) / 2;
    const room = onRight ? width - 6 - chordX : chordX - 6;
    const bend = Math.max(24, Math.min(110, room, (onRight ? maxRight + 30 - chordX : chordX - minLeft + 30)));
    reach = { ...reach, right: Math.max(reach.right, onRight ? chordX + bend : 0) };
    // Travelling up, a positive bend bows right and a negative one left.
    return { from, to, bend: onRight ? bend : -bend, mid: { x: chordX + (onRight ? bend : -bend), y: (from.y + to.y) / 2 } };
  };
  order.forEach((n) => {
    drawNode(n.id);
    drawnNodes.add(n.id);
    block.links.forEach((l) => {
      if (!drawnNodes.has(l.from) || !drawnNodes.has(l.to) || (l.to !== n.id && l.from !== n.id)) return;
      const a = boxes.get(l.from)!;
      const b = boxes.get(l.to)!;
      const backwards = (rank.get(l.to) ?? 0) <= (rank.get(l.from) ?? 0) && l.from !== l.to;
      const route = backwards
        ? around(l)
        : (() => {
            const from = edgePoint(a, { x: b.x + b.w / 2, y: b.y + b.h / 2 }, 6, outlineOf(node.get(l.from)?.shape));
            const to = edgePoint(b, { x: a.x + a.w / 2, y: a.y + a.h / 2 }, 6, outlineOf(node.get(l.to)?.shape));
            return { from, to, bend: 0, mid: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 } };
          })();
      const { from, to, mid } = route;
      marks.push({ type: "arrow", key: `link:${l.from}>${l.to}`, x: 0, y: 0, from, to, ink: "violet", head: true, bend: route.bend });
      if (l.label) {
        const t = measure.text(l.label, "s", 140, { bold: true });
        marks.push({ type: "write", key: `linklabel:${l.from}>${l.to}`, x: mid.x + 8, y: mid.y - t.h / 2, w: Math.min(140, t.w + 6), text: l.label, size: "s", ink: "violet", bold: true });
      }
    });
  });

  const all = [...boxes.values()];
  // Down the page, its rows are already centred in the full width.
  const right = Math.max(reach.right, ...all.map((b) => b.x + b.w));
  let sketch: Sketch = { w: across ? right : Math.max(width, right), h: Math.max(reach.bottom, ...all.map((b) => b.y + b.h)), marks };
  if (block.title) {
    const t = measure.text(block.title, "m", width, { bold: true });
    sketch = {
      w: Math.max(sketch.w, t.w),
      h: sketch.h + t.h + 14,
      marks: [{ type: "write", key: "title", x: 0, y: 0, w: width, text: block.title, size: "m", ink: "violet", bold: true }, ...sketch.marks.map((m) => ({ ...m, y: m.y + t.h + 14 }) as Mark)],
    };
  }
  return sketch;
}

/** For a line drawn by hand between two points. */
