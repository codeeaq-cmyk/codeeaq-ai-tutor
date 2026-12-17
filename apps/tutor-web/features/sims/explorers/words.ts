import { compileExpr, formulaText, numberText, splitFormula, type ExplorerBlock, type ExplorerVar } from "@codeeaq/shared-types";

// What the explorers the tutor fills in say: the answer and its working, what
// a change did in plain words, and what the tutor is told when the student
// uses one. Kept apart from the drawing so it can be tested on its own.

export type Values = Record<string, number>;
type FormulaBlock = Extract<ExplorerBlock, { kind: "formula_explorer" }>;
type GraphBlock = Extract<ExplorerBlock, { kind: "graph_explorer" }>;
type SentenceBlock = Extract<ExplorerBlock, { kind: "sentence" }>;
type SortBlock = Extract<ExplorerBlock, { kind: "sort" }>;
type OrderBlock = Extract<ExplorerBlock, { kind: "order" }>;

export const valuesOf = (vars: readonly ExplorerVar[]): Values => Object.fromEntries(vars.map((v) => [v.key, v.value]));

/** A slider's value with its unit, a rupee sign in front. */
export function withUnit(value: number, unit?: string): string {
  const n = numberText(value);
  if (!unit) return n;
  return unit === "₹" || unit === "$" || unit === "Rs" ? `${unit}${n}` : unit === "%" || unit === "°" ? `${n}${unit}` : `${n} ${unit}`;
}

/** The formula as a function of its sliders, or null if it cannot be read (the board checked it, so this is rare). */
export function formulaFn(block: FormulaBlock) {
  const read = compileExpr(splitFormula(block.formula).rhs, block.vars.map((v) => v.key));
  return "error" in read ? null : read.fn;
}

/** The answer of a formula explorer at `values`, and its working with the numbers put in. */
export function formulaResult(block: FormulaBlock, values: Values): { name: string; value: number; text: string; working: string } {
  const { name, rhs } = splitFormula(block.formula);
  const value = formulaFn(block)?.(values) ?? NaN;
  const answer = name || block.title || "Answer";
  return {
    name: answer,
    value,
    text: withUnit(value, block.unit),
    working: `${answer} = ${formulaText(rhs, values)} = ${withUnit(value, block.unit)}`,
  };
}

/** How many times as big: "doubled", "halved", or none when it is not a simple number of times. */
function times(k: number): string | null {
  const near = (a: number) => Math.abs(k - a) < 0.015 * a;
  if (near(2)) return "doubled";
  if (near(3)) return "tripled";
  if (near(4)) return "became 4 times as big";
  if (near(0.5)) return "halved";
  if (near(1 / 3)) return "fell to a third";
  if (near(0.25)) return "fell to a quarter";
  return null;
}

/**
 * What a change did to the answer, in plain words. With one slider moved, it
 * says how the answer followed it: in step, the other way, or with its square.
 */
