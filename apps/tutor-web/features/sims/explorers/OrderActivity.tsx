"use client";

import { useRef, useState } from "react";
import type { ExplorerBlock } from "@codeeaq/shared-types";
import { badgeText, useOwnPresses } from "../controls";
import { useSimHost } from "../SimContext";
import { Card, Part } from "./Card";
import { explorerLayout } from "./layout";
import { orderReport, orderResult, shuffled } from "./words";
import { plain } from "@/features/board/plain";

// For practice: steps or events to put in order, moved up and down with
// buttons (as easy with a finger as with a keyboard). When the student checks,
// each is marked, and the tutor is told how they did as their answer.

type OrderBlock = Extract<ExplorerBlock, { kind: "order" }>;

export function OrderActivity({ block, width }: { block: OrderBlock; width: number }) {
  const L = explorerLayout(block, width);
  const { onReport, canTry, tutorName } = useSimHost();
  const [order, setOrder] = useState(() => shuffled(block.items, block.id));
  const [checked, setChecked] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  useOwnPresses(area);

  const move = (i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
    setChecked(false);
  };
  const result = checked ? orderResult(block, order) : null;

  return (
    <Card L={L} kind={block.kind} badge={badgeText(canTry, true)} watch={!canTry} title={block.text ?? "Put these in order"}>
      <div ref={area}>
        <Part L={L} name="list" className="explore-order">
          {order.map((item, i) => {
            const mark = checked ? (block.items[i] === item ? "is-right" : "is-wrong") : "";
            return (
              <div key={item} className={`explore-order-row ${mark}`}>
                <span className="explore-stage-n">{i + 1}</span>
                <span className="explore-order-text">{plain(item)}</span>
                <button type="button" className="explore-move" disabled={!canTry || i === 0} onClick={() => move(i, -1)} aria-label={`Move "${plain(item)}" up`}>
                  ↑
                </button>
                <button type="button" className="explore-move" disabled={!canTry || i === order.length - 1} onClick={() => move(i, 1)} aria-label={`Move "${plain(item)}" down`}>
                  ↓
                </button>
              </div>
            );
          })}
        </Part>
        <Part L={L} name="footer" className="explore-footer" live>
          {!canTry ? (
            <span className="explore-steps-note">{tutorName ?? "Your tutor"} will give you this in practice.</span>
          ) : result ? (
            <span className={result.right === result.total ? "explore-score is-all" : "explore-score"}>
              {result.right === result.total ? "All in the right order!" : `${result.right} of ${result.total} in the right place. Move the red ones and check again.`}
            </span>
          ) : (
            <span className="explore-steps-note">Use the arrows to move them</span>
          )}
          {canTry && (!result || result.right < result.total) && (
            <button
              type="button"
              className="sim-replay is-solid"
              onClick={() => {
                setChecked(true);
                onReport?.(orderReport(block, order), true);
              }}
            >
              Check
            </button>
          )}
        </Part>
      </div>
    </Card>
  );
}
