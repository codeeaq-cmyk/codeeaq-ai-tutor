// The whiteboard: a list of blocks that lay themselves out top to bottom, and
// are drawn in front of the student one after another as Ceeq speaks.
// The model only sends data. It never sends markup, code or CSS, and nothing
// reaches the screen without passing validateBoardUpdate.
//
// There are no pictures on it, only what is drawn and written. Photos searched
// for on the web were tried and dropped (too often they showed something
// else), and so were emoji: a teacher draws the thing and names it. Emoji in
// anything the model writes are taken out.

import { cleanSimValues, SIM_NAMES, SIMS, simFromValues, simName, type SimName } from './sims.js';
import {
  ACTIVITY_KINDS,
  EXPLORER_ALIASES,
  explorerBlock,
  isExplorerKind,
  mergedExplorer,
  sameExplorer,
  SHOWN_KINDS,
  type ExplorerBlock,
} from './explorers.js';

/** The pens on the board. With violet, indigo, yellow and orange, the seven colours of the spectrum can all be drawn. */
export const BOARD_COLORS = ['accent', 'blue', 'green', 'amber', 'red', 'gray', 'violet', 'indigo', 'yellow', 'orange'] as const;
export type BoardColor = (typeof BOARD_COLORS)[number];

/** Styles of callout. "why" says why the lesson or idea is worth learning. */
/** "problem" poses the everyday puzzle a goal answers; "apply" shows the idea at work. */
export const CALLOUT_TONES = ['why', 'problem', 'apply', 'tip', 'remember', 'example', 'question'] as const;
export type CalloutTone = (typeof CALLOUT_TONES)[number];

/** Diagram coordinates: a 400 × 240 canvas, origin top-left. */
export const DIAGRAM_WIDTH = 400;
export const DIAGRAM_HEIGHT = 240;

export interface Point {
  x: number;
  y: number;
}

/**
 * An emoji standing for a thing. No longer used: validateBoardUpdate never
 * lets one onto the board, and the boards draw the thing's name instead.
 */
export type Picture = string;

/** One of the kinds, cases or examples set side by side in a panels block. */
export interface Panel {
  title: string;
  picture?: Picture;
  text?: string;
  color?: BoardColor;
}

/** One step of a flow. `then` is what happens on the way to the next step, written along the arrow. */
export interface FlowStep {
  label: string;
  picture?: Picture;
  note?: string;
  then?: string;
}

/** Something that goes into, comes out of, or belongs to the thing in the middle of a labelled block. */
export interface PictureLabel {
  text: string;
  picture?: Picture;
  side: 'left' | 'right';
  /** "in": an arrow from the label to the thing. "out": from the thing to the label. "none": a plain line. */
  arrow: 'in' | 'out' | 'none';
}

export type DiagramShape =
  | { type: 'circle'; x: number; y: number; r: number; color?: BoardColor; filled?: boolean; label?: string }
  | { type: 'rect'; x: number; y: number; w: number; h: number; color?: BoardColor; filled?: boolean; label?: string }
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; color?: BoardColor; arrow?: boolean; dashed?: boolean }
  | { type: 'polygon'; points: Point[]; color?: BoardColor; filled?: boolean }
  | { type: 'text'; x: number; y: number; text: string; color?: BoardColor; size?: number }
  /** A picture centred on a point, with an optional label under it. */
  | { type: 'picture'; x: number; y: number; picture: Picture; size?: number; label?: string }
  /** A circle cut into equal slices with some shaded, for fractions. */
  | { type: 'pie'; x: number; y: number; r: number; parts: number; shaded: number; color?: BoardColor }
  /** A bar cut into equal parts with some shaded, for fractions. */
  | { type: 'bar'; x: number; y: number; w: number; h: number; parts: number; shaded: number; color?: BoardColor };

/** The shape of a box in a chart: "diamond" asks a question, "note" is an aside, "round" and "circle" are softer boxes. */
export const CHART_SHAPES = ['box', 'round', 'diamond', 'circle', 'note'] as const;
export type ChartShape = (typeof CHART_SHAPES)[number];

/** One box of a chart. */
export interface ChartNode {
  id: string;
  text: string;
  shape?: ChartShape;
  color?: BoardColor;
  picture?: Picture;
}

/** An arrow of a chart, from one box to another, with a word or two along it ("yes", "no", "heating"). */
export interface ChartLink {
  from: string;
  to: string;
  label?: string;
}

export interface GraphSeries {
  points: Point[];
  style?: 'line' | 'points';
  color?: BoardColor;
  label?: string;
}

export type BoardBlock =
  | { kind: 'heading'; id: string; text: string }
  /** Text may contain inline maths between $...$. */
  | { kind: 'text'; id: string; text: string }
  | { kind: 'math'; id: string; latex: string }
  | { kind: 'list'; id: string; items: string[]; ordered?: boolean; title?: string }
  | { kind: 'callout'; id: string; text: string; tone: CalloutTone }
  | { kind: 'table'; id: string; headers: string[]; rows: string[][] }
  | { kind: 'number_line'; id: string; min: number; max: number; step?: number; marks?: { value: number; label?: string }[] }
  | {
      kind: 'graph';
      id: string;
      xMin: number;
      xMax: number;
      yMin: number;
      yMax: number;
      xLabel?: string;
      yLabel?: string;
      series: GraphSeries[];
    }
  | { kind: 'diagram'; id: string; caption?: string; shapes: DiagramShape[] }
  /**
   * The notes of the goal being taught: what the student should carry away,
   * written a line at a time as Ceeq explains. Sent again under the same id,
   * the block grows: lines it does not have yet are added to it.
   */
  | { kind: 'notes'; id: string; title?: string; points: string[] }
  /**
   * The textbook's own words for what the plain-English notes explain: a side
   * note of terms and definitions as the student will write them in an exam,
   * each line "Term: definition". It grows a line at a time, like notes.
   */
  | { kind: 'textbook'; id: string; points: string[] }
  /** Two to four kinds, cases or examples side by side, each in its own box. */
  | { kind: 'panels'; id: string; panels: Panel[] }
  /** A process, a chain of cause and effect or, with `loop`, a cycle: steps joined by arrows. */
  | { kind: 'flow'; id: string; steps: FlowStep[]; loop?: boolean; caption?: string }
  /**
   * One thing in the middle, with what goes into it, comes out of it or
   * belongs to it on either side. With no labels it is simply its name, ringed.
   */
  | { kind: 'labelled'; id: string; picture?: Picture; title?: string; labels: PictureLabel[] }
  /**
   * A question with a few short answers the student can tap instead of saying
   * one. Which answer is right is never on the board: Ceeq judges the reply.
   */
  | { kind: 'choice'; id: string; text?: string; options: string[] }
  /**
   * A flowchart, a tree or a map of ideas: boxes joined by arrows, laid out by
   * the app in rows from the top (or columns from the left), so that a box can
   * lead to several others and a question can branch.
   */
  | { kind: 'chart'; id: string; title?: string; direction?: 'down' | 'right'; nodes: ChartNode[]; links: ChartLink[] }
  /**
   * An explorer (see sims.ts): a scene the student plays with, set to `values`.
   * Sent again with other values, the same scene moves to them; values left out
   * stay as they were.
   */
  | { kind: 'sim'; id: string; sim: SimName; values?: Record<string, number>; caption?: string }
  /** Explorers the tutor fills in for any subject, and activities for practice (see explorers.ts). */
  | ExplorerBlock;