export function formulaInsight(block: FormulaBlock, before: Values | null, now: Values): string {
  const r1 = formulaResult(block, now);
  if (!before) return `Each slider changes one thing in the formula. Watch how ${r1.name} changes when one of them moves.`;
  const moved = block.vars.filter((v) => before[v.key] !== now[v.key]);
  if (!moved.length) return `Each slider changes one thing in the formula. Watch how ${r1.name} changes when one of them moves.`;
  const r0 = formulaResult(block, before);
  const was = `${r0.text} → ${r1.text}`;
  if (moved.length > 1) return `${moved.map((v) => v.label).join(" and ")} changed together, so ${r1.name} went from ${was}.`;
  const v = moved[0];
  const a = before[v.key];
  const b = now[v.key];
  const thing = `${v.label} (${v.key})`;
  const change = `${withUnit(a, v.unit)} → ${withUnit(b, v.unit)}`;
  if (!Number.isFinite(r1.value) || !Number.isFinite(r0.value)) return `${thing} went ${change}, and ${r1.name} cannot be worked out there.`;
  if (r0.value === r1.value) return `${thing} went ${change}, but ${r1.name} stayed at ${r1.text}: it does not depend on ${v.key} here.`;
  if (a === 0 || r0.value === 0) return `${thing} went ${change}, so ${r1.name} went ${was}.`;
  const k = b / a;
  const out = r1.value / r0.value;
  const close = (x: number, y: number) => Math.abs(x - y) < 0.015 * Math.abs(y);
  const cause = times(k);
  const effect = times(out);
  const lead = cause ? `${thing} ${cause} (${change})` : `${thing} went ${b > a ? "up" : "down"} (${change})`;
  if (close(out, k)) return `${lead}, so ${r1.name} ${effect ?? `went ${b > a ? "up" : "down"} by the same factor`} too (${was}). ${r1.name} goes up and down in step with ${v.key}.`;
  if (close(out, 1 / k)) return `${lead}, so ${r1.name} ${effect ?? `went ${b > a ? "down" : "up"} by the same factor`} (${was}). When ${v.key} goes up, ${r1.name} comes down in the same proportion.`;
  if (close(out, k * k)) return `${lead}, so ${r1.name} ${effect ?? "changed by the square of that"} (${was}). ${r1.name} follows the square of ${v.key}.`;
  return `${lead}, so ${r1.name} went ${r1.value > r0.value ? "up" : "down"} (${was}).`;
}

/** What the tutor is told when the student moved a formula explorer's sliders. */
export function formulaReport(block: FormulaBlock, told: Values, now: Values): string | null {
  const moved = block.vars.filter((v) => told[v.key] !== now[v.key]);
  if (!moved.length) return null;
  const kept = block.vars.filter((v) => told[v.key] === now[v.key]);
  const r0 = formulaResult(block, told);
  const r1 = formulaResult(block, now);
  const what = moved.map((v) => `${v.label} (${v.key}) ${withUnit(told[v.key], v.unit)} → ${withUnit(now[v.key], v.unit)}`).join(", ");
  const still = kept.length ? ` (${kept.map((v) => `${v.label} still ${withUnit(now[v.key], v.unit)}`).join(", ")})` : "";
  return `(On the board, the student moved the "${block.title ?? r1.name}" explorer themselves: ${what}${still}. ${r1.name} is now ${r1.text}; it was ${r0.text}. The board tells them: "${formulaInsight(block, told, now)}" If you gave them something to do with it, say whether they did it; otherwise say in a sentence or two what their change shows and tie it to the rule. Then ask one short question about it or carry on.)`;
}

// ---------- Graphs ----------

export interface Curve {
  fn: (x: number) => number;
  /** The curve as written with the numbers put in: "y = 2x + 1". */
  text: string;
}

/** The curves of a graph explorer at `values`. */
export function curves(block: GraphBlock, values: Values): Curve[] {
  const keys = ["x", ...block.vars.map((v) => v.key)];
  return block.formulas.flatMap((f) => {
    const { name, rhs } = splitFormula(f);
    const read = compileExpr(rhs, keys);
    if ("error" in read) return [];
    const shown = Object.fromEntries(Object.entries(values).filter(([k]) => k !== "x"));
    return [{ fn: (x: number) => read.fn({ ...values, x }), text: `${name || "y"} = ${formulaText(rhs, shown)}` }];
  });
}

/** Where a curve crosses the x-axis between `from` and `to`, at most `most` of them. */
export function crossings(fn: (x: number) => number, from: number, to: number, most = 2): number[] {
  const out: number[] = [];
  const n = 400;
  let x0 = from;
  let y0 = fn(x0);
  for (let i = 1; i <= n && out.length < most; i++) {
    const x1 = from + ((to - from) * i) / n;
    const y1 = fn(x1);
    if (Number.isFinite(y0) && Number.isFinite(y1)) {
      if (y0 === 0) out.push(x0);
      else if (y0 * y1 < 0) {
        // Narrowed down between the two samples.
        let lo = x0;
        let hi = x1;
        for (let k = 0; k < 40; k++) {
          const mid = (lo + hi) / 2;
          if (fn(lo) * fn(mid) <= 0) hi = mid;
          else lo = mid;
        }
        out.push((lo + hi) / 2);
      }
    }
    x0 = x1;
    y0 = y1;
  }
  return out.map((x) => Math.round(x * 1000) / 1000).filter((x, i, a) => a.indexOf(x) === i);
}

