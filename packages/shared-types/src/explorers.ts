// Explorers and activities the tutor makes for any subject. The explorers in
// sims.ts are drawn by hand, one idea each; these are filled in by the tutor:
//
// - formula_explorer: any formula with a slider for each thing in it, the
//   answer worked out as they move, and how the answer follows one of them.
// - graph_explorer: one to three curves y = f(x) whose numbers are sliders.
// - process: the stages of a process or cycle, played one at a time.
// - sentence: a sentence with each word coloured by its job, shown in up to
//   four forms (active and passive, three tenses) that it moves between.
// - sort and order: for practice, items to put into groups or into order,
//   which the app checks.
//
// While the tutor explains, the student watches; their turn with these comes
// in practice.

import { compileExpr, splitFormula } from './expr.js';

/** A slider of a formula or graph explorer. */
export interface ExplorerVar {
  key: string;
  label: string;
  unit?: string;
  min: number;
  max: number;
  step: number;
  value: number;
}

export interface ProcessStage {
  label: string;
  text?: string;
}

export interface SentenceWord {
  text: string;
  /** Its job in the sentence ("subject", "verb", "object", "helping verb"); none for a word that only joins. */
  role?: string;
}

export interface SentenceForm {
  label: string;
  words: SentenceWord[];
}

export interface SortGroup {
  name: string;
  items: string[];
}

export type ExplorerBlock =
  | { kind: 'formula_explorer'; id: string; title?: string; formula: string; unit?: string; vars: ExplorerVar[]; caption?: string }
  | {
      kind: 'graph_explorer';
      id: string;
      title?: string;
      formulas: string[];
      vars: ExplorerVar[];
      xMin: number;
      xMax: number;
      yMin: number;
      yMax: number;
      xLabel?: string;
      yLabel?: string;
      caption?: string;
    }
  | { kind: 'process'; id: string; title?: string; stages: ProcessStage[]; loop?: boolean; stage?: number; caption?: string }
  | { kind: 'sentence'; id: string; title?: string; forms: SentenceForm[]; form?: number; caption?: string }
  | { kind: 'sort'; id: string; text?: string; groups: SortGroup[] }
  | { kind: 'order'; id: string; text?: string; items: string[] };

export type ExplorerKind = ExplorerBlock['kind'];

export const EXPLORER_KINDS: readonly ExplorerKind[] = ['formula_explorer', 'graph_explorer', 'process', 'sentence', 'sort', 'order'];
/** What the student watches as the tutor explains, then uses in practice. */
export const SHOWN_KINDS: ReadonlySet<string> = new Set(['formula_explorer', 'graph_explorer', 'process', 'sentence']);
/** Activities: put to the student in practice, like a question. */
export const ACTIVITY_KINDS: ReadonlySet<string> = new Set(['sort', 'order']);

export const isExplorerKind = (kind: unknown): kind is ExplorerKind => typeof kind === 'string' && (EXPLORER_KINDS as readonly string[]).includes(kind);

/** Other names the model may give them. */
export const EXPLORER_ALIASES: Record<string, ExplorerKind> = {
  calculator: 'formula_explorer',
  formula_sim: 'formula_explorer',
  slider: 'formula_explorer',
  sliders: 'formula_explorer',
  function_explorer: 'graph_explorer',
  graph_sim: 'graph_explorer',
  plot: 'graph_explorer',
  function_graph: 'graph_explorer',
  stepper: 'process',
  process_explorer: 'process',
  cycle_explorer: 'process',
  animated_process: 'process',
  sentence_explorer: 'sentence',
  grammar: 'sentence',
  classify: 'sort',
  sorting: 'sort',
  categorize: 'sort',
  categorise: 'sort',
  group: 'sort',
  ordering: 'order',
  arrange: 'order',
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const str = (v: unknown, max: number): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const s = v.trim().slice(0, max);
  return s || undefined;
};
const strings = (v: unknown, most: number, max: number): string[] => (Array.isArray(v) ? v.map((s) => str(s, max)).filter((s): s is string => !!s).slice(0, most) : []);

