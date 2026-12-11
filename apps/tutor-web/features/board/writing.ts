// How a line of the board is written: word by word, at the pace of a pen.
// Each word takes as long as its letters do, with a short lift of the pen
// before the next; a formula is set down in one go. Words between ==...== are
// marked with a highlighter once the last of them is written. MathText draws
// what is worked out here, and the board's timings (reveal.ts) add it up.

/** The pen over one letter, the lift between two words, and a formula. */
export const CHAR_MS = 24;
export const GAP_MS = 40;
export const MATH_MS = 320;
/** A long word is not written slower than this. */
const LONGEST = 14;

/** A piece of a line: a word, a formula or the space between two. */
export interface Piece {
  text: string;
  kind: "word" | "math" | "space";
  /** When the pen starts it, from the start of the line, and how long it takes. */
  start: number;
  dur: number;
  /** For a piece under a highlighter mark: which mark of the line, from 0. */
  mark?: number;
}

/** The time a word takes to write. */
export const wordMs = (word: string) => Math.min([...word].length, LONGEST) * CHAR_MS;

/**
 * The pieces of a line, each with its moment. Inline maths stands between
 * $...$; a mark opens and closes with ==. A mark left open is no mark.
 */
export function pieces(text: string): Piece[] {
  const parts = text.split(/(\$[^$]+\$|==)/g);
  const marks = parts.filter((p) => p === "==").length;
  // The last == of an odd number has no partner, and is dropped.
  let unpaired = marks % 2 === 1 ? parts.lastIndexOf("==") : -1;
  const out: Piece[] = [];
  let t = 0;
  let open = false;
  let mark = -1;
  parts.forEach((part, index) => {
    if (part === "==") {
      if (index === unpaired) {
        unpaired = -1;
        return;
      }
      open = !open;
      if (open) mark++;
      return;
    }
    const tag = open ? { mark } : {};
    if (part.length > 2 && part.startsWith("$") && part.endsWith("$")) {
      out.push({ text: part.slice(1, -1), kind: "math", start: t, dur: MATH_MS, ...tag });
      t += MATH_MS + GAP_MS;
      return;
    }
    // Spaces stay as they are between the words, so lines break where they would anyway.
    for (const bit of part.split(/(\s+)/)) {
      if (!bit) continue;
      if (!bit.trim()) {
        out.push({ text: bit, kind: "space", start: t, dur: 0, ...tag });
        continue;
      }
      const dur = wordMs(bit);
      out.push({ text: bit, kind: "word", start: t, dur, ...tag });
      t += dur + GAP_MS;
    }
  });
  return out;
}

/** When the pen lifts from the last piece of a line. */
export function endOf(written: Piece[]): number {
  const last = written.findLast((p) => p.kind !== "space");
  return last ? last.start + last.dur : 0;
}

/** The line as it reads, without its marks. */
export const unmarked = (text: string) => text.replace(/==/g, "");
