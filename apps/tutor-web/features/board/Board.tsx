"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { isExplorerKind, type BoardBlock, type BoardState, type CalloutTone } from "@codeeaq/shared-types";
import { ChartFigure } from "./ChartFigure";
import { Diagram, Graph, NumberLine } from "./Figures";
import { MathBlock, MathText } from "./MathText";
import { CHOICE_MS, drawTimes, ROW_MS, startAt, writeMs } from "./reveal";
import { Flow, Labelled, Panels } from "./Scenes";
import { SimFit } from "@/features/sims/Sim";
import { ExplorerFit } from "@/features/sims/explorers/Explorer";

const CALLOUT: Record<CalloutTone, { label: string; className: string }> = {
  why: { label: "Why this matters", className: "border-accent bg-accent-soft" },
  problem: { label: "The problem", className: "border-(--ink-red) bg-[color-mix(in_oklab,var(--ink-red)_7%,transparent)]" },
  apply: { label: "Using it", className: "border-(--ink-green) bg-[color-mix(in_oklab,var(--ink-green)_8%,transparent)]" },
  tip: { label: "Tip", className: "border-(--ink-blue) bg-[color-mix(in_oklab,var(--ink-blue)_8%,transparent)]" },
  remember: { label: "Remember", className: "border-(--ink-amber) bg-[color-mix(in_oklab,var(--ink-amber)_10%,transparent)]" },
  example: { label: "Example", className: "border-(--ink-green) bg-[color-mix(in_oklab,var(--ink-green)_8%,transparent)]" },
  question: { label: "Your turn", className: "border-accent bg-accent-soft" },
};


const LETTERS = ["A", "B", "C", "D"];

/**
 * When each line of a block that grows a line at a time is written. Lines that
 * were on the board already (the first `kept`) have no moment: they stand as
 * they are, and the new ones follow one another from `at`.
 */
function lineTimes(lines: string[], kept: number, at: number): (number | undefined)[] {
  return lines.map((_, i) => (i < kept ? undefined : lines.slice(kept, i).reduce((t, line) => t + writeMs(line), at)));
}

/** A heading, with a line drawn under it once it is written. */
function Heading({ text, at }: { text: string; at: number }) {
  return (
    <h2 className="relative inline-block pb-2 text-2xl leading-tight font-bold sm:text-[1.7rem]">
      <MathText text={text} at={at} />
      <svg viewBox="0 0 200 8" preserveAspectRatio="none" className="absolute bottom-0 left-0 h-2 w-full text-accent/70" aria-hidden>
        <path d="M2 5 Q 50 1.5 100 4.5 T 198 3.5" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" pathLength={1} className="ink-draw" style={startAt(at + writeMs(text) - 150)} />
      </svg>
    </h2>
  );
}