const KEY_RE = /^[A-Za-z][A-Za-z0-9_]{0,11}$/;

function snapTo(v: ExplorerVar, value: number): number {
  const stepped = v.min + Math.round((value - v.min) / v.step) * v.step;
  return Math.min(v.max, Math.max(v.min, Number(stepped.toFixed(6))));
}

/**
 * The sliders the tutor sent. A slider sent with only its key and a value is a
 * change to one already up (in `was`); anything else needs its range.
 */
function cleanVars(raw: unknown, was: readonly ExplorerVar[] | undefined, errors: string[], values?: unknown): ExplorerVar[] {
  // A change may also come as values by key, the way the hand-drawn explorers take it.
  const changes: Obj[] = isObj(values) ? Object.entries(values).map(([key, value]) => ({ key, value })) : [];
  const list: Obj[] = [...(Array.isArray(raw) ? raw.filter(isObj) : []), ...changes.filter((c) => !(Array.isArray(raw) && raw.some((r) => isObj(r) && r.key === c.key)))].slice(0, 4);
  const out: ExplorerVar[] = [];
  for (const r of list) {
    const key = typeof r.key === 'string' ? r.key.trim() : typeof r.name === 'string' ? r.name.trim() : '';
    if (!KEY_RE.test(key) || out.some((v) => v.key === key)) {
      errors.push(`A slider needs a short key of letters, like "P" or "rate" (got "${key}").`);
      continue;
    }
    const old = was?.find((v) => v.key === key);
    const min = num(r.min) ? r.min : old?.min;
    const max = num(r.max) ? r.max : old?.max;
    if (min === undefined || max === undefined || !(max > min)) {
      errors.push(`Slider "${key}" needs a min and a max, with max bigger.`);
      continue;
    }
    const span = max - min;
    let step = num(r.step) && r.step > 0 ? r.step : (old?.step ?? 0);
    if (!(step > 0) || span / step > 1000) step = niceStep(span);
    const v: ExplorerVar = {
      key,
      label: str(r.label, 40) ?? old?.label ?? key,
      min,
      max,
      step,
      value: 0,
    };
    const unit = str(r.unit, 12) ?? old?.unit;
    if (unit) v.unit = unit;
    v.value = snapTo(v, num(r.value) ? r.value : (old?.value ?? min + span / 2));
    out.push(v);
  }
  return out;
}

/** A step that gives a slider about a hundred stops: 1, 2 or 5 times a power of ten. */
function niceStep(span: number): number {
  const raw = span / 100;
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? p * 10;
}

/** Sliders sent again: those sent take the place of the same ones, the rest stay. */
function mergeVars(old: readonly ExplorerVar[], incoming: readonly ExplorerVar[]): ExplorerVar[] {
  const byKey = new Map(incoming.map((v) => [v.key, v]));
  const merged = old.map((v) => byKey.get(v.key) ?? v);
  return [...merged, ...incoming.filter((v) => !old.some((o) => o.key === v.key))].slice(0, 4);
}

/**
 * Reads a block of one of these kinds from what the model sent. `there` is
 * the block of the same kind already on the board under that id, if any: what
 * the tutor leaves out of a change is taken from it. Null, with the reason in
 * `errors`, if it cannot be shown.
 */
