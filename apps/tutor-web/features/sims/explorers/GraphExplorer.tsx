"use client";

import { useRef } from "react";
import { numberText, type ExplorerBlock } from "@codeeaq/shared-types";
import { Label } from "../draw";
import { badgeText, Slider, useOwnPresses } from "../controls";
import { useSimHost } from "../SimContext";
import { Card, Insight, Part } from "./Card";
import { explorerLayout } from "./layout";
import { useLiveValues } from "./useValues";
import { crossings, curves, graphInsight, graphReport, turning, withUnit, type Values } from "./words";

// One to three curves y = f(x) whose numbers are sliders. As a number moves,
// the curve changes shape; the curve as it was stays, faint, so the change can
// be seen; and where it crosses the axes and where it turns are marked.

type GraphBlock = Extract<ExplorerBlock, { kind: "graph_explorer" }>;
const COLORS = ["var(--ink-accent)", "var(--ink-orange)", "var(--ink-green)"];

export function GraphExplorer({ block, width }: { block: GraphBlock; width: number }) {
  const L = explorerLayout(block, width);
  const { onReport, canTry } = useSimHost();
  const live = useLiveValues(block.vars, (told, now) => graphReport(block, told, now), onReport);
  const controls = useRef<HTMLDivElement>(null);
  useOwnPresses(controls);
  const now = curves(block, live.values);

  return (
    <Card L={L} kind={block.kind} badge={badgeText(canTry)} watch={!canTry} title={block.title ?? "Graph"} caption={block.caption}>
      <Part L={L} name="picture" className="sim-scene">
        <Plot block={block} shown={live.shown} before={live.before} w={L.inner} h={L.parts.picture} narrow={!L.wide} />
      </Part>
      <Part L={L} name="result" className="sim-result explore-equations" live>
        <div className="sim-result-label">{now.length > 1 ? "The curves now" : "The curve now"}</div>
        {now.map((c, i) => (
          <div key={i} className="explore-equation" style={{ color: COLORS[i] }}>
            {c.text}
          </div>
        ))}
      </Part>
      {block.vars.length > 0 && (
        <div ref={controls}>
          <Part L={L} name="controls" className="sim-controls" style={{ gridTemplateColumns: L.wide ? "1fr 1fr" : "1fr" }}>
            {block.vars.map((v) => (
              <Slider
                key={v.key}
                label={v.label === v.key ? v.key : `${v.label} (${v.key})`}
                min={v.min}
                max={v.max}
                step={v.step}
                value={live.values[v.key]}
                valueText={withUnit(live.values[v.key], v.unit)}
                disabled={!canTry}
                onChange={(x) => live.change(v.key, x)}
                onCommit={live.commit}
              />
            ))}
          </Part>
        </div>
      )}
      <Insight L={L} text={graphInsight(block, live.before, live.values)} />
    </Card>
  );
}

/** A step for the grid: 1, 2 or 5 times a power of ten, about `n` to the range. */
function gridStep(span: number, n: number): number {
  const raw = span / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? p * 10;
}

