"use client";

import { useMemo, useRef, useState } from "react";
import type { ExplorerBlock } from "@codeeaq/shared-types";
import { badgeText, useOwnPresses } from "../controls";
import { useSimHost } from "../SimContext";
import { Card, Part } from "./Card";
import { explorerLayout } from "./layout";
import { shuffled, sortReport, sortResult } from "./words";
import { plain } from "@/features/board/plain";

// For practice: items to put into their groups. The student taps an item, then
// the group it belongs in (taps work on a phone, and with a keyboard); when all
// are placed they check, and the tutor is told how they did as their answer.

type SortBlock = Extract<ExplorerBlock, { kind: "sort" }>;

export function SortActivity({ block, width }: { block: SortBlock; width: number }) {
  const L = explorerLayout(block, width);
  const { onReport, canTry, tutorName } = useSimHost();
  const items = useMemo(() => shuffled(block.groups.flatMap((g) => g.items), block.id), [block]);
  const [placed, setPlaced] = useState<Record<string, number>>({});
  const [picked, setPicked] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  useOwnPresses(area);

  const key = useMemo(() => new Map(block.groups.flatMap((g, i) => g.items.map((item) => [item, i] as const))), [block]);
  const left = items.filter((item) => placed[item] === undefined);
  const result = checked ? sortResult(block, placed) : null;

  const put = (group: number | undefined) => {
    if (!picked || !canTry) return;
    setPlaced((p) => {
      const next = { ...p };
      if (group === undefined) delete next[picked];
      else next[picked] = group;
      return next;
    });
    setPicked(null);
    setChecked(false);
  };
  const check = () => {
    setChecked(true);
    setPicked(null);
    onReport?.(sortReport(block, placed), true);
  };
  const again = () => {
    // The ones in the right group stay; the rest go back to be sorted again.
    setPlaced((p) => Object.fromEntries(Object.entries(p).filter(([item, g]) => key.get(item) === g)));
    setChecked(false);
  };

  const chip = (item: string) => {
    const mark = checked ? (key.get(item) === placed[item] ? "is-right" : "is-wrong") : "";
    return (
      <button
        key={item}
        type="button"
        className={`explore-chip ${picked === item ? "is-picked" : ""} ${mark}`}
        disabled={!canTry || checked}
        aria-pressed={picked === item}
        onClick={(e) => {
          e.stopPropagation();
          setPicked(picked === item ? null : item);
        }}
      >
        {plain(item)}
      </button>
    );
  };

  return (
    <Card L={L} kind={block.kind} badge={badgeText(canTry, true)} watch={!canTry} title={block.text ?? `Sort these into ${block.groups.map((g) => g.name).join(" and ")}`}>
      <div ref={area}>
        <Part L={L} name="tray" className={`explore-tray ${picked && placed[picked] !== undefined ? "is-target" : ""}`}>
          <div className="explore-tray-label">{left.length ? (picked ? "Now tap the group it belongs in" : "Tap an item, then tap its group") : "All placed"}</div>
          <div className="explore-chips" onClick={() => put(undefined)}>
            {left.map(chip)}
          </div>
        </Part>
        <Part L={L} name="groups" className="explore-groups" style={{ gridTemplateColumns: L.wide ? `repeat(${block.groups.length}, 1fr)` : "1fr" }}>
          {block.groups.map((g, i) => (
            <div
              key={g.name}
              role="button"
              tabIndex={canTry && picked ? 0 : -1}
              className={`explore-group ${picked ? "is-target" : ""}`}
              onClick={() => put(i)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  put(i);
                }
              }}
              aria-label={`Put it in ${plain(g.name)}`}
            >
              <div className="explore-group-name">{plain(g.name)}</div>
              <div className="explore-chips">{items.filter((item) => placed[item] === i).map(chip)}</div>
            </div>
          ))}
        </Part>
        <Part L={L} name="footer" className="explore-footer" live>
          {!canTry ? (
            <span className="explore-steps-note">{tutorName ?? "Your tutor"} will give you this in practice.</span>
          ) : result ? (
            <>
              <span className={result.right === result.total ? "explore-score is-all" : "explore-score"}>
                {result.right === result.total ? `All ${result.total} right!` : `${result.right} of ${result.total} right. The red ones are in the wrong group.`}
              </span>
              {result.right < result.total && (
                <button type="button" className="sim-replay" onClick={again}>
                  Try again
                </button>
              )}
            </>
          ) : (
            <>
              <span className="explore-steps-note">{left.length ? `${left.length} left to place` : "Ready when you are"}</span>
              <button type="button" className="sim-replay is-solid" disabled={left.length > 0} onClick={check}>
                Check
              </button>
            </>
          )}
        </Part>
      </div>
    </Card>
  );
}