export function explorerBlock(kind: ExplorerKind, v: Obj, id: string, there: ExplorerBlock | undefined, errors: string[]): ExplorerBlock | null {
  const caption = str(v.caption, 120);
  const title = str(v.title, 60);
  switch (kind) {
    case 'formula_explorer': {
      const was = there?.kind === 'formula_explorer' ? there : undefined;
      const formula = str(v.formula, 200) ?? str(v.equation, 200) ?? str(v.expr, 200) ?? was?.formula;
      if (!formula) return fail(errors, 'formula_explorer needs a formula, like "SI = P*R*T/100".');
      const vars = mergeVars(formula === was?.formula ? was.vars : [], cleanVars(v.vars, was?.vars, errors, v.values));
      if (!vars.length) return fail(errors, 'formula_explorer needs vars: a slider for each letter in the formula.');
      const { rhs } = splitFormula(formula);
      const read = compileExpr(rhs, vars.map((x) => x.key));
      if ('error' in read) return fail(errors, `formula_explorer "${formula}": ${read.error}`);
      return tidyBlock({ kind, id, title: title ?? was?.title, formula, unit: str(v.unit, 12) ?? was?.unit, vars, caption: caption ?? was?.caption });
    }
    case 'graph_explorer': {
      const was = there?.kind === 'graph_explorer' ? there : undefined;
      const listed = Array.isArray(v.formulas) ? v.formulas : Array.isArray(v.equations) ? v.equations : [v.formula ?? v.equation ?? v.function ?? v.curve];
      let sent = strings(listed, 3, 160);
      // Sent without its curve, but with the curve named in its words ("Graph of y = x² − x − 2"): that is the curve.
      if (!sent.length && !was) sent = curveIn([v.caption, v.title, v.text]);
      const formulas = sent.length ? sent : (was?.formulas ?? []);
      if (!formulas.length) return fail(errors, 'graph_explorer was not shown: it needs formulas, the curves to draw written with x and the slider keys, like formulas: ["y = a*x^2 + b*x + c"]. Send it again with formulas.');
      const allVars = mergeVars(was && sameList(formulas, was.formulas) ? was.vars : [], cleanVars(v.vars, was?.vars, errors, v.values));
      const used = new Set<string>();
      for (const f of formulas) {
        const read = compileExpr(splitFormula(f).rhs, ['x', ...allVars.map((x) => x.key)]);
        if ('error' in read) return fail(errors, `graph_explorer "${f}": ${read.error}`);
        read.uses.forEach((k) => used.add(k));
      }
      // A slider that no curve uses would move nothing.
      const vars = allVars.filter((x) => used.has(x.key));
      const xMin = num(v.xMin) ? v.xMin : (was?.xMin ?? -5);
      const xMax = num(v.xMax) ? v.xMax : (was?.xMax ?? 5);
      if (!(xMax > xMin)) return fail(errors, 'graph_explorer needs xMax above xMin.');
      // Without a height given, the graph is as tall as its curves need, with the x-axis in view.
      const span = num(v.yMin) && num(v.yMax) ? null : heights(formulas, vars, xMin, xMax);
      const yMin = num(v.yMin) ? v.yMin : (was?.yMin ?? span?.[0] ?? -10);
      const yMax = num(v.yMax) ? v.yMax : (was?.yMax ?? span?.[1] ?? 10);
      if (!(yMax > yMin)) return fail(errors, 'graph_explorer needs yMax above yMin.');
      return tidyBlock({
        kind,
        id,
        title: title ?? was?.title,
        formulas,
        vars,
        xMin,
        xMax,
        yMin,
        yMax,
        xLabel: str(v.xLabel, 30) ?? was?.xLabel,
        yLabel: str(v.yLabel, 30) ?? was?.yLabel,
        caption: caption ?? was?.caption,
      });
    }
    case 'process': {
      const was = there?.kind === 'process' ? there : undefined;
      const raw = Array.isArray(v.stages) ? v.stages : Array.isArray(v.steps) ? v.steps : undefined;
      const sent = (raw ?? [])
        .map((s) => (typeof s === 'string' ? { label: s } : isObj(s) ? s : null))
        .filter((s): s is Obj => !!s)
        .map((s): ProcessStage | null => {
          const label = str(s.label, 40) ?? str(s.title, 40) ?? str(s.name, 40);
          if (!label) return null;
          const text = str(s.text, 200) ?? str(s.detail, 200) ?? str(s.note, 200) ?? str(s.description, 200);
          return text ? { label, text } : { label };
        })
        .filter((s): s is ProcessStage => !!s)
        .slice(0, 8);
      const stages = sent.length ? sent : (was?.stages ?? []);
      if (stages.length < 2) return fail(errors, 'process needs 2 to 8 stages, each with a label.');
      const at = num(v.stage) ? v.stage : num(v.step) && !raw ? v.step : was?.stage;
      const stage = at === undefined ? undefined : Math.min(stages.length, Math.max(1, Math.round(at)));
      const loop = typeof v.loop === 'boolean' ? v.loop : was?.loop;
      return tidyBlock({ kind, id, title: title ?? was?.title, stages, loop: loop || undefined, stage, caption: caption ?? was?.caption });
    }
    case 'sentence': {
      const was = there?.kind === 'sentence' ? there : undefined;
      const forms = (Array.isArray(v.forms) ? v.forms : [])
        .filter(isObj)
        .map((f): SentenceForm | null => {
          const words = (Array.isArray(f.words) ? f.words : Array.isArray(f.parts) ? f.parts : [])
            .map((w) => (typeof w === 'string' ? { text: w } : isObj(w) ? w : null))
            .filter((w): w is Obj => !!w)
            .map((w): SentenceWord | null => {
              const text = str(w.text, 40) ?? str(w.word, 40);
              if (!text) return null;
              const role = str(w.role, 20);
              return role ? { text, role } : { text };
            })
            .filter((w): w is SentenceWord => !!w)
            .slice(0, 16);
          return words.length ? { label: str(f.label, 30) ?? str(f.name, 30) ?? '', words } : null;
        })
        .filter((f): f is SentenceForm => !!f)
        .slice(0, 4);
      const all = forms.length ? forms : (was?.forms ?? []);
      if (!all.length) return fail(errors, 'sentence needs forms: each a label and its words, each word with its role.');
      const at = num(v.form) ? v.form : was?.form;
      const form = at === undefined ? undefined : Math.min(all.length, Math.max(1, Math.round(at)));
      return tidyBlock({ kind, id, title: title ?? was?.title, forms: all, form, caption: caption ?? was?.caption });
    }
    case 'sort': {
      const groups = (Array.isArray(v.groups) ? v.groups : [])
        .filter(isObj)
        .map((g) => ({ name: str(g.name, 30) ?? str(g.title, 30) ?? str(g.label, 30) ?? '', items: strings(g.items, 6, 40) }))
        .filter((g) => g.name && g.items.length)
        .slice(0, 3);
      // An item in two groups cannot be sorted: it is left out.
      const seen = new Map<string, number>();
      for (const g of groups) for (const item of g.items) seen.set(item.toLowerCase(), (seen.get(item.toLowerCase()) ?? 0) + 1);
      const clean = groups.map((g) => ({ ...g, items: g.items.filter((item) => seen.get(item.toLowerCase()) === 1) })).filter((g) => g.items.length);
      const count = clean.reduce((n, g) => n + g.items.length, 0);
      if (clean.length < 2 || count < 3) return fail(errors, 'sort needs 2 or 3 groups, each with a name and the items that belong in it (3 to 10 items in all).');
      return tidyBlock({ kind, id, text: str(v.text, 200), groups: trimTo(clean, 10) });
    }
    case 'order': {
      const items = [...new Set(strings(v.items, 7, 80))];
      if (items.length < 3) return fail(errors, 'order needs 3 to 7 items, sent in the right order.');
      return tidyBlock({ kind, id, text: str(v.text, 200), items });
    }
  }
}

