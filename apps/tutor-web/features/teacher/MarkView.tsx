"use client";

import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { endOf } from "@/features/board/writing";
import { arrowDrawn, arrowHead, arrowLine, boxAround, drawnPart, FONT_PX, INK_COLOR, smoothPath, straightPath, STROKE_PX } from "./ink";
import type { Item, MarkStore } from "./marks";
import type { Mark } from "./plan";
import { piecesOf, wordsOf } from "./rich";
import { WidgetView } from "./widgets";

// Each mark on the board as the page shows it, drawn as far as the pen has got.
// The pen tells a mark how far it has got many times a second; the mark then
// changes its own page element directly, so that the rest of the board is left
// alone while the pen moves.

type Of<T extends Mark["type"]> = Extract<Mark, { type: T }>;

/**
 * Writes a line of board text into `el` as one span a piece: a word, a formula
 * in plain characters, or the space between. The board measures lines laid out
 * the same way, so a line takes the room it was given once it is written.
 */
export function fillWriting(el: HTMLElement, text: string): HTMLSpanElement[] {
  el.textContent = "";
  const pieces = piecesOf(text);
  // Each highlighter mark runs from its first word to its last, the spaces between included.
  const ends = new Map<number, [number, number]>();
  pieces.forEach((p, i) => {
    if (p.mark === undefined || p.kind === "space") return;
    const e = ends.get(p.mark);
    ends.set(p.mark, e ? [e[0], i] : [i, i]);
  });
  return pieces.map((p, i) => {
    const span = document.createElement("span");
    span.className = p.kind === "space" ? "tw-space" : "tw-word";
    span.textContent = wordsOf(p);
    span.style.setProperty("--dur", `${Math.max(60, p.dur)}ms`);
    const e = p.mark === undefined ? undefined : ends.get(p.mark);
    if (e && i >= e[0] && i <= e[1]) {
      // Only the ends of a mark are rounded and run a little past the words, so its pieces meet without overlapping.
      span.classList.add("tw-mark");
      if (i === e[0]) span.classList.add("tw-mark-start");
      if (i === e[1]) span.classList.add("tw-mark-end");
      // Its place in the mark, so the highlighter sweeps along the words in turn.
      span.style.setProperty("--i", String(i - e[0]));
    }
    el.appendChild(span);
    return span;
  });
}

