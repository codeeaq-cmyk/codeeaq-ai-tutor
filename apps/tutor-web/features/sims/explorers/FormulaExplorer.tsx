"use client";

import { useRef } from "react";
import { formulaText, numberText, splitFormula, type ExplorerBlock, type ExplorerVar } from "@codeeaq/shared-types";
import { Label } from "../draw";
import { badgeText, Slider, useOwnPresses } from "../controls";
import { useSimHost } from "../SimContext";
import { Card, Insight, Part } from "./Card";
import { explorerLayout } from "./layout";
import { useLiveValues } from "./useValues";
import { formulaFn, formulaInsight, formulaReport, formulaResult, withUnit, type Values } from "./words";

// Any formula, with a slider for each quantity in it. The answer and its
// working change as they move, and the picture shows how the answer follows
// the slider moved last: a straight line through nothing for "in step", a
// curve falling away for "the other way", a curve rising faster for a square.

type FormulaBlock = Extract<ExplorerBlock, { kind: "formula_explorer" }>;

export function FormulaExplorer({ block, width }: { block: FormulaBlock; width: number }) {
  const L = explorerLayout(block, width);
  const { onReport, canTry } = useSimHost();
  const live = useLiveValues(block.vars, (told, now) => formulaReport(block, told, now), onReport);
  const controls = useRef<HTMLDivElement>(null);
  useOwnPresses(controls);
  const { name, rhs } = splitFormula(block.formula);
  const answer = formulaResult(block, live.values);
  const focus = block.vars.find((v) => v.key === live.focus) ?? block.vars[0];

  return (
    <Card L={L} kind={block.kind} badge={badgeText(canTry)} watch={!canTry} title={block.title ?? `${name || "The answer"}`} tool={`${name ? `${name} = ` : ""}${formulaText(rhs)}`} caption={block.caption}>
      <Part L={L} name="picture" className="sim-scene">
        <Follow block={block} focus={focus} shown={live.shown} before={live.before} w={L.inner} h={L.parts.picture} narrow={!L.wide} />
      </Part>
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
      <Part L={L} name="result" className="sim-result" live>
        <div>
          <div className="sim-result-label">{answer.name}</div>
          <div className="sim-result-value">{answer.text}</div>
        </div>
        <div className="sim-result-working">{answer.working}</div>
      </Part>
      <Insight L={L} text={formulaInsight(block, live.before, live.values)} />
    </Card>
  );
}