/** The curves named in a graph's words, "y = ..." that can be drawn, or none. */
function curveIn(texts: unknown[]): string[] {
  for (const t of texts) {
    if (typeof t !== 'string') continue;
    const m = /\by\s*=\s*([^,;:\n]+)/.exec(t);
    if (!m) continue;
    // Words after the curve ("y = 2x + 1 for each hour") are dropped one at a time until what is left can be drawn.
    const words = m[1].trim().replace(/[.)\s]+$/, '').split(/\s+/);
    for (let n = words.length; n > 0; n--) {
      const rhs = words.slice(0, n).join(' ');
      if (!('error' in compileExpr(rhs, ['x']))) return [`y = ${rhs}`];
    }
  }
  return [];
}

/** How low and how high the curves go between xMin and xMax, with room around them and 0 in view. */
function heights(formulas: string[], vars: ExplorerVar[], xMin: number, xMax: number): [number, number] | null {
  const at: Record<string, number> = Object.fromEntries(vars.map((x) => [x.key, x.value]));
  let lo = 0;
  let hi = 0;
  for (const f of formulas) {
    const read = compileExpr(splitFormula(f).rhs, ['x', ...vars.map((x) => x.key)]);
    if ('error' in read) continue;
    for (let i = 0; i <= 100; i++) {
      const y = read.fn({ ...at, x: xMin + ((xMax - xMin) * i) / 100 });
      if (Number.isFinite(y)) {
        lo = Math.min(lo, y);
        hi = Math.max(hi, y);
      }
    }
  }
  if (!(hi > lo)) return null;
  const pad = (hi - lo) * 0.1;
  // Rounded outwards to a tidy number, so the curve is never cut off.
  const step = (n: number) => 10 ** Math.floor(Math.log10(Math.max(Math.abs(n), 1)));
  const bottom = lo < 0 ? Math.floor((lo - pad) / step(lo - pad)) * step(lo - pad) : -1;
  const top = hi > 0 ? Math.ceil((hi + pad) / step(hi + pad)) * step(hi + pad) : 1;
  return [Math.min(-1, bottom), Math.max(1, top)];
}

