import { useMemo } from "react";
import type { BoardBlock } from "@codeeaq/shared-types";
import { sketchBlock, type Ink, type Mark, type Measure, type Size } from "@/features/teacher/plan";
import { MathText } from "./MathText";
import { plain } from "./plain";
import { startAt } from "./reveal";
import { PICTURE_FONT } from "./Scenes";

// A chart on the plain board (the one the lesson falls back on): the same marks the
// teacher's board would make (see teacher/plan.ts), set down as an SVG whose
// strokes trace themselves one after another.

const PX: Record<Size, number> = { s: 18, m: 24, l: 36, xl: 44 };
const INK_VAR: Record<Ink, string> = {
  black: "var(--fg)",
  grey: "var(--ink-gray)",
  violet: "var(--ink-accent)",
  indigo: "var(--ink-indigo)",
  blue: "var(--ink-blue)",
  "light-blue": "var(--ink-blue)",
  green: "var(--ink-green)",
  yellow: "var(--ink-yellow)",
  orange: "var(--ink-amber)",
  red: "var(--ink-red)",
  "light-red": "var(--ink-red)",
};
/** From one mark to the next. */
export const MARK_MS = 140;
const WIDTH = 640;

/** Sizes from the length of the words, near enough when nothing has been laid out yet. */
const roughly: Measure = {
  text(text, size, maxWidth, opts) {
    const px = PX[size] * (opts?.scale ?? 1);
    const long = plain(text).length * px * (opts?.bold ? 0.58 : 0.52);
    const lines = maxWidth ? Math.max(1, Math.ceil(long / maxWidth)) : 1;
    return { w: Math.min(long, maxWidth ?? long), h: lines * px * 1.35 };
  },
  widget(widget) {
    return widget.kind === "math" ? { w: 220, h: 64 } : { w: 480, h: 40 + widget.rows.length * 36 };
  },
};

function Drawn({ mark, at }: { mark: Mark; at: number }) {
  switch (mark.type) {
    case "stroke": {
      const color = INK_VAR[mark.ink];
      const d = mark.points.map((p, i) => `${i ? "L" : "M"}${(mark.x + p.x).toFixed(1)} ${(mark.y + p.y).toFixed(1)}`).join(" ");
      return (
        <g>
          {mark.fill && <path d={`${d} Z`} fill={color} fillOpacity={0.1} stroke="none" className="ink-fade" style={startAt(at + 300)} />}
          <path d={d} fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={mark.dashed ? "8 7" : undefined} pathLength={mark.dashed ? undefined : 1} className={mark.dashed ? "ink-fade" : "ink-draw"} style={startAt(at)} />
        </g>
      );
    }
    case "arrow": {
      const color = INK_VAR[mark.ink];
      const a = { x: mark.x + mark.from.x, y: mark.y + mark.from.y };
      const b = { x: mark.x + mark.to.x, y: mark.y + mark.to.y };
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      // A bend pushes the middle of the arrow out to one side.
      const bend = mark.bend ?? 0;
      const c = { x: (a.x + b.x) / 2 + (-(b.y - a.y) / len) * bend, y: (a.y + b.y) / 2 + ((b.x - a.x) / len) * bend };
      const angle = Math.atan2(b.y - c.y, b.x - c.x);
      const wing = (turn: number) => `${b.x - 12 * Math.cos(angle + turn)},${b.y - 12 * Math.sin(angle + turn)}`;
      return (
        <g>
          <path d={`M${a.x} ${a.y} Q${c.x} ${c.y} ${b.x} ${b.y}`} fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" pathLength={1} className="ink-draw" style={startAt(at)} />
          {mark.head && <polygon points={`${b.x},${b.y} ${wing(0.45)} ${wing(-0.45)}`} fill={color} className="ink-fade" style={startAt(at + 350)} />}
        </g>
      );
    }
    case "write": {
      const px = PX[mark.size] * (mark.scale ?? 1);
      const h = roughly.text(mark.text, mark.size, mark.w, { bold: mark.bold, scale: mark.scale }).h + 8;
      return (
        <foreignObject x={mark.x} y={mark.y} width={mark.w} height={h}>
          <div style={{ fontSize: px, lineHeight: 1.35, color: INK_VAR[mark.ink], fontWeight: mark.bold ? 700 : 400, textAlign: mark.align === "middle" ? "center" : "left" }}>
            <MathText text={mark.text} at={at} />
          </div>
        </foreignObject>
      );
    }
    case "widget":
      if (mark.widget.kind !== "picture") return null;
      return (
        <text x={mark.x + mark.w / 2} y={mark.y + mark.h / 2} fontSize={mark.h * 0.85} fontFamily={PICTURE_FONT} textAnchor="middle" dominantBaseline="central" className="ink-fade" style={startAt(at)}>
          {mark.widget.picture}
        </text>
      );
  }
}

/** A flowchart, tree or map of ideas, drawn box by box from the moment `at`. */
export function ChartFigure({ block, at }: { block: Extract<BoardBlock, { kind: "chart" }>; at: number }) {
  const sketch = useMemo(() => sketchBlock(block, WIDTH, roughly), [block]);
  return (
    <svg viewBox={`-12 -12 ${Math.max(sketch.w, 100) + 24} ${sketch.h + 24}`} className="w-full max-w-2xl overflow-visible" role="img" aria-label={block.title ? plain(block.title) : "Chart"}>
      {sketch.marks.map((mark, i) => (
        <Drawn key={mark.key} mark={mark} at={at + i * MARK_MS} />
      ))}
    </svg>
  );
}
