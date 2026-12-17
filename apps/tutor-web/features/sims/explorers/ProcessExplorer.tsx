"use client";

import { useRef, useState } from "react";
import type { ExplorerBlock } from "@codeeaq/shared-types";
import { Head } from "../draw";
import { badgeText, useOwnPresses } from "../controls";
import { useSimHost } from "../SimContext";
import { Card, Part } from "./Card";
import { explorerLayout } from "./layout";
import { useToldLater } from "./useValues";
import { plain } from "@/features/board/plain";

// A process played one stage at a time: the stages in boxes joined by arrows
// (snaking down the card, and round again for a cycle), a dot that travels to
// the stage being explained, and what happens there written underneath. The
// tutor moves it on as they explain; in practice the student steps through it.

type ProcessBlock = Extract<ExplorerBlock, { kind: "process" }>;

const MARGIN = 26;
const GAP_X = 46;
const BOX_H = 64;
const ROW_H = 104;

/** Where each stage's box is: in rows, the odd rows running back the other way so each arrow is short. */
export function stageBoxes(n: number, inner: number, wide: boolean) {
  const cols = wide ? Math.min(n, 4) : 2;
  const bw = (inner - 2 * MARGIN - (cols - 1) * GAP_X) / cols;
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols);
    const inRow = i % cols;
    const col = row % 2 === 0 ? inRow : cols - 1 - inRow;
    return { x: MARGIN + col * (bw + GAP_X), y: 14 + row * ROW_H, w: bw, h: BOX_H, row };
  });
}

/** A stage name's size: as large as the card's text, smaller only when its longest word would not fit the box. */
export function labelSize(label: string, boxW: number, wide: boolean): number {
  const full = wide ? 17 : 19;
  const longest = Math.max(...label.split(/\s+/).map((w) => w.length), 1);
  return Math.max(11, Math.min(full, Math.floor((boxW - 22) / (longest * 0.66))));
}

export function ProcessExplorer({ block, width }: { block: ProcessBlock; width: number }) {
  const L = explorerLayout(block, width);
  const { onReport, canTry, tutorName } = useSimHost();
  const n = block.stages.length;
  const sent = Math.min(n, Math.max(1, block.stage ?? 1));
  const [stage, setStage] = useState(sent);
  const [following, setFollowing] = useState(sent);
  // The tutor moved it on: it goes where they put it.
  if (following !== sent) {
    setFollowing(sent);
    setStage(sent);
  }
  const tell = useToldLater(onReport);
  const go = (to: number) => {
    const next = Math.min(n, Math.max(1, to));
    if (next === stage) return;
    setStage(next);
    const s = block.stages[next - 1];
    tell(`(On the board, the student moved the "${block.title ?? "process"}" explorer themselves to stage ${next} of ${n}, "${s.label}". If you asked them to find a stage, say whether this is the right one and why; otherwise carry on.)`);
  };
  const controls = useRef<HTMLDivElement>(null);
  useOwnPresses(controls);

  const boxes = stageBoxes(n, L.inner, L.wide);
  const now = block.stages[stage - 1];
  const at = boxes[stage - 1];
  const pictureH = L.parts.picture;
  return (
    <Card L={L} kind={block.kind} badge={badgeText(canTry)} watch={!canTry} title={block.title ?? "How it happens"} tool={block.loop ? "A cycle" : `${n} stages`} caption={block.caption}>
      <Part L={L} name="picture" className="sim-scene explore-process">
        <svg className="explore-process-arrows" viewBox={`0 0 ${L.inner} ${pictureH}`} width={L.inner} height={pictureH} aria-hidden>
          {boxes.slice(0, -1).map((a, i) => {
            const b = boxes[i + 1];
            const done = i + 1 < stage;
            const color = done ? "var(--ink-green)" : "var(--ink-gray)";
            if (a.row === b.row) {
              const right = b.x > a.x;
              const x1 = right ? a.x + a.w + 6 : a.x - 6;
              const x2 = right ? b.x - 8 : b.x + b.w + 8;
              const y = a.y + a.h / 2;
              return (
                <g key={i}>
                  <line x1={x1} y1={y} x2={x2} y2={y} stroke={color} strokeWidth={3} />
                  <Head x={x2} y={y} angle={right ? 0 : Math.PI} size={12} color={color} />
                </g>
              );
            }
            const x = a.x + a.w / 2;
            return (
              <g key={i}>
                <line x1={x} y1={a.y + a.h + 6} x2={x} y2={b.y - 8} stroke={color} strokeWidth={3} />
                <Head x={x} y={b.y - 8} angle={Math.PI / 2} size={12} color={color} />
              </g>
            );
          })}
          {block.loop && n > 1 && <LoopBack from={boxes[n - 1]} to={boxes[0]} bottom={pictureH - 12} />}
        </svg>
        {block.stages.map((s, i) => {
          const b = boxes[i];
          const state = i + 1 === stage ? "is-now" : i + 1 < stage ? "is-done" : "";
          return (
            <button
              key={i}
              type="button"
              className={`explore-stage ${state}`}
              style={{ left: b.x, top: b.y, width: b.w, height: b.h }}
              disabled={!canTry}
              onClick={() => go(i + 1)}
              aria-current={i + 1 === stage ? "step" : undefined}
            >
              <span className="explore-stage-n">{i + 1}</span>
              <span className="explore-stage-label" style={{ fontSize: labelSize(plain(s.label), b.w, L.wide) }}>
                {plain(s.label)}
              </span>
            </button>
          );
        })}
        <span className="explore-token" style={{ transform: `translate(${at.x + at.w - 10}px, ${at.y - 10}px)` }} aria-hidden />
      </Part>
      <Part L={L} name="result" className="explore-detail" live>
        <div className="explore-detail-label">
          Stage {stage} of {n}
        </div>
        <div className="explore-detail-title">{plain(now.label)}</div>
        {now.text && <p>{plain(now.text)}</p>}
      </Part>
      <div ref={controls}>
        <Part L={L} name="controls" className="explore-steps">
          <button type="button" className="sim-replay" disabled={!canTry || stage === 1} onClick={() => go(stage - 1)}>
            Back
          </button>
          <span className="explore-steps-note">{canTry ? "Step through it, or tap a stage" : `${tutorName ?? "Your tutor"} is taking you through it`}</span>
          <button type="button" className="sim-replay is-solid" disabled={!canTry || stage === n} onClick={() => go(stage + 1)}>
            Next
          </button>
        </Part>
      </div>
    </Card>
  );
}

/** The arrow from the last stage round to the first, along the bottom and up the left side. */
function LoopBack({ from, to, bottom }: { from: { x: number; y: number; w: number; h: number }; to: { x: number; y: number; w: number; h: number }; bottom: number }) {
  const x = MARGIN / 2;
  const startX = from.x + from.w / 2;
  const d = `M ${startX} ${from.y + from.h + 6} L ${startX} ${bottom} L ${x} ${bottom} L ${x} ${to.y + to.h / 2} L ${to.x - 8} ${to.y + to.h / 2}`;
  return (
    <g>
      <path d={d} fill="none" stroke="var(--ink-gray)" strokeWidth={3} strokeDasharray="8 6" strokeLinejoin="round" />
      <Head x={to.x - 8} y={to.y + to.h / 2} angle={0} size={12} color="var(--ink-gray)" />
    </g>
  );
}