function fail(errors: string[], why: string): null {
  errors.push(why);
  return null;
}

const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** At most `most` items in all, taken a group at a time so each group keeps some. */
function trimTo(groups: SortGroup[], most: number): SortGroup[] {
  const out = groups.map((g) => ({ name: g.name, items: [] as string[] }));
  let n = 0;
  for (let i = 0; n < most; i++) {
    let any = false;
    groups.forEach((g, k) => {
      if (n < most && i < g.items.length) {
        out[k].items.push(g.items[i]);
        n++;
        any = true;
      }
    });
    if (!any) break;
  }
  return out;
}

/** Leaves out the fields that are not set, so blocks compare and print cleanly. */
function tidyBlock<T extends Obj>(b: T): T {
  return Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined)) as T;
}

/**
 * Whether `incoming`, under a new id, is the explorer `old` set again: the
 * same formula, curves, stages or sentence. Activities are never the same:
 * each is a new question.
 */
export function sameExplorer(old: ExplorerBlock, incoming: ExplorerBlock): boolean {
  if (old.kind !== incoming.kind) return false;
  if (old.kind === 'formula_explorer' && incoming.kind === 'formula_explorer') return splitFormula(old.formula).rhs === splitFormula(incoming.formula).rhs;
  if (old.kind === 'graph_explorer' && incoming.kind === 'graph_explorer') return sameList(old.formulas, incoming.formulas);
  if (old.kind === 'process' && incoming.kind === 'process') return sameList(old.stages.map((s) => s.label), incoming.stages.map((s) => s.label));
  if (old.kind === 'sentence' && incoming.kind === 'sentence') return sameList(old.forms.map((f) => f.label), incoming.forms.map((f) => f.label));
  return false;
}

/**
 * An explorer sent again: what is sent takes the place of what was there, and
 * sliders not sent keep their values. (A block sent with the same id is read
 * against the one already up, so what it leaves out is filled in already.)
 */
export function mergedExplorer(old: ExplorerBlock, incoming: ExplorerBlock): ExplorerBlock {
  if ((old.kind === 'formula_explorer' && incoming.kind === 'formula_explorer') || (old.kind === 'graph_explorer' && incoming.kind === 'graph_explorer')) {
    return { ...old, ...incoming, vars: mergeVars(old.vars, incoming.vars) } as ExplorerBlock;
  }
  return { ...old, ...incoming } as ExplorerBlock;
}

/** The right group of each item of a sort, by the item's text. */
export function sortKey(block: Extract<ExplorerBlock, { kind: 'sort' }>): Map<string, number> {
  return new Map(block.groups.flatMap((g, i) => g.items.map((item) => [item, i] as const)));
}