function Plot({ block, shown, before, w, h, narrow }: { block: GraphBlock; shown: Values; before: Values | null; w: number; h: number; narrow: boolean }) {
  const pad = { l: narrow ? 46 : 44, r: 18, t: 18, b: narrow ? 40 : 34 };
  const { xMin, xMax, yMin, yMax } = block;
  const X = (x: number) => pad.l + ((x - xMin) / (xMax - xMin)) * (w - pad.l - pad.r);
  const Y = (y: number) => pad.t + (1 - (y - yMin) / (yMax - yMin)) * (h - pad.t - pad.b);
  const inside = (y: number) => Number.isFinite(y) && y >= yMin - (yMax - yMin) && y <= yMax + (yMax - yMin);
  const pathOf = (fn: (x: number) => number) => {
    const N = 240;
    let d = "";
    let pen = false;
    for (let i = 0; i <= N; i++) {
      const x = xMin + ((xMax - xMin) * i) / N;
      const y = fn(x);
      if (!inside(y)) {
        pen = false;
        continue;
      }
      d += `${pen ? "L" : "M"}${X(x).toFixed(1)},${Y(Math.max(yMin - (yMax - yMin), Math.min(yMax + (yMax - yMin), y))).toFixed(1)}`;
      pen = true;
    }
    return d;
  };
  const xs = gridStep(xMax - xMin, narrow ? 6 : 10);
  const ys = gridStep(yMax - yMin, 8);
  const ticks = (lo: number, hi: number, s: number) => {
    const out: number[] = [];
    for (let v = Math.ceil(lo / s) * s; v <= hi + 1e-9; v += s) out.push(Number(v.toFixed(6)));
    return out;
  };
  const now = curves(block, shown);
  const was = before && block.vars.some((v) => before[v.key] !== shown[v.key]) ? curves(block, before) : [];
  const first = now[0];
  const roots = first ? crossings(first.fn, xMin, xMax) : [];
  const turn = first ? turning(first.fn, xMin, xMax) : null;
  const size = narrow ? 14 : 13;
  const ax = Math.min(Math.max(0, xMin), xMax);
  const ay = Math.min(Math.max(0, yMin), yMax);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={now.map((c) => c.text).join("; ")}>
      <defs>
        <clipPath id={`plot-${block.id}`}>
          <rect x={pad.l} y={pad.t} width={w - pad.l - pad.r} height={h - pad.t - pad.b} />
        </clipPath>
      </defs>
      {ticks(xMin, xMax, xs).map((v) => (
        <line key={`x${v}`} x1={X(v)} x2={X(v)} y1={pad.t} y2={h - pad.b} stroke="var(--line)" strokeWidth={1} />
      ))}
      {ticks(yMin, yMax, ys).map((v) => (
        <line key={`y${v}`} x1={pad.l} x2={w - pad.r} y1={Y(v)} y2={Y(v)} stroke="var(--line)" strokeWidth={1} />
      ))}
      <line x1={pad.l} x2={w - pad.r} y1={Y(ay)} y2={Y(ay)} stroke="var(--fg)" strokeWidth={2} />
      <line x1={X(ax)} x2={X(ax)} y1={pad.t} y2={h - pad.b} stroke="var(--fg)" strokeWidth={2} />
      {ticks(xMin, xMax, xs).map((v) => (
        <Label key={`xl${v}`} x={X(v)} y={Math.min(h - pad.b + 16, Y(ay) + 16)} size={size} color="var(--muted)" weight={600}>
          {numberText(v)}
        </Label>
      ))}
      {ticks(yMin, yMax, ys)
        .filter((v) => v !== 0 || ax !== 0)
        .map((v) => (
          <Label key={`yl${v}`} x={Math.max(pad.l - 6, X(ax) - 6)} y={Y(v)} anchor="end" size={size} color="var(--muted)" weight={600}>
            {numberText(v)}
          </Label>
        ))}
      <Label x={w - pad.r - 2} y={Math.min(h - 8, Y(ay) - 12)} anchor="end" size={size + 1} color="var(--fg)" weight={800}>
        {block.xLabel ?? "x"}
      </Label>
      <Label x={X(ax) + 10} y={pad.t + 8} anchor="start" size={size + 1} color="var(--fg)" weight={800}>
        {block.yLabel ?? "y"}
      </Label>

      <g clipPath={`url(#plot-${block.id})`}>
        {was.map((c, i) => (
          <path key={`was${i}`} d={pathOf(c.fn)} fill="none" stroke="var(--ink-gray)" strokeWidth={3} strokeDasharray="7 6" opacity={0.55} />
        ))}
        {now.map((c, i) => (
          <path key={i} d={pathOf(c.fn)} fill="none" stroke={COLORS[i]} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
        ))}
        {roots.map((x) => (
          <circle key={`r${x}`} cx={X(x)} cy={Y(0)} r={7} fill="#fff" stroke={COLORS[0]} strokeWidth={3} />
        ))}
        {turn && <circle cx={X(turn.x)} cy={Y(turn.y)} r={7} fill={COLORS[0]} stroke="#fff" strokeWidth={2.5} />}
      </g>
      {roots.map((x, i) => (
        <Label key={`rl${x}`} x={X(x)} y={Y(0) + (i % 2 ? 26 : -18)} size={size + 1} color={COLORS[0]} weight={800}>
          {`x = ${numberText(x)}`}
        </Label>
      ))}
      {turn && Y(turn.y) > pad.t && Y(turn.y) < h - pad.b && (
        <Label x={X(turn.x)} y={Y(turn.y) + (turn.low ? 24 : -18)} size={size + 1} color={COLORS[0]} weight={800}>
          {`(${numberText(turn.x)}, ${numberText(turn.y)})`}
        </Label>
      )}
    </svg>
  );
}