export type BoardBlockKind = BoardBlock['kind'];

/** One call of the whiteboard tool, applied in order: clear, remove, add, highlight. */
export interface BoardUpdate {
  clear?: boolean;
  remove?: string[];
  add?: BoardBlock[];
  highlight?: string | null;
}

export interface BoardState {
  blocks: BoardBlock[];
  highlight: string | null;
  /**
   * A clear arrived with nothing to put in its place. It is carried out when
   * the next blocks arrive, so the student is never left looking at a blank
   * board while Ceeq talks.
   */
  clearPending?: boolean;
  /**
   * For each block, the number of the update that put it on the board (or
   * last replaced it). Blocks that arrived together are drawn one after the
   * other, and a block that is replaced is drawn afresh.
   */
  born?: Record<string, number>;
  /** How many updates have added something so far. */
  updates?: number;
  /** How many times the board has been wiped clean, so that a fresh board can be told from blocks replaced on this one. */
  wipes?: number;
  /**
   * For a block that was replaced by a longer version of itself (notes, or a
   * list, with lines added): how many of its lines were there already. Those
   * stand as they are; only the new ones are written.
   */
  kept?: Record<string, number>;
  /**
   * A drawing sent again under a new id, as a fuller version of one already on
   * the board, is drawn under the id it first had: each new id, with that id.
   */
  alias?: Record<string, string>;
}

export const EMPTY_BOARD: BoardState = { blocks: [], highlight: null };

export const MAX_BOARD_BLOCKS = 24;
/** A goal's notes are a few lines, not a page. */
export const MAX_NOTES = 8;

export function applyBoardUpdate(board: BoardState, update: BoardUpdate): BoardState {
  const adding = (update.add?.length ?? 0) > 0;
  const wantsClear = update.clear === true || board.clearPending === true;
  // Wipe only when there is something to show instead; otherwise remember to.
  const wipe = wantsClear && adding;
  const from: BoardState = wipe
    ? { ...EMPTY_BOARD, updates: board.updates }
    : { blocks: board.blocks, highlight: board.highlight, born: board.born, updates: board.updates, kept: board.kept, alias: board.alias };
  const result = { ...applyTo(from, update), wipes: (board.wipes ?? 0) + (wipe && board.blocks.length > 0 ? 1 : 0) };
  return wantsClear && !adding && board.blocks.length > 0 ? { ...result, clearPending: true } : result;
}

function applyTo(board: BoardState, update: BoardUpdate): BoardState {
  let { blocks, highlight } = board;
  const alias: Record<string, string> = { ...board.alias };
  const idOf = (id: string) => alias[id] ?? id;
  if (update.remove?.length) {
    const gone = new Set(update.remove.map(idOf));
    blocks = blocks.filter((b) => !gone.has(b.id));
    if (highlight && gone.has(highlight)) highlight = null;
  }
  const adding = (update.add?.length ?? 0) > 0;
  const updates = (board.updates ?? 0) + (adding ? 1 : 0);
  const stamped: Record<string, number> = {};
  const standing: Record<string, number> = {};
  for (const sent of inReadingOrder(update.add ?? [])) {
    // A drawing that draws again most of one already up, or notes that say again all of the notes
    // already up, are that block grown, not a second copy of it.
    if (!blocks.some((b) => b.id === idOf(sent.id))) {
      const earlier = blocks.find((b) => grows(b, sent));
      if (earlier) alias[sent.id] = earlier.id;
    }
    const incoming = idOf(sent.id) === sent.id ? sent : { ...sent, id: idOf(sent.id) };
    const index = blocks.findIndex((b) => b.id === incoming.id);
    const old = index === -1 ? undefined : blocks[index];
    const block = old ? grown(old, incoming) : incoming;
    blocks = old ? blocks.map((b, i) => (i === index ? block : b)) : added(blocks, block);
    stamped[block.id] = updates;
    standing[block.id] = old ? sharedLines(old, block) : 0;
  }
  if (blocks.length > MAX_BOARD_BLOCKS) blocks = blocks.slice(-MAX_BOARD_BLOCKS);
  if (update.highlight !== undefined) highlight = update.highlight === null ? null : idOf(update.highlight);
  // Only blocks still on the board keep their number.
  const born: Record<string, number> = {};
  const kept: Record<string, number> = {};
  for (const b of blocks) {
    born[b.id] = stamped[b.id] ?? board.born?.[b.id] ?? 0;
    kept[b.id] = standing[b.id] ?? board.kept?.[b.id] ?? 0;
  }
  const aliases = Object.entries(alias).filter(([, id]) => id in born);
  return { blocks, highlight, born, updates, kept, ...(aliases.length ? { alias: Object.fromEntries(aliases) } : {}) };
}

/** Whether `incoming`, sent under a new id, is `old` again with more in it. */
function grows(old: BoardBlock, incoming: BoardBlock): boolean {
  if (old.kind === 'diagram' && incoming.kind === 'diagram') return redraws(old, incoming);
  if (old.kind === 'sim' && incoming.kind === 'sim') return old.sim === incoming.sim;
  if (isExplorerKind(old.kind) && old.kind === incoming.kind) return sameExplorer(old as ExplorerBlock, incoming as ExplorerBlock);
  if ((old.kind === 'notes' && incoming.kind === 'notes') || (old.kind === 'textbook' && incoming.kind === 'textbook')) {
    return old.points.length > 0 && old.points.every((line) => incoming.points.includes(line));
  }
  return false;
}

/**
 * Whether `incoming` is a fuller version of the diagram `old`: it has at least
 * as many shapes, and draws again at least half of the old ones just where they
 * were (their colour and label may change).
 */
function redraws(old: Extract<BoardBlock, { kind: 'diagram' }>, incoming: Extract<BoardBlock, { kind: 'diagram' }>): boolean {
  const where = (shape: DiagramShape) => {
    const rest: Record<string, unknown> = { ...shape };
    for (const look of ['color', 'label', 'filled']) delete rest[look];
    return JSON.stringify(rest);
  };
  const drawn = new Set(incoming.shapes.map(where));
  const again = old.shapes.filter((shape) => drawn.has(where(shape))).length;
  return old.shapes.length > 0 && incoming.shapes.length >= old.shapes.length && again * 2 >= old.shapes.length;
}

/**
 * A block new to the board goes at the bottom, except that what explains the
 * idea goes above the questions already at the bottom, so that a question stays
 * the last thing on the page.
 */
function added(blocks: BoardBlock[], block: BoardBlock): BoardBlock[] {
  if (isQuestion(block)) return [...blocks, block];
  let at = blocks.length;
  while (at > 0 && isQuestion(blocks[at - 1])) at--;
  return [...blocks.slice(0, at), block, ...blocks.slice(at)];
}

const isQuestion = (block: BoardBlock) => readingRank(block) === 4;

/**
 * Where a block new to the board comes in a page read from top to bottom: the
 * heading, then the reason or the problem, then the drawing, then what explains
 * it, and a question to answer last.
 */
function readingRank(block: BoardBlock): number {
  if (block.kind === 'heading') return 0;
  if (block.kind === 'callout') return block.tone === 'why' || block.tone === 'problem' ? 1 : block.tone === 'question' ? 4 : 3;
  if (block.kind === 'choice' || ACTIVITY_KINDS.has(block.kind)) return 4;
  return DRAWINGS.has(block.kind) || SHOWN_KINDS.has(block.kind) ? 2 : 3;
}