/** Where the curve turns (its lowest or highest point), if it does so once between `from` and `to`. */
export function turning(fn: (x: number) => number, from: number, to: number): { x: number; y: number; low: boolean } | null {
  const n = 400;
  const ys = Array.from({ length: n + 1 }, (_, i) => fn(from + ((to - from) * i) / n));
  const found: { x: number; y: number; low: boolean }[] = [];
  for (let i = 1; i < n; i++) {
    const [a, b, c] = [ys[i - 1], ys[i], ys[i + 1]];
    if (![a, b, c].every(Number.isFinite)) continue;
    if ((b < a && b <= c) || (b > a && b >= c)) found.push({ x: from + ((to - from) * i) / n, y: b, low: b < a });
  }
  if (found.length !== 1) return null;
  const t = found[0];
  return { x: Math.round(t.x * 100) / 100, y: Math.round(t.y * 100) / 100, low: t.low };
}

/** What the first curve does that is worth naming: where it crosses the axes, and where it turns. */
export function features(block: GraphBlock, values: Values): string {
  const c = curves(block, values)[0];
  if (!c) return "";
  const parts: string[] = [];
  const xs = crossings(c.fn, block.xMin, block.xMax);
  if (xs.length) parts.push(`crosses the x-axis at ${xs.map((x) => `x = ${numberText(x)}`).join(" and ")}`);
  else parts.push("does not cross the x-axis here");
  if (block.xMin <= 0 && block.xMax >= 0 && Number.isFinite(c.fn(0))) parts.push(`meets the y-axis at y = ${numberText(c.fn(0))}`);
  const t = turning(c.fn, block.xMin, block.xMax);
  if (t) parts.push(`${t.low ? "is lowest" : "is highest"} at (${numberText(t.x)}, ${numberText(t.y)})`);
  return `${c.text} ${parts.join(", ")}.`;
}

/** What a change did to the curve, in plain words. */
export function graphInsight(block: GraphBlock, before: Values | null, now: Values): string {
  const moved = before ? block.vars.filter((v) => before[v.key] !== now[v.key]) : [];
  const now1 = features(block, now);
  if (!before || !moved.length) return block.vars.length ? `${now1} Move a number and watch the curve change shape.` : now1;
  const what = moved.map((v) => `${v.label === v.key ? v.key : `${v.label} (${v.key})`} went ${withUnit(before[v.key], v.unit)} → ${withUnit(now[v.key], v.unit)}`).join("; ");
  return `${what}. The faint curve is how it was. Now: ${now1}`;
}

export function graphReport(block: GraphBlock, told: Values, now: Values): string | null {
  const moved = block.vars.filter((v) => told[v.key] !== now[v.key]);
  if (!moved.length) return null;
  const what = moved.map((v) => `${v.key} ${numberText(told[v.key])} → ${numberText(now[v.key])}`).join(", ");
  return `(On the board, the student changed the "${block.title ?? "graph"}" explorer themselves: ${what}. It was ${curves(block, told)[0]?.text ?? ""}; now ${features(block, now)} If you gave them something to do with it, say whether they did it; otherwise say in a sentence or two what their change did to the curve and why. Then ask one short question about it or carry on.)`;
}

// ---------- Sentences ----------