/** A question Ceeq is asking, with answers the student can tap instead of saying one. */
function Choice({ block, at, onAnswer }: { block: Extract<BoardBlock, { kind: "choice" }>; at: number; onAnswer?: (answer: string) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const from = block.text ? at + writeMs(block.text) : at;
  return (
    <div>
      {block.text && (
        <p className="text-lg leading-relaxed font-bold sm:text-xl">
          <MathText text={block.text} at={at} />
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2.5" role="group" aria-label="Answers">
        {block.options.map((option, i) => {
          const chosen = picked === i;
          return (
            <button
              key={i}
              type="button"
              disabled={!onAnswer || picked !== null}
              aria-pressed={chosen}
              onClick={() => {
                setPicked(i);
                onAnswer?.(option);
              }}
              className={`ink-rise inline-flex min-h-12 items-center gap-2.5 rounded-full border-2 bg-surface py-2 pr-5 pl-2 text-left text-base font-semibold shadow-card transition duration-200 sm:text-lg ${
                chosen
                  ? "border-accent bg-accent-soft text-accent"
                  : picked !== null
                    ? "border-line opacity-50"
                    : "border-line enabled:hover:-translate-y-0.5 enabled:hover:border-accent enabled:hover:shadow-lift enabled:active:scale-[0.98]"
              }`}
              style={startAt(from + i * CHOICE_MS)}
            >
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${chosen ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted"}`}>
                {LETTERS[i]}
              </span>
              <MathText text={option} />
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-sm text-muted" aria-live="polite">
        {picked !== null ? "Answer sent." : onAnswer ? "Tap an answer, or say it." : null}
      </p>
    </div>
  );
}

/** One block, drawn from the moment `at` (see reveal.ts). `kept` is how many of its lines were there already. */
function Block({ block, at, kept, onAnswer }: { block: BoardBlock; at: number; kept: number; onAnswer?: (answer: string) => void }) {
  switch (block.kind) {
    case "heading":
      return <Heading text={block.text} at={at} />;
    case "text":
      return (
        <p className="text-lg leading-relaxed sm:text-xl">
          <MathText text={block.text} at={at} />
        </p>
      );
    case "math":
      return <MathBlock latex={block.latex} at={at} />;
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      // Each item is written when the one before it is done; its bullet comes with its first word.
      const starts = lineTimes(block.items, kept, block.title && !kept ? at + 250 : at);
      const list = (
        <Tag className={`space-y-1.5 pl-7 text-lg leading-relaxed sm:text-xl ${block.ordered ? "list-decimal" : "list-disc"} marker:text-accent`}>
          {block.items.map((item, i) => (
            <li key={i} className={starts[i] === undefined ? undefined : "ink-fade"} style={starts[i] === undefined ? undefined : startAt(starts[i])}>
              <MathText text={item} at={starts[i]} />
            </li>
          ))}
        </Tag>
      );
      return block.title ? (
        <div>
          <div className={`mb-1.5 text-lg font-bold sm:text-xl ${kept ? "" : "ink-fade"}`} style={kept ? undefined : startAt(at)}>
            <MathText text={block.title} />:
          </div>
          {list}
        </div>
      ) : (
        list
      );
    }
    case "notes": {
      // The title comes once, with the first line; after that only the lines that are added are written.
      const starts = lineTimes(block.points, kept, kept ? at : at + 250);
      return (
        <div>
          <div className={`mb-1.5 text-lg font-bold sm:text-xl ${kept ? "" : "ink-fade"}`} style={kept ? undefined : startAt(at)}>
            {block.title ?? "Notes"}:
          </div>
          <ul className="space-y-1.5 text-lg leading-snug sm:text-xl">
            {block.points.map((point, i) => (
              <li key={i} className={`flex gap-3 ${starts[i] === undefined ? "" : "ink-fade"}`} style={starts[i] === undefined ? undefined : startAt(starts[i])}>
                <span className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                <span className="min-w-0">
                  <MathText text={point} at={starts[i]} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      );
    }
    case "textbook": {
      // The textbook's words, under the notes: each term in blue, its definition after it.
      const starts = lineTimes(block.points, kept, kept ? at : at + 250);
      return (
        <div className="rounded-r-2xl border-l-4 border-(--ink-blue) bg-[color-mix(in_oklab,var(--ink-blue)_6%,transparent)] px-4 py-3">
          <div className={`mb-1.5 text-base font-bold text-(--ink-blue) ${kept ? "" : "ink-fade"}`} style={kept ? undefined : startAt(at)}>
            Textbook words
          </div>
          <ul className="space-y-2 text-lg leading-snug sm:text-xl">
            {block.points.map((point, i) => {
              const split = point.match(/^([^:]{1,48}):\s*(.+)$/);
              return (
                <li key={i} className={starts[i] === undefined ? "" : "ink-fade"} style={starts[i] === undefined ? undefined : startAt(starts[i])}>
                  {split ? (
                    <>
                      <span className="font-bold text-(--ink-blue)">{split[1].trim()}: </span>
                      <MathText text={split[2].trim()} at={starts[i]} />
                    </>
                  ) : (
                    <MathText text={point} at={starts[i]} />
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      );
    }
    case "callout": {
      const style = CALLOUT[block.tone];
      return (
        <div className={`ink-rise rounded-r-2xl border-l-4 px-4 py-3 text-lg leading-relaxed sm:text-xl ${style.className}`} style={startAt(at)}>
          <span className="font-bold">{style.label}: </span>
          <MathText text={block.text} at={at + 250} />
        </div>
      );
    }
    case "table":
      return (
        <div className="ink-rise overflow-x-auto rounded-xl border border-line bg-surface shadow-card" style={startAt(at)}>
          <table className="w-full text-left text-base sm:text-lg">
            <thead className="bg-surface-2">
              <tr>
                {block.headers.map((h, i) => (
                  <th key={i} className="px-3 py-2 font-bold">
                    <MathText text={h} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                // The rows are filled in one at a time.
                <tr key={r} className="ink-fade border-t border-line" style={startAt(at + 350 + r * ROW_MS)}>
                  {row.map((cell, c) => (
                    <td key={c} className="px-3 py-2">
                      <MathText text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "number_line":
      return <NumberLine block={block} at={at} />;
    case "graph":
      return <Graph block={block} at={at} />;
    case "diagram":
      return <Diagram block={block} at={at} />;
    case "panels":
      return <Panels block={block} at={at} />;
    case "flow":
      return <Flow block={block} at={at} />;
    case "labelled":
      return <Labelled block={block} at={at} />;
    case "chart":
      return <ChartFigure block={block} at={at} />;
    case "choice":
      return <Choice block={block} at={at} onAnswer={onAnswer} />;
    case "sim":
      return <SimFit block={block} />;
    case "formula_explorer":
    case "graph_explorer":
    case "process":
    case "sentence":
    case "sort":
    case "order":
      return <ExplorerFit block={block} />;
  }
}

/**
 * A block as it stands on the board. Its moment is fixed when it is first put
 * there: the board is redrawn whenever anything on it changes, and what has
 * already been drawn must not start again.
 */
function Drawn({ block, at, kept, onAnswer }: { block: BoardBlock; at: number; kept: number; onAnswer?: (answer: string) => void }) {
  const [start] = useState(at);
  return <Block block={block} at={start} kept={kept} onAnswer={onAnswer} />;
}

/** Whether the board has room, at its zoom, for the lesson's path beside its page. */
function useRoomBeside(zoom: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const room = width / zoom;
  return { ref, beside: room >= 1100 };
}

/**
 * The whiteboard. Blocks are written and drawn one after another as they
 * arrive; while the lesson is `paused` the drawing stands still with Ceeq's
 * voice. It is one page, read from top to bottom: each drawing across it, and
 * what explains it under it, with the lesson's path (`agenda`) beside it when
 * there is room. `hand` writes it in handwriting. `onAnswer`, while the student
 * can answer, takes a tapped answer to a question on the board.
 */
export function Board({
  board,
  empty,
  paused = false,
  hand = true,
  zoom = 1,
  agenda,
  onAnswer,
}: {
  board: BoardState;
  empty: ReactNode;
  paused?: boolean;
  hand?: boolean;
  zoom?: number;
  agenda?: ReactNode;
  onAnswer?: (answer: string) => void;
}) {
  const { ref, beside } = useRoomBeside(zoom);
  const lastId = board.blocks.at(-1)?.id;

  // Follow the newest writing, or the block Ceeq is pointing at.
  useEffect(() => {
    const target = board.highlight ? document.getElementById(`block-${board.highlight}`) : lastId ? document.getElementById(`block-${lastId}`) : null;
    target?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [lastId, board.blocks.length, board.highlight]);

  const times = drawTimes(board);
  const place = (block: BoardBlock) => (
    <div
      // A block that is replaced gets a new key, and so is drawn afresh; an explorer moves to its new values instead.
      key={block.kind === "sim" || isExplorerKind(block.kind) ? block.id : `${block.id}:${board.born?.[block.id] ?? 0}`}
      id={`block-${block.id}`}
      className={`@container scroll-m-24 rounded-2xl transition duration-300 ${
        board.highlight === block.id ? "bg-[rgb(186_226_255/0.3)] shadow-[0_0_0_3px_rgb(96_178_250/0.55)]" : ""
      } ${block.kind === "heading" ? "" : "px-1.5 py-0.5"}`}
    >
      <Drawn block={block} at={times[block.id] ?? 0} kept={board.kept?.[block.id] ?? 0} onAnswer={onAnswer} />
    </div>
  );

  const path = agenda && <div className="ink-fade">{agenda}</div>;

  return (
    <div ref={ref} className={`board h-full ${hand ? "board-hand" : ""}`} data-board-paused={paused || undefined}>
      <div className="h-full" style={{ zoom }}>
        {!board.blocks.length ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-surface text-accent shadow-lift ring-1 ring-line" aria-hidden>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-7 w-7">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" />
              </svg>
            </span>
            <div className="max-w-sm text-xl text-muted">{empty}</div>
          </div>
        ) : (
          <div className={beside ? "mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_15rem] items-start gap-x-12 px-8 py-8 xl:px-12" : "mx-auto max-w-4xl px-5 py-6 sm:px-8 sm:py-8"}>
            <div className="flex min-w-0 flex-col gap-6">{board.blocks.map(place)}</div>
            {beside && <div className="sticky top-6">{path}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