/** Calls `apply` with how far the pen has got with the mark now, and each time that changes. */
function useDrawn(store: MarkStore, id: string, apply: (t: number) => void, deps: unknown[]) {
  useLayoutEffect(() => {
    apply(store.drawnOf(id));
    return store.onDrawn(id, apply);
  }, [store, id, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
}

const place = (x: number, y: number, scale = 1) => `translate(${x}px, ${y}px)${scale !== 1 ? ` scale(${scale})` : ""}`;

function WriteMark({ item, mark, store }: { item: Item; mark: Of<"write">; store: MarkStore }) {
  const ref = useRef<HTMLDivElement>(null);
  const scale = mark.scale ?? 1;
  const spans = useRef<HTMLSpanElement[]>([]);
  const ink = INK_COLOR[mark.ink].solid;

  useLayoutEffect(() => {
    const el = ref.current!;
    spans.current = fillWriting(el, mark.text);
    store.setElement(item.id, el);
    return () => store.setElement(item.id, null);
  }, [store, item.id, mark.text]);

  const pieces = useMemo(() => piecesOf(mark.text), [mark.text]);
  /** For each highlighter mark of the line, its last word. */
  const lastOfMark = useMemo(() => {
    const last = new Map<number, number>();
    pieces.forEach((p, i) => p.mark !== undefined && p.kind !== "space" && last.set(p.mark, i));
    return last;
  }, [pieces]);
  useDrawn(
    store,
    item.id,
    (t) => {
      const total = Math.max(1, endOf(pieces));
      const now = t >= 1 ? Infinity : t * total;
      const els = spans.current;
      for (let i = 0; i < pieces.length; i++) els[i]?.classList.toggle("tw-on", pieces[i].start <= now);
      // A mark goes under the highlighter once its last word is written.
      for (const [m, i] of lastOfMark) {
        const lit = pieces[i].start + pieces[i].dur <= now;
        pieces.forEach((p, j) => p.mark === m && els[j]?.classList.toggle("tw-lit", lit));
      }
    },
    [pieces, lastOfMark],
  );

  return (
    <div
      ref={ref}
      className={`teach-mark teach-write ${item.leaving ? "teach-leaving" : ""}`}
      style={{
        transform: place(mark.x, mark.y, scale),
        width: mark.w / scale,
        fontSize: FONT_PX[mark.size],
        fontWeight: mark.bold ? 700 : 400,
        textAlign: mark.align === "middle" ? "center" : "left",
        color: ink,
      }}
    />
  );
}

function StrokeMark({ item, mark, store }: { item: Item; mark: Of<"stroke">; store: MarkStore }) {
  const line = useRef<SVGPathElement>(null);
  const fill = useRef<SVGPathElement>(null);
  const thick = STROKE_PX[mark.thick ?? "m"];
  const color = INK_COLOR[mark.ink];
  const points = mark.points;
  const box = useMemo(() => boxAround(points, thick + 2), [points, thick]);
  const filled = mark.closed === true && mark.fill === true;

  useDrawn(
    store,
    item.id,
    (t) => {
      line.current?.setAttribute("d", smoothPath(drawnPart(points, t)));
      fill.current?.classList.toggle("is-on", t >= 1);
    },
    [points],
  );

  return (
    <svg
      className={`teach-mark ${item.leaving ? "teach-leaving" : ""}`}
      style={{ transform: place(mark.x + box.x, mark.y + box.y) }}
      width={box.w}
      height={box.h}
      viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
      aria-hidden
    >
      {/* A small closed shape (a bullet) is filled in; a bigger one gets a light wash of its ink. */}
      {filled && <path ref={fill} className="teach-fill" d={smoothPath(points, true)} fill={mark.thick === "s" ? color.solid : color.wash} />}
      <path
        ref={line}
        fill="none"
        stroke={color.solid}
        strokeWidth={thick}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={mark.dashed ? `${thick * 2.2} ${thick * 2.8}` : undefined}
      />
    </svg>
  );
}

function ArrowMark({ item, mark, store }: { item: Item; mark: Of<"arrow">; store: MarkStore }) {
  const shaftRef = useRef<SVGPathElement>(null);
  const headRef = useRef<SVGPathElement>(null);
  const thick = STROKE_PX.m;
  const color = INK_COLOR[mark.ink].solid;
  const { from, to, bend, head: hasHead, key } = mark;
  const line = useMemo(() => arrowLine(from, to, bend, key), [from, to, bend, key]);
  const head = useMemo(() => (hasHead ? arrowHead(line, thick) : []), [hasHead, line, thick]);
  const box = useMemo(() => boxAround([...line, ...head], thick + 2), [line, head, thick]);

  useDrawn(
    store,
    item.id,
    (t) => {
      const drawn = arrowDrawn(line, head, t);
      shaftRef.current?.setAttribute("d", smoothPath(drawn.line));
      headRef.current?.setAttribute("d", drawn.head.length > 1 ? straightPath(drawn.head) : "");
    },
    [line, head],
  );

  return (
    <svg
      className={`teach-mark ${item.leaving ? "teach-leaving" : ""}`}
      style={{ transform: place(mark.x + box.x, mark.y + box.y) }}
      width={box.w}
      height={box.h}
      viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
      fill="none"
      stroke={color}
      strokeWidth={thick}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path ref={shaftRef} strokeDasharray={mark.dashed ? `${thick * 2.2} ${thick * 2.8}` : undefined} />
      <path ref={headRef} />
    </svg>
  );
}

function WidgetMark({ item, mark, store }: { item: Item; mark: Of<"widget">; store: MarkStore }) {
  const inner = useRef<HTMLDivElement>(null);
  const picture = mark.widget.kind === "picture";

  useDrawn(
    store,
    item.id,
    (t) => {
      const el = inner.current;
      if (!el) return;
      if (picture) {
        // A picture is set down: it comes up and settles.
        const s = 0.6 + 0.4 * (1 - (1 - t) ** 3) + 0.06 * Math.sin(Math.PI * t);
        el.style.opacity = String(Math.min(1, t * 1.6));
        el.style.transform = t >= 1 ? "" : `scale(${s})`;
      } else {
        // Everything else comes up from left to right, as if written across.
        el.style.clipPath = t >= 1 ? "" : `inset(-8px ${(1 - t) * 100}% -8px -8px)`;
      }
    },
    [picture],
  );

  return (
    <div className={`teach-mark ${item.leaving ? "teach-leaving" : ""}`} style={{ transform: place(mark.x, mark.y), width: mark.w, height: mark.h }}>
      <div ref={inner} className="teach-widget">
        <WidgetView widget={mark.widget} w={mark.w} h={mark.h} />
      </div>
    </div>
  );
}

/** A mark on the board. It is drawn again only when it changes: moved, or being rubbed out. */
export const MarkItem = memo(function MarkItem({ item, store }: { item: Item; store: MarkStore }) {
  const { mark } = item;
  switch (mark.type) {
    case "write":
      return <WriteMark item={item} mark={mark} store={store} />;
    case "stroke":
      return <StrokeMark item={item} mark={mark} store={store} />;
    case "arrow":
      return <ArrowMark item={item} mark={mark} store={store} />;
    case "widget":
      return <WidgetMark item={item} mark={mark} store={store} />;
  }
});