/** What changed from one form of a sentence to the next: words that changed their job, came in or went out. */
export function sentenceChange(block: SentenceBlock, from: number, to: number): string {
  const a = block.forms[from];
  const b = block.forms[to];
  if (!a || !b || from === to) return "";
  const key = (t: string) => t.toLowerCase();
  const roles = new Map(a.words.map((w) => [key(w.text), w.role]));
  const parts: string[] = [];
  const shifted = b.words.filter((w) => roles.has(key(w.text)) && w.role && roles.get(key(w.text)) && roles.get(key(w.text)) !== w.role);
  for (const w of shifted.slice(0, 2)) parts.push(`"${w.text}" was the ${roles.get(key(w.text))} and is now the ${w.role}`);
  const added = b.words.filter((w) => !roles.has(key(w.text)));
  if (added.length) parts.push(`${list(added.map((w) => `"${w.text}"`))} ${added.length > 1 ? "come" : "comes"} in`);
  const inB = new Set(b.words.map((w) => key(w.text)));
  const gone = a.words.filter((w) => !inB.has(key(w.text)));
  if (gone.length) parts.push(`${list(gone.map((w) => `"${w.text}"`))} ${gone.length > 1 ? "go" : "goes"} out`);
  const label = (f: { label: string }, i: number) => f.label || `form ${i + 1}`;
  return parts.length ? `From ${label(a, from)} to ${label(b, to)}: ${parts.join("; ")}.` : `From ${label(a, from)} to ${label(b, to)}: the same words, in a new order.`;
}

function list(items: string[]): string {
  return items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

// ---------- Activities ----------

/** How a sort went, for the student and the tutor. `placed` gives the group each item was put in. */
export function sortResult(block: SortBlock, placed: Record<string, number>): { right: number; total: number; wrong: { item: string; put: string; belongs: string }[] } {
  const wrong: { item: string; put: string; belongs: string }[] = [];
  let right = 0;
  block.groups.forEach((g, gi) =>
    g.items.forEach((item) => {
      if (placed[item] === gi) right++;
      else wrong.push({ item, put: block.groups[placed[item]]?.name ?? "nowhere", belongs: g.name });
    }),
  );
  return { right, total: right + wrong.length, wrong };
}

export function sortReport(block: SortBlock, placed: Record<string, number>): string {
  const r = sortResult(block, placed);
  const task = block.text ? `"${block.text}"` : `into ${list(block.groups.map((g) => g.name))}`;
  const misses = r.wrong.map((w) => `"${w.item}" put in ${w.put}, but it belongs in ${w.belongs}`).join("; ");
  return `(The student finished the sort ${task}: ${r.right} of ${r.total} in the right group.${misses ? ` Wrong: ${misses}.` : ""} This is their answer: call record_answer for the goal, correct if all are right. ${misses ? "Then, kindly, take the one they got wrong and help them see why it belongs where it does, without just telling them first." : "Then say what they got right and why, in a sentence, and go on."})`;
}

/** Which places of an order are right. `order` is the items as the student left them. */
export function orderResult(block: OrderBlock, order: string[]): { right: number; total: number; firstWrong: number } {
  let right = 0;
  let firstWrong = -1;
  order.forEach((item, i) => {
    if (item === block.items[i]) right++;
    else if (firstWrong === -1) firstWrong = i;
  });
  return { right, total: block.items.length, firstWrong };
}

export function orderReport(block: OrderBlock, order: string[]): string {
  const r = orderResult(block, order);
  const theirs = order.map((s, i) => `${i + 1}. ${s}`).join(", ");
  return `(The student finished putting ${block.text ? `"${block.text}"` : "the steps"} in order: ${r.right} of ${r.total} in the right place. Their order: ${theirs}. The right order: ${block.items.join(", ")}. This is their answer: call record_answer for the goal, correct if all are in place. ${r.right < r.total ? "Then, kindly, ask about the first one out of place, so they see why it comes where it does, before telling them." : "Then say in a sentence why that order is right, and go on."})`;
}

/**
 * The same items mixed up, the same way every time for the same block (so a
 * new render does not reshuffle them), and never already in order.
 */
export function shuffled<T>(items: readonly T[], seed: string): T[] {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const next = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  // Already in order would give the answer away: turn it round once.
  if (out.length > 1 && out.every((x, i) => x === items[i])) out.push(out.shift()!);
  return out;
}