const DRAWINGS: ReadonlySet<BoardBlockKind> = new Set(['diagram', 'panels', 'flow', 'labelled', 'chart', 'graph', 'number_line', 'table', 'sim']);

/**
 * The blocks of one update in the order they go down the board. Blocks sent
 * together go in reading order, so a drawing comes above the lines that explain
 * it whichever was listed first; otherwise the order they were sent in stands.
 * Blocks already on the board keep their place either way.
 */
function inReadingOrder(add: BoardBlock[]): BoardBlock[] {
  return add.map((block, i) => ({ block, i })).sort((a, b) => readingRank(a.block) - readingRank(b.block) || a.i - b.i).map(({ block }) => block);
}

/** The lines of a block that is written a line at a time. */
function linesOf(block: BoardBlock): string[] | undefined {
  return block.kind === 'notes' || block.kind === 'textbook' ? block.points : block.kind === 'list' ? block.items : undefined;
}

/**
 * Notes sent again under the same id grow. Ceeq is asked to send every line
 * each time, but sometimes sends only the new one: either way the lines the
 * block already had stay, and those it did not have are added after them.
 */
function grown(old: BoardBlock, incoming: BoardBlock): BoardBlock {
  // An explorer set to new values keeps those it was not sent.
  if (old.kind === 'sim' && incoming.kind === 'sim' && old.sim === incoming.sim) {
    const values = { ...old.values, ...incoming.values };
    const caption = incoming.caption ?? old.caption;
    return optional<BoardBlock>({ kind: 'sim', id: incoming.id, sim: incoming.sim }, { values: Object.keys(values).length ? values : undefined, caption });
  }
  if (isExplorerKind(old.kind) && old.kind === incoming.kind) return mergedExplorer(old as ExplorerBlock, incoming as ExplorerBlock);
  if (!((old.kind === 'notes' && incoming.kind === 'notes') || (old.kind === 'textbook' && incoming.kind === 'textbook'))) return incoming;
  const points = [...old.points, ...incoming.points.filter((p) => !old.points.includes(p))].slice(-MAX_NOTES);
  return { ...incoming, points };
}

/** How many lines at the top of a replaced block are the same as before. */
function sharedLines(old: BoardBlock, block: BoardBlock): number {
  const before = linesOf(old);
  const after = linesOf(block);
  if (!before || !after || old.kind !== block.kind) return 0;
  let n = 0;
  while (n < before.length && n < after.length && before[n] === after[n]) n++;
  return n;
}

/**
 * A new topic begins: what was on the board for the last one is wiped. `since`
 * is how many updates the board had seen when Ceeq began her turn: blocks put
 * up after that already belong to the new topic, and stay. If there are none
 * yet, the board is wiped when the first of them arrives, so that the student
 * is never left looking at a blank board.
 */
export function startTopic(board: BoardState, since: number): BoardState {
  const fresh = board.blocks.filter((b) => (board.born?.[b.id] ?? 0) > since);
  if (fresh.length === board.blocks.length) return board;
  if (!fresh.length) return { ...board, clearPending: true };
  const born: Record<string, number> = {};
  const kept: Record<string, number> = {};
  for (const b of fresh) {
    born[b.id] = board.born?.[b.id] ?? 0;
    kept[b.id] = board.kept?.[b.id] ?? 0;
  }
  const highlight = board.highlight && fresh.some((b) => b.id === board.highlight) ? board.highlight : null;
  return { blocks: fresh, highlight, born, kept, updates: board.updates, wipes: board.wipes };
}

// ---------- Validation ----------

const MAX_TEXT = 400;
const MAX_ITEMS = 12;
const MAX_SHAPES = 40;
const MAX_POINTS = 200;
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Words a model gives as a label that say where it goes, or that there is none, rather than what it says. */
const NOT_A_LABEL = /^(none|no|null|nil|n\/a|false|true|hidden|below|above|under|over|left|right|top|bottom)$/i;

// An emoji: one shown as a picture by default, or a symbol asked to be one, with its skin tone or joined parts;
// or a flag. Symbols written as text (→, ↔, ✓) are not emoji and stay.
const EMOJI = /(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}️)[\u{1F3FB}-\u{1F3FF}]?(?:‍\p{Extended_Pictographic}️?)*️?|[\u{1F1E6}-\u{1F1FF}]{2}/gu;

/** Text without its emoji, and without the gaps they leave. */
export function withoutEmoji(text: string): string {
  if (!EMOJI.test(text)) return text;
  EMOJI.lastIndex = 0;
  return text
    .replace(EMOJI, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([,.;:!?)])/g, '$1')
    .replace(/\( +/g, '(')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .trim();
}

