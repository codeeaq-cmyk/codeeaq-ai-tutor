"use client";

import katex from "katex";
import "katex/contrib/mhchem";
import { Graph, NumberLine } from "@/features/board/Figures";
import { plain } from "@/features/board/plain";
import { PICTURE_FONT } from "@/features/board/Scenes";
import { SimMark } from "@/features/sims/Sim";
import { ExplorerMark } from "../sims/explorers/Explorer";
import type { Widget } from "./plan";

// What the teacher's board draws in one go rather than stroke by stroke: a
// formula, a table, a graph, a number line, a picture, a fraction as a pie or
// a bar. Each is drawn by the same React the old board used, so it looks the
// same and comes up the same way.

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// KaTeX with `trust: false` refuses links, raw HTML and styling commands, and
// escapes all text, so model-written LaTeX can't inject markup.
export function mathHtml(latex: string): string {
  return katex.renderToString(latex, { displayMode: true, throwOnError: false, trust: false, strict: "ignore", macros: { "\\Ohm": "\\Omega", "\\ohm": "\\Omega" } });
}

/** A table as the board writes it: its words in plain characters, escaped. */
export function tableHtml(headers: string[], rows: string[][]): string {
  const cell = (tag: "th" | "td", text: string) => `<${tag}>${escape(plain(text))}</${tag}>`;
  return `<table class="teach-table"><thead><tr>${headers.map((h) => cell("th", h)).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => cell("td", c)).join("")}</tr>`)
    .join("")}</tbody></table>`;
}

function wedge(cx: number, cy: number, r: number, i: number, parts: number) {
  if (parts === 1) return `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0`;
  const a0 = (2 * Math.PI * i) / parts - Math.PI / 2;
  const a1 = (2 * Math.PI * (i + 1)) / parts - Math.PI / 2;
  return `M ${cx} ${cy} L ${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)} A ${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)} Z`;
}

const ink = (c?: string) => (c ? `var(--ink-${c})` : "var(--ink-accent)");

export function WidgetView({ widget, w, h }: { widget: Widget; w: number; h: number }) {
  switch (widget.kind) {
    case "math":
      // Safe: KaTeX output with trust disabled (see above).
      return <div className="teach-math" dangerouslySetInnerHTML={{ __html: mathHtml(widget.latex) }} />;
    case "table":
      // Safe: every cell is escaped (see tableHtml).
      return <div dangerouslySetInnerHTML={{ __html: tableHtml(widget.headers, widget.rows) }} />;
    case "graph":
      return <Graph block={widget.block} at={0} />;
    case "number_line":
      return <NumberLine block={widget.block} at={0} />;
    case "picture":
      return (
        <div className="grid h-full w-full place-items-center leading-none select-none" style={{ fontSize: h * 0.82, fontFamily: PICTURE_FONT }}>
          {widget.picture}
        </div>
      );
    case "pie": {
      const r = Math.min(w, h) / 2 - 2;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h}>
          {Array.from({ length: widget.parts }, (_, i) => (
            <path key={i} d={wedge(w / 2, h / 2, r, i, widget.parts)} fill={i < widget.shaded ? ink(widget.color) : "none"} fillOpacity={0.35} stroke="var(--fg)" strokeWidth={2} strokeLinejoin="round" />
          ))}
        </svg>
      );
    }
    case "sim":
      return <SimMark id={widget.id} w={w} />;
    case "explorer":
      return <ExplorerMark id={widget.id} w={w} />;
    case "bar": {
      const part = (w - 2) / widget.parts;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h}>
          {Array.from({ length: widget.parts }, (_, i) => (
            <rect key={i} x={1 + i * part} y={1} width={part} height={h - 2} fill={i < widget.shaded ? ink(widget.color) : "none"} fillOpacity={0.35} stroke="var(--fg)" strokeWidth={2} />
          ))}
        </svg>
      );
    }
  }
}
