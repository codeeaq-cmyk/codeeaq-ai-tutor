"use client";

import { useEffect, useRef, useState } from "react";
import { isExplorerKind, type ExplorerBlock } from "@codeeaq/shared-types";
import { useSimHost } from "../SimContext";
import { explorerLayout } from "./layout";
import { FormulaExplorer } from "./FormulaExplorer";
import { GraphExplorer } from "./GraphExplorer";
import { ProcessExplorer } from "./ProcessExplorer";
import { SentenceExplorer } from "./SentenceExplorer";
import { SortActivity } from "./SortActivity";
import { OrderActivity } from "./OrderActivity";

// An explorer or activity on the board, whichever kind it is.

export function Explorer({ block, width }: { block: ExplorerBlock; width: number }) {
  switch (block.kind) {
    case "formula_explorer":
      return <FormulaExplorer block={block} width={width} />;
    case "graph_explorer":
      return <GraphExplorer block={block} width={width} />;
    case "process":
      return <ProcessExplorer block={block} width={width} />;
    case "sentence":
      return <SentenceExplorer block={block} width={width} />;
    // An activity sent again with other items is a new one: it starts afresh.
    case "sort":
      return <SortActivity key={JSON.stringify(block.groups)} block={block} width={width} />;
    case "order":
      return <OrderActivity key={JSON.stringify(block.items)} block={block} width={width} />;
  }
}

/** On the teacher's board, found by its id so that it takes what the tutor last sent. */
export function ExplorerMark({ id, w }: { id: string; w: number }) {
  const { blocks } = useSimHost();
  const found = blocks.get(id);
  const current = found && isExplorerKind(found.kind) ? (found as ExplorerBlock) : undefined;
  // Once the board moves on to the next topic, one left above stays as it was.
  const [kept, setKept] = useState(current);
  if (current && current !== kept) setKept(current);
  const block = current ?? kept;
  return block ? <Explorer block={block} width={w} /> : null;
}

/** The narrowest one is laid out; on a narrower screen it is shown smaller. */
const LEAST_W = 520;

/** On the plain board, which is a page: as wide as the page lets it be, and shrunk to fit a phone. */
export function ExplorerFit({ block }: { block: ExplorerBlock }) {
  const ref = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setRoom(el.clientWidth);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const width = Math.max(room, LEAST_W);
  const scale = room > 0 && room < LEAST_W ? room / LEAST_W : 1;
  const { h } = explorerLayout(block, width);
  return (
    <div ref={ref} className="w-full" style={{ height: room ? h * scale : undefined }}>
      {room > 0 && (
        <div style={{ transform: scale < 1 ? `scale(${scale})` : undefined, transformOrigin: "0 0", width }}>
          <Explorer block={block} width={width} />
        </div>
      )}
    </div>
  );
}
