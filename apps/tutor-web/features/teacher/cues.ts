import type { BoardBlock } from "@codeeaq/shared-types";

// A diagram is built up the way a teacher builds it on the board: one piece,
// then the next as the tutor comes to it. The pieces are a flow's steps, a
// chart's boxes, a set of panels, and the labels round a labelled picture,
// each with the arrow that leads to it. What names a piece (its words) is how
// the board knows, from what the tutor is saying, that they have reached it
// (see gate.ts).

/**
 * Which piece of its block mark `key` belongs to, counting from 0. Null for a
 * mark that is not part of any one piece: a title, drawn first, or a caption,
 * drawn last.
 */
export function partOf(block: BoardBlock, key: string): number | null {
  switch (block.kind) {
    case "flow": {
      const step = /^(?:box|s)(\d+)/.exec(key);
      if (step) return +step[1];
      // The arrow from a step, and what is written on it, lead to the next step.
      const arrow = /^(?:arrow|then)(\d+)$/.exec(key);
      if (arrow) return +arrow[1] + 1;
      return key === "back" || key === "thenback" ? Math.max(0, block.steps.length - 1) : null;
    }
    case "panels": {
      const panel = /^(?:box|p)(\d+)/.exec(key);
      return panel ? +panel[1] : null;
    }
    case "labelled": {
      // The thing in the middle comes first; then each label, with its arrow.
      const label = /^(?:label|pic|arrow)(\d+)$/.exec(key);
      return label ? +label[1] + 1 : 0;
    }
    case "chart": {
      const node = nodeOf(key);
      if (node === null) return null;
      const index = block.nodes.findIndex((n) => n.id === node);
      return index === -1 ? null : index;
    }
    default:
      return null;
  }
}

/** The box of a chart that mark `key` belongs to: the box itself, its contents, or an arrow into it. */
function nodeOf(key: string): string | null {
  if (key.startsWith("node")) return key.slice(4);
  const inside = /^n:(.+):(?:pic|name|note)$/.exec(key);
  if (inside) return inside[1];
  if (key.startsWith("link:") || key.startsWith("linklabel:")) return key.slice(key.lastIndexOf(">") + 1);
  return null;
}

/** Where a mark is drawn among its block's: a title before every piece, a caption after them all. */
export function rankOf(block: BoardBlock, key: string): number {
  const part = partOf(block, key);
  if (part !== null) return part;
  return key === "caption" ? Number.POSITIVE_INFINITY : -1;
}

/** The words that name piece `part` of a block: what the tutor is likely to say on coming to it. */
export function cuesOf(block: BoardBlock, part: number): string[] {
  switch (block.kind) {
    case "flow":
      return stemsOf([block.steps[part]?.label, block.steps[part - 1]?.then]);
    case "panels":
      return stemsOf([block.panels[part]?.title]);
    case "labelled":
      return stemsOf(part === 0 ? [block.title] : [block.labels[part - 1]?.text]);
    case "chart": {
      const node = block.nodes[part];
      if (!node) return [];
      return stemsOf([node.text, ...block.links.filter((l) => l.to === node.id).map((l) => l.label)]);
    }
    default:
      return [];
  }
}

/** Words too common to tell one piece of a diagram from another. */
const COMMON = new Set(
  (
    "the and for with from into onto that this these those are was were has have had its his her their they them then than when what which who whom " +
    "how why where will would can could may might not but all any each one two three our your you out off over under very more most some such also " +
    "only just like get gets got goes going make makes made does did done being been there here about after before step next first last now same " +
    "other others thing things way ways become becomes became give gives gave take takes took called call calls"
  ).split(" "),
);

function wordsIn(text: string): { word: string; end: number }[] {
  return [...text.matchAll(/[\p{L}\p{M}\p{N}]+/gu)].map((m) => ({ word: m[0].toLowerCase(), end: m.index + m[0].length }));
}

/** The words of `texts` that would show the tutor is talking about them. */
export function stemsOf(texts: (string | undefined)[]): string[] {
  const words = texts.flatMap((t) => wordsIn((t ?? "").replace(/==|\$[^$]*\$/g, " ")).map((w) => w.word));
  return [...new Set(words.filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !COMMON.has(w)))];
}

/** Whether `heard` is the word `cue`, or another form of it ("evaporates", "evaporation"; "cloud", "clouds"). */
export function sameWord(heard: string, cue: string): boolean {
  if (heard === cue) return true;
  let shared = 0;
  while (shared < heard.length && shared < cue.length && heard[shared] === cue[shared]) shared++;
  return shared >= 4 && shared >= Math.min(heard.length, cue.length) - 3;
}

/**
 * Where in `text`, looking from character `from`, one of `cues` is first said:
 * the index just after that word, or -1 if none is.
 */
export function findCue(text: string, from: number, cues: string[]): number {
  if (!cues.length) return -1;
  for (const { word, end } of wordsIn(text)) {
    if (end <= from) continue;
    if (cues.some((cue) => sameWord(word, cue))) return end;
  }
  return -1;
}