/** The answer as the slider `focus` runs from one end to the other, the others held where they are. */
function Follow({ block, focus, shown, before, w, h, narrow }: { block: FormulaBlock; focus: ExplorerVar; shown: Values; before: Values | null; w: number; h: number; narrow: boolean }) {
  const fn = formulaFn(block);
  if (!fn || !focus) return null;
  const left = narrow ? 70 : 76;
  const right = 26;
  const top = 34;
  const bottom = narrow ? 58 : 52;
  const N = 80;
  const xs = Array.from({ length: N + 1 }, (_, i) => focus.min + ((focus.max - focus.min) * i) / N);
  const ys = xs.map((x) => fn({ ...shown, [focus.key]: x }));
  const finite = ys.filter(Number.isFinite).sort((a, b) => a - b);
  if (!finite.length) return null;
  // A curve that shoots off at one end (dividing by something near nought) is cut short, so the rest can be seen.
  const top95 = finite[Math.floor(0.95 * (finite.length - 1))];
  let hi = finite[finite.length - 1] > 5 * Math.abs(top95) && finite.length > 20 ? top95 : finite[finite.length - 1];
  let lo = finite[0];
  if (lo >= 0) lo = 0;
  if (hi <= 0 && lo < 0) hi = 0;
  if (hi === lo) hi = lo + 1;
  hi += (hi - lo) * 0.08;
  const X = (x: number) => left + ((x - focus.min) / (focus.max - focus.min)) * (w - left - right);
  const Y = (y: number) => top + (1 - (y - lo) / (hi - lo)) * (h - top - bottom);
  const clip = (y: number) => Math.max(top - 6, Math.min(h - bottom + 6, Y(y)));
  const path = xs
    .map((x, i) => (Number.isFinite(ys[i]) ? `${i === 0 || !Number.isFinite(ys[i - 1]) ? "M" : "L"}${X(x).toFixed(1)},${clip(ys[i]).toFixed(1)}` : ""))
    .join("");
  const x0 = shown[focus.key];
  const y0 = fn(shown);
  const answerName = splitFormula(block.formula).name || "answer";
  // The last setting, if only this slider has moved since: where the point was.
  const ghost = before && block.vars.every((v) => v.key === focus.key || before[v.key] === shown[v.key]) && before[focus.key] !== x0 ? before : null;
  const gy = ghost ? fn(ghost) : NaN;
  const size = narrow ? 15 : 14;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={`How ${answerName} changes as ${focus.label} changes`}>
      {[0.25, 0.5, 0.75].map((t) => (
        <line key={t} x1={left} x2={w - right} y1={top + t * (h - top - bottom)} y2={top + t * (h - top - bottom)} stroke="var(--line)" strokeWidth={1} />
      ))}
      <line x1={left} y1={h - bottom} x2={w - right} y2={h - bottom} stroke="var(--fg)" strokeWidth={2} />
      <line x1={left} y1={top - 8} x2={left} y2={h - bottom} stroke="var(--fg)" strokeWidth={2} />
      {lo < 0 && hi > 0 && <line x1={left} x2={w - right} y1={Y(0)} y2={Y(0)} stroke="var(--ink-gray)" strokeWidth={1.5} strokeDasharray="5 5" />}
      <path d={path} fill="none" stroke="var(--ink-accent)" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />

      {ghost && Number.isFinite(gy) && <circle cx={X(ghost[focus.key])} cy={clip(gy)} r={8} fill="var(--ink-gray)" opacity={0.45} />}
      {Number.isFinite(y0) && (
        <g>
          <line x1={X(x0)} x2={X(x0)} y1={clip(y0)} y2={h - bottom} stroke="var(--ink-green)" strokeWidth={2} strokeDasharray="6 5" />
          <line x1={left} x2={X(x0)} y1={clip(y0)} y2={clip(y0)} stroke="var(--ink-green)" strokeWidth={2} strokeDasharray="6 5" />
          <circle cx={X(x0)} cy={clip(y0)} r={10} fill="var(--ink-green)" stroke="#fff" strokeWidth={3} />
        </g>
      )}

      <Label x={left - 8} y={top + 4} anchor="end" size={size} color="var(--muted)" weight={700}>
        {numberText(hi)}
      </Label>
      <Label x={left - 8} y={h - bottom + 4} anchor="end" size={size} color="var(--muted)" weight={700}>
        {numberText(lo)}
      </Label>
      {Number.isFinite(y0) && (
        <Label x={left - 8} y={clip(y0) + 5} anchor="end" size={size + 1} color="var(--ink-green)" weight={800}>
          {numberText(y0)}
        </Label>
      )}
      <Label x={X(focus.min)} y={h - bottom + 22} anchor="start" size={size} color="var(--muted)" weight={700}>
        {numberText(focus.min)}
      </Label>
      <Label x={X(focus.max)} y={h - bottom + 22} anchor="end" size={size} color="var(--muted)" weight={700}>
        {numberText(focus.max)}
      </Label>
      <Label x={X(x0)} y={h - bottom + 22} size={size + 1} color="var(--ink-green)" weight={800}>
        {numberText(x0)}
      </Label>
      <Label x={(left + w - right) / 2} y={h - 8} size={size} color="var(--fg)" weight={700}>
        {`${focus.label}${focus.unit ? ` (${focus.unit})` : ""}  →`}
      </Label>
      <Label x={left + 10} y={18} anchor="start" size={size} color="var(--fg)" weight={700}>
        {`↑  ${answerName}${block.unit ? ` (${block.unit})` : ""}`}
      </Label>
    </svg>
  );
}
