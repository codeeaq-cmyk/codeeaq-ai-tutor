import type { ExplorerBlock } from "@codeeaq/shared-types";
import { SIM_GAP, SIM_PAD } from "../layout";
import { sentenceChange } from "./words";
import { plain } from "@/features/board/plain";

// How big each explorer and activity is on the board, in board units. The
// board places a block before it is drawn, so the height is worked out here
// from what the block holds; each part keeps to its share and scrolls inside
// it rather than spill over what comes next.

const MAX_W = 880;
const CONTROL = 86;
const CHIP_H = 48;

export interface Part {
  /** Its name, for the component to find its height by. */
  name: string;
  h: number;
}

export interface ExplorerLayout {
  w: number;
  h: number;
  wide: boolean;
  inner: number;
  /** The parts from the top, each with its height; SIM_GAP between them. */
  parts: Record<string, number>;
}

/** Roughly how wide a chip with `text` is: the board's text is about 9.5 units a letter. */
export const chipWidth = (text: string) => Math.min(360, Math.round(plain(text).length * 9.5 + 40));

/** How many rows chips of these texts take in a row `width` wide. */
export function chipRows(texts: readonly string[], width: number, gap = 10): number {
  let rows = 1;
  let used = 0;
  for (const t of texts) {
    const w = chipWidth(t);
    if (used > 0 && used + gap + w > width) {
      rows++;
      used = w;
    } else used += (used > 0 ? gap : 0) + w;
  }
  return texts.length ? rows : 0;
}

function sum(parts: Part[]): number {
  return SIM_PAD * 2 + parts.reduce((n, p) => n + p.h, 0) + SIM_GAP * (parts.length - 1);
}

/** The layout of explorer `block` on a page `width` wide. */
/**
 * How tall a box of text is: `chars` characters of the explorers' body text
 * (18px, or 21.5px on a phone, where the board is shown smaller) in a box
 * `width` wide, plus `fixed` for its label and padding. On the safe side, so
 * the words are never cut off.
 */
export function textHeight(chars: number, width: number, wide: boolean, fixed: number): number {
  const charW = wide ? 9.8 : 11.6;
  const lineH = wide ? 26 : 30;
  const room = Math.max(120, width - 48);
  const lines = Math.max(1, Math.ceil((chars * charW) / room));
  return fixed + lines * lineH;
}

/** The longest "what changed" a sentence explorer can show, between any two of its forms. */
function longestChange(block: Extract<ExplorerBlock, { kind: "sentence" }>): number {
  let most = 70;
  block.forms.forEach((_, a) => block.forms.forEach((__, b) => (most = Math.max(most, sentenceChange(block, a, b).length))));
  return most;
}

export function explorerLayout(block: ExplorerBlock, width: number): ExplorerLayout {
  const w = Math.min(width, MAX_W);
  const wide = w >= 640;
  const inner = w - 2 * SIM_PAD;
  const caption = "caption" in block && block.caption ? 28 : 0;
  const header = (wide ? 50 : 88) + caption;
  const controls = (n: number) => (wide ? Math.ceil(n / 2) : n) * CONTROL;
  let parts: Part[];
  switch (block.kind) {
    case "formula_explorer":
      parts = [
        { name: "header", h: header },
        { name: "picture", h: wide ? 230 : 240 },
        { name: "controls", h: controls(block.vars.length) },
        { name: "result", h: wide ? 78 : 128 },
        { name: "insight", h: wide ? 112 : 210 },
      ];
      break;
    case "graph_explorer":
      parts = [
        { name: "header", h: header },
        { name: "picture", h: wide ? 340 : 330 },
        { name: "result", h: (wide ? 40 : 54) + block.formulas.length * (wide ? 30 : 34) },
        { name: "controls", h: controls(block.vars.length) },
        { name: "insight", h: wide ? 100 : 190 },
      ];
      break;
    case "process": {
      const cols = wide ? Math.min(block.stages.length, 4) : 2;
      const rows = Math.ceil(block.stages.length / cols);
      parts = [
        { name: "header", h: header },
        { name: "picture", h: rows * 104 + (block.loop ? 34 : 0) + 12 },
        // Room for the longest stage's text, so no stage is cut off.
        { name: "result", h: textHeight(Math.max(0, ...block.stages.map((s) => s.text?.length ?? 0)), inner, wide, wide ? 90 : 104) },
        { name: "controls", h: 56 },
      ];
      break;
    }
    case "sentence": {
      const rows = Math.max(...block.forms.map((f) => chipRows(f.words.map((x) => x.text), inner - 24, 12)));
      const roles = new Set(block.forms.flatMap((f) => f.words.map((x) => x.role).filter(Boolean)));
      parts = [
        { name: "header", h: header },
        { name: "picture", h: rows * 92 + 28 },
        { name: "controls", h: block.forms.length > 1 ? (wide || block.forms.length <= 2 ? 52 : 110) : 0 },
        { name: "result", h: block.forms.length > 1 ? textHeight(longestChange(block), inner, wide, wide ? 52 : 60) : 0 },
        { name: "legend", h: roles.size ? chipRows([...roles].map((r) => `${r}..`), inner, 10) * 38 : 0 },
      ].filter((p) => p.h > 0);
      break;
    }
    case "sort": {
      const items = block.groups.flatMap((g) => g.items);
      const ask = wide ? 64 : 108;
      // Its label, then the chips in rows, with room below the last row.
      const tray = Math.max(70, 40 + chipRows(items, inner - 24) * (CHIP_H + 10) + 12);
      // Room in each group for every item, a few to a row.
      const groupInner = wide ? (inner - 12 * (block.groups.length - 1)) / block.groups.length : inner;
      const rows = chipRows(items, groupInner - 20);
      const groupH = 52 + rows * (CHIP_H + 8) + 8;
      parts = [
        { name: "header", h: ask },
        { name: "tray", h: tray },
        { name: "groups", h: wide ? groupH : block.groups.length * groupH + (block.groups.length - 1) * 10 },
        { name: "footer", h: wide ? 62 : 96 },
      ];
      break;
    }
    case "order":
      parts = [
        { name: "header", h: wide ? 64 : 108 },
        { name: "list", h: block.items.length * 64 - 8 },
        { name: "footer", h: wide ? 62 : 96 },
      ];
      break;
  }
  parts = parts.filter((p) => p.h > 0);
  return { w, h: sum(parts), wide, inner, parts: Object.fromEntries(parts.map((p) => [p.name, p.h])) };
}