function str(v: unknown, max = MAX_TEXT): string | undefined {
  if (typeof v !== 'string') return undefined;
  // A quote the model escaped (Ohm\'s) is written as a plain quote.
  const s = withoutEmoji(v.replace(/\\(['"])/g, '$1')).slice(0, max).trim();
  return s || undefined;
}

/** Names the model sometimes uses for a pen the board has under another name. */
const COLOR_NAMES: Record<string, BoardColor> = { purple: 'violet', grey: 'gray', gold: 'yellow', brown: 'amber' };

function color(v: unknown): BoardColor | undefined {
  if (typeof v !== 'string') return undefined;
  const name = v.trim().toLowerCase();
  return BOARD_COLORS.find((c) => c === name) ?? COLOR_NAMES[name];
}

/**
 * A polygon sent with a place and no corners, as models now and then send one
 * (`{ type: 'polygon', x, y }`, often meaning a prism): drawn in the box at
 * (x, y), `w` by `h` (100 by 100 if not given), as a triangle standing on its
 * base, or with `sides` (4 to 8) as an even shape with that many sides.
 */
function corners(v: Record<string, unknown>): Point[] | undefined {
  if (!num(v.x) || !num(v.y)) return undefined;
  const w = num(v.w) ? clamp(v.w, 20, DIAGRAM_WIDTH) : num(v.r) ? clamp(v.r * 2, 20, DIAGRAM_WIDTH) : 100;
  const h = num(v.h) ? clamp(v.h, 20, DIAGRAM_HEIGHT) : num(v.r) ? clamp(v.r * 2, 20, DIAGRAM_HEIGHT) : 100;
  const n = num(v.sides) ? Math.round(clamp(v.sides, 3, 8)) : 3;
  const at = (x: number, y: number): Point => ({ x: cx(v.x as number + x), y: cy(v.y as number + y) });
  if (n === 3) return [at(w / 2, 0), at(0, h), at(w, h)];
  return Array.from({ length: n }, (_, i) => {
    const turn = (2 * Math.PI * i) / n - Math.PI / 2;
    return at(w / 2 + (w / 2) * Math.cos(turn), h / 2 + (h / 2) * Math.sin(turn));
  });
}

/** A picture given as the name of the thing ("battery", "test tube"): a word or two, and nothing else. */
function nameOf(v: unknown): string | undefined {
  const name = str(v, 30);
  return name && /^\p{L}+(?:[ -]\p{L}+){0,2}$/u.test(name) && !NOT_A_LABEL.test(name) ? name : undefined;
}

function strings(v: unknown, max = MAX_ITEMS): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = v.map((s) => str(s)).filter((s): s is string => !!s).slice(0, max);
  return out.length ? out : undefined;
}

function points(v: unknown, clampToCanvas: boolean): Point[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: Point[] = [];
  for (const p of v.slice(0, MAX_POINTS)) {
    if (!isObj(p) || !num(p.x) || !num(p.y)) continue;
    out.push(clampToCanvas ? { x: cx(p.x), y: cy(p.y) } : { x: p.x, y: p.y });
  }
  return out.length ? out : undefined;
}

const cx = (v: number) => clamp(v, 0, DIAGRAM_WIDTH);
const cy = (v: number) => clamp(v, 0, DIAGRAM_HEIGHT);
const size = (v: number) => clamp(v, 1, DIAGRAM_WIDTH);

function optional<T extends object>(base: T, extra: Obj): T {
  for (const [k, v] of Object.entries(extra)) if (v !== undefined) (base as Obj)[k] = v;
  return base;
}

function shape(v: unknown): DiagramShape | null {
  if (!isObj(v)) return null;
  const common = { color: color(v.color) };
  switch (v.type) {
    // A circle or box sent without its size (models now and then leave one out) is drawn at a middling size, not left off.
    case 'circle':
      if (!num(v.x) || !num(v.y)) return null;
      return optional<DiagramShape>({ type: 'circle', x: cx(v.x), y: cy(v.y), r: num(v.r) ? size(v.r) : 30 }, { ...common, filled: v.filled === true || undefined, label: str(v.label, 60) });
    case 'rect': {
      if (!num(v.x) || !num(v.y)) return null;
      const w = num(v.w) ? v.w : num(v.h) ? v.h * 2 : 100;
      const h = num(v.h) ? v.h : w / 2;
      return optional<DiagramShape>({ type: 'rect', x: cx(v.x), y: cy(v.y), w: size(w), h: size(h) }, { ...common, filled: v.filled === true || undefined, label: str(v.label, 60) });
    }
    case 'line':
      if (!num(v.x1) || !num(v.y1) || !num(v.x2) || !num(v.y2)) return null;
      return optional<DiagramShape>(
        { type: 'line', x1: cx(v.x1), y1: cy(v.y1), x2: cx(v.x2), y2: cy(v.y2) },
        { ...common, arrow: v.arrow === true || undefined, dashed: v.dashed === true || undefined },
      );
    case 'polygon': {
      const pts = points(v.points, true) ?? corners(v);
      if (!pts || pts.length < 3) return null;
      return optional<DiagramShape>({ type: 'polygon', points: pts }, { ...common, filled: v.filled === true || undefined });
    }
    case 'text': {
      // Models now and then put the words of a text shape under "label".
      const text = str(v.text ?? v.label, 80);
      if (!num(v.x) || !num(v.y) || !text) return null;
      return optional<DiagramShape>({ type: 'text', x: cx(v.x), y: cy(v.y), text }, { ...common, size: num(v.size) ? clamp(v.size, 8, 48) : undefined });
    }
    case 'picture': {
      // There are no pictures: a picture of something is drawn as a box with its name, where it would have been.
      // The name may be under "label" or "text", or be the picture itself ("battery"); a word such as "none" or
      // "below" under "label" is not one, and an emoji alone names nothing.
      if (!num(v.x) || !num(v.y)) return null;
      const label = [v.label, v.text].map((l) => str(l, 40)).find((l) => l && !NOT_A_LABEL.test(l)) ?? nameOf(v.picture);
      if (!label) return null;
      const w = clamp(label.length * 8 + 24, 56, 170);
      const h = 34;
      return { type: 'rect', x: cx(v.x - w / 2), y: cy(v.y - h / 2), w, h, label };
    }
    case 'pie':
    case 'bar': {
      if (!num(v.x) || !num(v.y) || !num(v.parts) || !num(v.shaded)) return null;
      const parts = clamp(Math.round(v.parts), 1, 24);
      const shaded = clamp(Math.round(v.shaded), 0, parts);
      if (v.type === 'pie') {
        if (!num(v.r)) return null;
        return optional<DiagramShape>({ type: 'pie', x: cx(v.x), y: cy(v.y), r: size(v.r), parts, shaded }, common);
      }
      if (!num(v.w) || !num(v.h)) return null;
      return optional<DiagramShape>({ type: 'bar', x: cx(v.x), y: cy(v.y), w: size(v.w), h: size(v.h), parts, shaded }, common);
    }
    default:
      return null;
  }
}

// Near-miss names models sometimes use, mapped to real block kinds.
const KIND_ALIASES: Record<string, Obj> = {
  title: { kind: 'heading' },
  subheading: { kind: 'heading' },
  paragraph: { kind: 'text' },
  formula: { kind: 'math' },
  equation: { kind: 'math' },
  bullets: { kind: 'list' },
  points: { kind: 'list' },
  steps: { kind: 'list', ordered: true },
  keypoints: { kind: 'notes' },
  key_points: { kind: 'notes' },
  summary: { kind: 'notes' },
  glossary: { kind: 'textbook' },
  terms: { kind: 'textbook' },
  key_terms: { kind: 'textbook' },
  textbook_words: { kind: 'textbook' },
  definitions: { kind: 'textbook' },
  problem: { kind: 'callout', tone: 'problem' },
  puzzle: { kind: 'callout', tone: 'problem' },
  application: { kind: 'callout', tone: 'apply' },
  apply: { kind: 'callout', tone: 'apply' },
  definition: { kind: 'callout', tone: 'remember' },
  note: { kind: 'callout', tone: 'remember' },
  why: { kind: 'callout', tone: 'why' },
  tip: { kind: 'callout', tone: 'tip' },
  example: { kind: 'callout', tone: 'example' },
  question: { kind: 'callout', tone: 'question' },
  compare: { kind: 'panels' },
  comparison: { kind: 'panels' },
  columns: { kind: 'panels' },
  cards: { kind: 'panels' },
  kinds: { kind: 'panels' },
  sequence: { kind: 'flow' },
  chain: { kind: 'flow' },
  timeline: { kind: 'flow' },
  cycle: { kind: 'flow', loop: true },
  labeled: { kind: 'labelled' },
  parts: { kind: 'labelled' },
  mcq: { kind: 'choice' },
  options: { kind: 'choice' },
  choices: { kind: 'choice' },
  quiz: { kind: 'choice' },
  flowchart: { kind: 'chart' },
  tree: { kind: 'chart' },
  mindmap: { kind: 'chart' },
  mind_map: { kind: 'chart' },
  concept_map: { kind: 'chart' },
  classification: { kind: 'chart' },
  simulation: { kind: 'sim' },
  explorer: { kind: 'sim' },
  interactive: { kind: 'sim' },
};

/** Fills common slips: an alias kind, or content under a neighbouring field name. */
function normalise(raw: Obj): Obj {
  // A block's kind given as its "type", or left out of a question with answers to choose from.
  const v = raw.kind !== undefined ? raw : typeof raw.type === 'string' ? { ...raw, kind: raw.type } : Array.isArray(raw.options) ? { ...raw, kind: 'choice' } : raw;
  const said = typeof v.kind === 'string' ? v.kind.toLowerCase() : '';
  const alias = KIND_ALIASES[said] ?? (EXPLORER_ALIASES[said] ? { kind: EXPLORER_ALIASES[said] } : undefined);
  const out: Obj = alias ? { ...v, ...alias, tone: v.tone ?? alias.tone, ordered: v.ordered ?? alias.ordered } : { ...v };
  // The contents of the three drawn blocks, under the names models reach for.
  if (out.kind === 'panels' && out.panels === undefined) out.panels = out.items ?? out.columns ?? out.cards;
  if (out.kind === 'flow' && out.steps === undefined) out.steps = out.items ?? out.stages;
  if (out.kind === 'labelled' && out.labels === undefined) out.labels = out.items ?? out.parts;
  if (out.kind === 'textbook' && out.points === undefined) out.points = out.items ?? out.terms ?? out.lines ?? (typeof out.text === 'string' ? out.text.split(/\n+/) : undefined);
  if (out.kind === 'notes' && out.points === undefined) out.points = out.items ?? out.notes ?? out.lines ?? (typeof out.text === 'string' ? out.text.split(/\n+/) : undefined);
  if (out.kind === 'math' && out.latex === undefined) out.latex = out.text;
  if (out.kind === 'choice' && out.options === undefined) out.options = out.items ?? out.choices ?? out.answers;
  if (out.kind === 'choice' && out.text === undefined) out.text = out.question;
  if (out.kind === 'chart' && out.nodes === undefined) out.nodes = out.boxes ?? out.items ?? out.steps;
  if (out.kind === 'chart' && out.links === undefined) out.links = out.edges ?? out.arrows ?? out.connections;
  if (out.kind === 'sim' && out.sim === undefined) out.sim = out.name ?? out.topic ?? out.model ?? out.scene;
  if ((out.kind === 'heading' || out.kind === 'text' || out.kind === 'callout') && out.text === undefined) {
    out.text = out.latex ?? (Array.isArray(out.items) ? out.items.join(' ') : undefined);
  }
  // The lines of a list, under the other names for them, or as one piece of text.
  if (out.kind === 'list' && out.items === undefined) {
    out.items = out.points ?? out.steps ?? out.lines ?? (typeof out.text === 'string' ? out.text.split(/\n+/) : undefined);
  }
  return out;
}

function block(raw: unknown, fallbackId: string, onBoard?: readonly BoardBlock[], why: string[] = []): BoardBlock | null {
  if (!isObj(raw)) return null;
  const v = normalise(raw);
  const id = typeof v.id === 'string' && ID_RE.test(v.id) ? v.id : fallbackId;
  if (isExplorerKind(v.kind)) {
    // What a change leaves out is taken from the same explorer already up.
    const there = onBoard?.find((b) => b.id === id && b.kind === v.kind) as ExplorerBlock | undefined;
    return explorerBlock(v.kind, v, id, there, why);
  }
  switch (v.kind) {
    case 'heading':
    case 'text': {
      const text = str(v.text, v.kind === 'heading' ? 120 : MAX_TEXT);
      return text ? { kind: v.kind, id, text } : null;
    }
    case 'math': {
      const latex = str(v.latex, 300);
      return latex ? { kind: 'math', id, latex } : null;
    }
    case 'list': {
      const items = strings(v.items);
      return items ? optional<BoardBlock>({ kind: 'list', id, items }, { ordered: v.ordered === true || undefined, title: str(v.title, 120) }) : null;
    }
    case 'callout': {
      const text = str(v.text);
      const tone = CALLOUT_TONES.find((t) => t === v.tone) ?? 'tip';
      return text ? { kind: 'callout', id, text, tone } : null;
    }
    case 'table': {
      const headers = strings(v.headers, 6);
      if (!headers || !Array.isArray(v.rows)) return null;
      const rows = v.rows
        .slice(0, MAX_ITEMS)
        .filter(Array.isArray)
        .map((row: unknown[]) => headers.map((_, i) => str(row[i], 80) ?? ''));
      return rows.length ? { kind: 'table', id, headers, rows } : null;
    }
    case 'number_line': {
      if (!num(v.min) || !num(v.max) || v.max <= v.min) return null;
      const span = v.max - v.min;
      const step = num(v.step) && v.step > 0 && span / v.step <= 40 ? v.step : undefined;
      const marks = Array.isArray(v.marks)
        ? v.marks
            .filter((m): m is Obj => isObj(m) && num(m.value) && (m.value as number) >= (v.min as number) && (m.value as number) <= (v.max as number))
            .slice(0, MAX_ITEMS)
            .map((m) => optional({ value: m.value as number }, { label: str(m.label, 20) }))
        : undefined;
      return optional<BoardBlock>({ kind: 'number_line', id, min: v.min, max: v.max }, { step, marks: marks?.length ? marks : undefined });
    }
    case 'graph': {
      const series: GraphSeries[] = Array.isArray(v.series)
        ? v.series
            .filter(isObj)
            .slice(0, 4)
            .flatMap((s) => {
              const pts = points(s.points, false);
              if (!pts) return [];
              const style = s.style === 'points' ? 'points' : 'line';
              return [optional({ points: pts, style } as GraphSeries, { color: color(s.color), label: str(s.label, 40) })];
            })
        : [];
      const given = num(v.xMin) && num(v.xMax) && num(v.yMin) && num(v.yMax) && v.xMax > v.xMin && v.yMax > v.yMin;
      // With no range, or an impossible one, the axes are made to fit the points (and to show zero when it is near).
      const range = given ? { xMin: v.xMin as number, xMax: v.xMax as number, yMin: v.yMin as number, yMax: v.yMax as number } : rangeOf(series);
      if (!range) return null;
      return optional<BoardBlock>({ kind: 'graph', id, ...range, series }, { xLabel: str(v.xLabel, 40), yLabel: str(v.yLabel, 40) });
    }
    case 'diagram': {
      const shapes = Array.isArray(v.shapes)
        ? v.shapes.slice(0, MAX_SHAPES).map(shape).filter((s): s is DiagramShape => s !== null)
        : [];
      return shapes.length ? optional<BoardBlock>({ kind: 'diagram', id, shapes }, { caption: str(v.caption, 120) }) : null;
    }
    case 'notes': {
      const points = strings(v.points, MAX_NOTES);
      return points ? optional<BoardBlock>({ kind: 'notes', id, points }, { title: str(v.title, 40) }) : null;
    }
    case 'textbook': {
      // A term given with its definition apart ({ term, meaning }) is written as one line.
      const raw = (Array.isArray(v.points) ? v.points : []).map((p) =>
        isObj(p) && typeof (p.term ?? p.word) === 'string' ? `${p.term ?? p.word}: ${p.meaning ?? p.definition ?? p.text ?? ''}` : p,
      );
      const points = strings(raw, MAX_NOTES);
      return points ? { kind: 'textbook', id, points } : null;
    }
    case 'panels': {
      const panels = (Array.isArray(v.panels) ? v.panels : []).filter(isObj).slice(0, 4).flatMap((p) => {
        const title = str(p.title ?? p.label ?? p.heading, 40);
        if (!title) return [];
        return [optional<Panel>({ title }, { text: str(p.text ?? p.caption ?? p.note, 140), color: color(p.color) })];
      });
      // One panel compares nothing, but is still a box with its name and a line about it.
      return panels.length ? { kind: 'panels', id, panels } : null;
    }
    case 'flow': {
      const steps = (Array.isArray(v.steps) ? v.steps : []).slice(0, 6).flatMap((raw) => {
        // A bare string is a step with nothing but its name.
        const s: unknown = typeof raw === 'string' ? { label: raw } : raw;
        if (!isObj(s)) return [];
        const label = str(s.label ?? s.title ?? s.text, 40);
        if (!label) return [];
        return [optional<FlowStep>({ label }, { note: str(s.note ?? s.caption, 80), then: str(s.then ?? s.arrow, 30) })];
      });
      if (steps.length < 2) return null;
      // Only a cycle has anything happening after its last step.
      if (v.loop !== true) delete steps[steps.length - 1].then;
      return optional<BoardBlock>({ kind: 'flow', id, steps }, { loop: v.loop === true || undefined, caption: str(v.caption, 120) });
    }
    case 'labelled': {
      const labels = (Array.isArray(v.labels) ? v.labels : []).slice(0, 6).flatMap((raw, i) => {
        const l: unknown = typeof raw === 'string' ? { text: raw } : raw;
        if (!isObj(l)) return [];
        const text = str(l.text ?? l.label, 60);
        if (!text) return [];
        const arrow = l.arrow === 'in' || l.arrow === 'out' ? l.arrow : 'none';
        // Unless told: what goes in stands on the left, what comes out on the right, and the rest take sides by turns.
        const side = l.side === 'left' || l.side === 'right' ? l.side : arrow === 'in' ? 'left' : arrow === 'out' ? 'right' : i % 2 === 0 ? 'left' : 'right';
        return [{ text, side, arrow } satisfies PictureLabel];
      });
      // The middle needs its name, which a model now and then gives as its picture ("leaf").
      const title = str(v.title ?? v.text, 40) ?? nameOf(v.picture);
      if (!title) return null;
      return { kind: 'labelled', id, labels, title };
    }
    case 'chart':
      return chart(v, id);
    case 'sim': {
      // Its values in their own object, or set beside the rest.
      const given = isObj(v.values) ? v.values : v;
      // A change is often sent without the explorer's name: it is the one
      // already on the board under that id, or the one those controls belong to.
      const there = onBoard?.find((b) => b.id === id);
      const name = simName(v.sim) ?? (there?.kind === 'sim' ? there.sim : undefined) ?? simFromValues(given);
      if (!name) return null;
      const values = cleanSimValues(name, given);
      return optional<BoardBlock>({ kind: 'sim', id, sim: name }, { values, caption: str(v.caption, 120) });
    }
    case 'choice': {
      // Each answer once, and between two and four of them: one is not a choice.
      const options = [...new Set(strings(v.options, 6)?.map((o) => o.slice(0, 120)) ?? [])].slice(0, 4);
      return options.length >= 2 ? optional<BoardBlock>({ kind: 'choice', id, options }, { text: str(v.text, 300) }) : null;
    }
    default:
      return null;
  }
}

/** A chart's boxes (2 to 12, each id once) and the arrows between them, dropping any that point at a box it does not have. */
function chart(v: Obj, id: string): BoardBlock | null {
  const nodes: ChartNode[] = [];
  const seen = new Set<string>();
  (Array.isArray(v.nodes) ? v.nodes : []).slice(0, 12).forEach((raw, i) => {
    const n: unknown = typeof raw === 'string' ? { text: raw } : raw;
    if (!isObj(n)) return;
    const text = str(n.text ?? n.label ?? n.title, 60);
    const nid = typeof n.id === 'string' && ID_RE.test(n.id) && !seen.has(n.id) ? n.id : `n${i + 1}`;
    if (!text || seen.has(nid)) return;
    seen.add(nid);
    const shape = CHART_SHAPES.find((s) => s === n.shape);
    nodes.push(optional<ChartNode>({ id: nid, text }, { shape: shape && shape !== 'box' ? shape : undefined, color: color(n.color) }));
  });
  if (nodes.length < 2) return null;
  const links: ChartLink[] = [];
  const joined = new Set<string>();
  for (const raw of (Array.isArray(v.links) ? v.links : []).slice(0, 20)) {
    if (!isObj(raw)) continue;
    const from = raw.from ?? raw.source;
    const to = raw.to ?? raw.target;
    if (typeof from !== 'string' || typeof to !== 'string' || from === to || !seen.has(from) || !seen.has(to) || joined.has(`${from}>${to}`)) continue;
    joined.add(`${from}>${to}`);
    links.push(optional<ChartLink>({ from, to }, { label: str(raw.label ?? raw.text, 30) }));
  }
  const direction = v.direction === 'right' || v.direction === 'across' ? 'right' : undefined;
  return optional<BoardBlock>({ kind: 'chart', id, nodes, links }, { title: str(v.title, 60), direction });
}

/** Axes that take in every point of the series, or undefined when there are no points to fit. */
function rangeOf(series: GraphSeries[]): { xMin: number; xMax: number; yMin: number; yMax: number } | undefined {
  const all = series.flatMap((s) => s.points);
  if (!all.length) return undefined;
  const fit = (values: number[]) => {
    const low = Math.min(...values);
    const high = Math.max(...values);
    // Start from zero when the values are all on one side of it and not far away.
    const min = low >= 0 && low <= high / 2 ? 0 : low;
    const max = high <= 0 && high >= low / 2 ? 0 : high;
    return max > min ? [min, max] : [min - 1, max + 1];
  };
  const [xMin, xMax] = fit(all.map((p) => p.x));
  const [yMin, yMax] = fit(all.map((p) => p.y));
  return { xMin, xMax, yMin, yMax };
}

let autoId = 0;

/**
 * Turns untrusted whiteboard tool arguments into a safe update. Anything
 * malformed is dropped and reported, so the model can correct itself.
 * `onBoard`, the blocks already showing, lets a change to an explorer leave
 * out which explorer it is.
 */
export function validateBoardUpdate(args: unknown, onBoard?: readonly BoardBlock[]): { update: BoardUpdate; errors: string[] } {
  const errors: string[] = [];
  const update: BoardUpdate = {};
  if (!isObj(args)) return { update, errors: ['Arguments must be an object.'] };

  if (args.clear === true) update.clear = true;
  const remove = strings(args.remove, MAX_BOARD_BLOCKS);
  if (remove) update.remove = remove;

  if (Array.isArray(args.add)) {
    const add: BoardBlock[] = [];
    args.add.slice(0, 8).forEach((raw, i) => {
      const why: string[] = [];
      const b = block(raw, `b${++autoId}`, onBoard, why);
      if (b) add.push(b);
      // Why, when there is a reason the tutor can act on.
      if (!b) errors.push(`add[${i}] was not a valid block and was skipped.${why.length ? ' ' + why.join(' ') : ''}`);
      else if (why.length) errors.push(`add[${i}]: ${why.join(' ')}`);
    });
    if (add.length) update.add = add;
  }

  if (typeof args.highlight === 'string') update.highlight = ID_RE.test(args.highlight) ? args.highlight : null;
  else if (args.highlight === null) update.highlight = null;

  return { update, errors };
}

// ---------- Tool schema (what the voice model sees) ----------

const pointSchema = {
  type: 'object',
  properties: { x: { type: 'number' }, y: { type: 'number' } },
  required: ['x', 'y'],
};

const colorSchema = { type: 'string', enum: [...BOARD_COLORS] };

/** What each explorer shows and can be set to, as the tutor is told it. */
const SIM_HELP = SIM_NAMES.map((name) => {
  const { topic, vars } = SIMS[name];
  const can = vars.map((v) => (v.options ? `${v.key} ${v.options.map((o, i) => `${i} ${o}`).join(', ')}` : `${v.key} ${v.min} to ${v.max} ${v.unit}`.trim()));
  return `"${name}" (${topic}; values: ${can.join('; ')})`;
}).join(', ');

const SIM_KEYS = [...new Set(SIM_NAMES.flatMap((name) => SIMS[name].vars.map((v) => v.key)))];

export const WHITEBOARD_TOOL = {
  name: 'whiteboard',
  description:
    'Update the whiteboard next to you. Blocks are laid out automatically and are drawn in front of the student, one after another, as you speak. In any text, wrap the one key term of a line in ==double equals== to mark it with a highlighter, e.g. "Current is the ==flow of charge==". The board is one page read from top to bottom: blocks go down it in the order you first add them, each drawing across the full width with what explains it written under it. Every explanation needs a drawn block (sim, flow, chart, labelled, panels, diagram, graph, number_line or table), not only text. Never use emoji anywhere: draw the thing and write its name. Keep text short. Re-using an id replaces that block, so you can build a diagram up step by step.',
  parametersJsonSchema: {
    type: 'object',
    properties: {
      clear: { type: 'boolean', description: 'Wipe the board first. The app wipes it by itself when you start the next goal, so only do this where your instructions say to.' },
      remove: { type: 'array', items: { type: 'string' }, description: 'Ids of blocks to remove.' },
      highlight: {
        type: 'string',
        description: 'Id of one block to glow while you talk about it. Empty string to clear the highlight.',
      },
      add: {
        type: 'array',
        description: 'Blocks to add, at most 8 per call.',
        items: {
          type: 'object',
          properties: {
            kind: {
              type: 'string',
              enum: ['heading', 'text', 'math', 'list', 'callout', 'table', 'number_line', 'graph', 'diagram', 'panels', 'flow', 'chart', 'labelled', 'notes', 'textbook', 'choice', 'sim', 'formula_explorer', 'graph_explorer', 'process', 'sentence', 'sort', 'order'],
              description:
                'panels: kinds, cases or examples side by side. flow: a process, cause and effect, or a cycle, as steps joined by arrows, one after another. chart: a flowchart that branches (a question in a diamond, with arrows for "yes" and "no"), a tree that sorts things into kinds (matter into pure substances and mixtures, and those into theirs), or a map of how ideas connect. labelled: one thing in the middle with what goes in, comes out or belongs to it on either side. notes: the lines the student should copy down for the goal you are teaching, in plain words. textbook: the words of the textbook, written under the notes, each line "Term: its definition as the textbook gives it", for exam answers. choice: a question you are asking, with 2 to 4 short answers the student can tap instead of saying one. sim: an explorer, a moving scene with sliders the student plays with, which works out the answer as the values change (see sim). EXPLORERS FOR ANY SUBJECT, which you fill in yourself: formula_explorer: any formula with a slider for each quantity in it; the board works out the answer, shows the working with the numbers put in, and draws how the answer follows the slider being moved (simple interest, area of a circle, speed, density, pressure, moles, profit). graph_explorer: one to three curves y = ... whose numbers are sliders, to see how changing one changes the shape (y = m*x + c, y = a*x^2 + b*x + c, y = a*sin(x), demand and supply). process: the stages of a process or cycle shown one at a time, a dot travelling from one to the next with what happens at each (digestion, the water cycle, how a bill becomes a law, photosynthesis, extracting a metal, the steps of a method); send it again with stage set to move it on. sentence: one sentence with each word coloured by its job, in up to four forms it changes between (active and passive; present, past and future; direct and reported speech); send it again with form set to switch. FOR PRACTICE ONLY: sort: items for the student to put into 2 or 3 groups; order: steps or events for the student to put in order. The app checks what the student did and tells you how they got on.',
            },
            id: { type: 'string', description: 'Short unique id, e.g. "def1".' },
            sim: {
              type: 'string',
              enum: [...SIM_NAMES],
              description: `sim: which explorer. Use one in place of a drawing whenever you teach the idea it shows: ${SIM_HELP}.`,
            },
            values: {
              type: 'object',
              properties: Object.fromEntries(SIM_KEYS.map((key) => [key, { type: 'number' }])),
              description:
                'sim: what to set it to; an option by its number. Leave out what should stay as it is. To show what changing one thing does, send the same sim again with the same id and only that value changed: the scene moves to it in front of the student.',
            },
            text: { type: 'string', description: 'heading, text, callout, the question of a choice, and the instruction of a sort or order ("Sort these into living and non-living"). Inline maths goes between $...$.' },
            formula: {
              type: 'string',
              description: 'formula_explorer, required: the formula with its answer named before "=", using the vars keys, * for times, / for divide, ^ for powers, sqrt(), and sin/cos/tan in degrees: "SI = P*R*T/100", "A = pi*r^2", "v = u + a*t".',
            },
            unit: { type: 'string', description: 'formula_explorer: the unit of the answer, e.g. "₹", "cm²", "m/s".' },
            formulas: {
              type: 'array',
              items: { type: 'string' },
              description: 'graph_explorer, required: the curves to draw, 1 to 3, each "y = ..." in x and the vars keys (every slider must appear in a curve), e.g. ["y = m*x + c"] or ["y = a*x^2"]. Set xMin, xMax, yMin, yMax so the interesting part shows.',
            },
            vars: {
              type: 'array',
              description:
                'formula_explorer and graph_explorer: 1 to 4 sliders. Each: key (the letter in the formula), label (what it is, in words), unit, min, max, step, value (where it starts). To show what changing one does, send the same explorer again with the same id and only that slider with its new value ({key, value}): it moves there in front of the student.',
              items: {
                type: 'object',
                properties: {
                  key: { type: 'string' },
                  label: { type: 'string' },
                  unit: { type: 'string' },
                  min: { type: 'number' },
                  max: { type: 'number' },
                  step: { type: 'number' },
                  value: { type: 'number' },
                },
                required: ['key'],
              },
            },
            stages: {
              type: 'array',
              description: 'process: 2 to 8 stages in order. Each: label (1 to 3 words) and text (what happens at this stage, in one or two short sentences).',
              items: { type: 'object', properties: { label: { type: 'string' }, text: { type: 'string' } }, required: ['label'] },
            },
            stage: {
              type: 'integer',
              description: 'process: which stage to show, from 1. Put it up at 1, then send the same id with the next stage as you explain each one.',
            },
            forms: {
              type: 'array',
              description:
                'sentence: 1 to 4 forms of one sentence. Each: label ("Active", "Passive", "Past tense") and words, in order, each with its role ("subject", "verb", "helping verb", "object", "adjective", "adverb", "preposition", "conjunction", "article"; in Hindi कर्ता, कर्म, क्रिया). Give a phrase that moves together as one word ("the letter").',
              items: {
                type: 'object',
                properties: {
                  label: { type: 'string' },
                  words: {
                    type: 'array',
                    items: { type: 'object', properties: { text: { type: 'string' }, role: { type: 'string' } }, required: ['text'] },
                  },
                },
                required: ['words'],
              },
            },
            form: { type: 'integer', description: 'sentence: which form to show, from 1. Send the same id with another form to switch: the words move to their new places.' },
            groups: {
              type: 'array',
              description: 'sort: 2 or 3 groups, each with its name and the items that belong in it (3 to 10 items in all; short, each in one group only). The app mixes them up for the student.',
              items: { type: 'object', properties: { name: { type: 'string' }, items: { type: 'array', items: { type: 'string' } } }, required: ['name', 'items'] },
            },
            options: {
              type: 'array',
              items: { type: 'string' },
              description: 'choice: 2 to 4 short possible answers, each a few words, in any order. Never say or mark which one is right.',
            },
            latex: { type: 'string', description: 'math: a LaTeX formula, e.g. "\\frac{a}{b}" or "\\ce{2H2 + O2 -> 2H2O}".' },
            items: { type: 'array', items: { type: 'string' }, description: 'list items (inline $maths$ allowed). order: 3 to 7 steps or events in the RIGHT order; the app mixes them up for the student.' },
            ordered: { type: 'boolean', description: 'list: numbered steps.' },
            tone: {
              type: 'string',
              enum: [...CALLOUT_TONES],
              description: 'callout style. "why" is for saying why the lesson or idea matters. "problem" poses the everyday puzzle or question a goal answers. "apply" shows where the idea is used, or uses it to solve something.',
            },
            headers: { type: 'array', items: { type: 'string' }, description: 'table column headers (max 6).' },
            rows: { type: 'array', items: { type: 'array', items: { type: 'string' } }, description: 'table rows.' },
            min: { type: 'number', description: 'number_line start.' },
            max: { type: 'number', description: 'number_line end.' },
            step: { type: 'number', description: 'number_line tick spacing.' },
            marks: {
              type: 'array',
              description: 'number_line points to mark.',
              items: { type: 'object', properties: { value: { type: 'number' }, label: { type: 'string' } }, required: ['value'] },
            },
            xMin: { type: 'number' },
            xMax: { type: 'number' },
            yMin: { type: 'number' },
            yMax: { type: 'number' },
            xLabel: { type: 'string' },
            yLabel: { type: 'string' },
            series: {
              type: 'array',
              description: 'graph: data in graph units. style "line" joins points; "points" plots dots.',
              items: {
                type: 'object',
                properties: {
                  points: { type: 'array', items: pointSchema },
                  style: { type: 'string', enum: ['line', 'points'] },
                  color: colorSchema,
                  label: { type: 'string' },
                },
                required: ['points'],
              },
            },
            panels: {
              type: 'array',
              description: 'panels: 2 to 4 things set side by side, e.g. the three ways heat travels, or solid, liquid and gas.',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string', description: 'Its name, 1 to 3 words.' },
                  text: { type: 'string', description: 'One short line about it.' },
                  color: colorSchema,
                },
                required: ['title'],
              },
            },
            steps: {
              type: 'array',
              description: 'flow: 2 to 6 steps in order, e.g. seed, seedling, plant, flower; or water, vapour, cloud, rain with loop.',
              items: {
                type: 'object',
                properties: {
                  label: { type: 'string', description: 'The step, 1 to 3 words.' },
                  note: { type: 'string', description: 'A few words under the step.' },
                  then: { type: 'string', description: 'What happens on the way to the next step, 1 or 2 words written along the arrow, e.g. "evaporation".' },
                },
                required: ['label'],
              },
            },
            loop: { type: 'boolean', description: 'flow or process: the last step leads back to the first, making a cycle.' },
            nodes: {
              type: 'array',
              description: 'chart: 2 to 12 boxes. The app lays them out, from the top down: give no positions.',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string', description: 'Short id, used by links.' },
                  text: { type: 'string', description: 'What the box says, 1 to 6 words.' },
                  shape: { type: 'string', enum: [...CHART_SHAPES], description: 'box (the default), round for a start or an end, diamond for a question, circle, or note for an aside.' },
                  color: colorSchema,
                },
                required: ['id', 'text'],
              },
            },
            links: {
              type: 'array',
              description: 'chart: arrows between boxes, by their ids, with a word or two along an arrow if it needs one ("yes", "no", "heat").',
              items: {
                type: 'object',
                properties: { from: { type: 'string' }, to: { type: 'string' }, label: { type: 'string' } },
                required: ['from', 'to'],
              },
            },
            direction: { type: 'string', enum: ['down', 'right'], description: 'chart: from the top down (the default), or from left to right.' },
            points: {
              type: 'array',
              items: { type: 'string' },
              description:
                'notes: the lines of the notes, each a complete statement of at most twelve words (inline $maths$ allowed). Use one notes block for a goal, with the same id every time, and send it with all its lines so far and the new one last: only the new line is written. textbook: lines "Term: the definition as the textbook words it", grown the same way under one id for the goal.',
            },
            title: { type: 'string', description: 'labelled: the name of the thing in the middle. notes: a heading for them, if "Notes" will not do. chart: a title over it. Explorers: their title, a few words naming what it shows.' },
            labels: {
              type: 'array',
              description:
                'labelled: up to 6 things around the middle. For what goes in and what comes out (photosynthesis: sunlight, water and carbon dioxide in; oxygen and glucose out) put inputs on the left with arrow "in" and outputs on the right with arrow "out". For parts or properties use arrow "none".',
              items: {
                type: 'object',
                properties: {
                  text: { type: 'string', description: 'The label, a few words.' },
                  side: { type: 'string', enum: ['left', 'right'] },
                  arrow: { type: 'string', enum: ['in', 'out', 'none'] },
                },
                required: ['text'],
              },
            },
            caption: { type: 'string', description: 'diagram, flow, sim or explorer caption.' },
            shapes: {
              type: 'array',
              description: `diagram shapes on a ${DIAGRAM_WIDTH}x${DIAGRAM_HEIGHT} canvas, origin top-left, y grows downward. Draw big: use most of the canvas with a 20px margin. Draw the whole thing happening, not just the things: what goes in, what it passes through, and every part of what comes out, each named. Label things with text shapes placed just outside the figure (size 14). Recipes: triangle = polygon of 3 points + a text label at each vertex; angle or force = line with arrow; ray diagram = lines with arrow for rays, a vertical line for the mirror or lens, dashed line for the principal axis; circuit = rect/line segments with text labels; process or cycle = rects with label joined by arrow lines; dispersion of white light = a polygon triangle for the prism, a line with arrow for the white light going into its left face, then seven lines with arrows that leave its right face and go on out past the prism, spreading apart, coloured red, orange, yellow, green, blue, indigo and violet from the top down, each named with a text just past its arrow. To add to a diagram, send it again with the same id and all its shapes. pie/bar show fractions: parts equal slices, shaded of them coloured.`,
              items: {
                type: 'object',
                properties: {
                  type: { type: 'string', enum: ['circle', 'rect', 'line', 'polygon', 'text', 'pie', 'bar'] },
                  x: { type: 'number' },
                  y: { type: 'number' },
                  r: { type: 'number' },
                  w: { type: 'number' },
                  h: { type: 'number' },
                  x1: { type: 'number' },
                  y1: { type: 'number' },
                  x2: { type: 'number' },
                  y2: { type: 'number' },
                  points: { type: 'array', items: pointSchema, description: 'polygon only: its corners, three or more ({x, y} each); a prism is a triangle of three' },
                  text: { type: 'string' },
                  label: { type: 'string' },
                  size: { type: 'number' },
                  parts: { type: 'integer' },
                  shaded: { type: 'integer' },
                  filled: { type: 'boolean' },
                  arrow: { type: 'boolean' },
                  dashed: { type: 'boolean' },
                  color: colorSchema,
                },
                required: ['type'],
              },
            },
          },
          required: ['kind', 'id'],
        },
      },
    },
  },
};
