"use client";

import "./teacher.css";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { BoardBlock, BoardState } from "@codeeaq/shared-types";
import type { SpeechFeed } from "@/features/voice/spoken";
import { Camera, centredX, clampCam, fitZoomFor, sizeFits, zoomAbout, type Cam } from "./camera";
import { cuesOf, partOf, rankOf } from "./cues";
import { SpeechGate } from "./gate";
import { FONT_PX } from "./ink";
import { MarkStore } from "./marks";
import { fillWriting, MarkItem } from "./MarkView";
import { CENTRED_KINDS, inkBox, LETTERS, sketchBlock, type Mark, type Measure, type Sketch } from "./plan";
import { markId, Pen, type Box } from "./pen";
import { plainText } from "./rich";
import { ring, type Vec } from "./sketch";
import { mathHtml, tableHtml } from "./widgets";

// The lesson's whiteboard as an open page that the tutor writes and draws on in
// front of the student, read from top to bottom: each drawing (a flowchart, a
// diagram) drawn stroke by stroke across the page, and what explains it written
// in handwriting under it, with the tutor's pen and name moving to wherever
// they are writing. The student can scroll or
// drag up and down to look around, but not change anything; the board follows
// the pen until they do, and a button brings it back. A wiped board is not
// lost: the next one starts below it.

/** The board's layout, in board units: a margin, then one column down the page, wider on a wide screen. */
const MARGIN = 48;
const GAP_Y = 44;
const WIDE = 960;
const NARROW = 520;
const PAGE_GAP = 220;
/** A board this wide on screen, in pixels, takes the wide page. */
const WIDE_FROM = 900;
/** The squares of the paper's dot grid, in board units. */
const GRID = 24;
/** How far the student moves a finger or the mouse before it counts as moving the board. */
const DRAG_FROM = 4;
/** The pen rests out of the way once it has been still this long. */
const PEN_REST_MS = 5000;

/** A strong colour for each tutor's pen and name. */
const PEN_COLOR: Record<string, string> = { ceeq: "#4f46e5", meera: "#0d9488", kabir: "#ea580c", anaya: "#9333ea", vikram: "#1d4ed8", bolt: "#ca8a04" };

interface Placed {
  born: number;
  /** The block's marks on the board go together under this name (see MarkStore). */
  group: string;
  sketch: Sketch;
  origin: Vec;
  /** Each mark on the board (or on its way): its id, and what it looks like. */
  shapes: Map<string, { id: string; sig: string }>;
  /** The ring round the block while the tutor is talking about it, if there is one. */
  ring?: string;
}

/** A page of the board: one board's worth of writing, from a wipe to the next. */
interface Page {
  index: number;
  top: number;
  /** The blocks on it, in order, as last laid out. */
  blocks: BoardBlock[];
  placed: Map<string, Placed>;
}

const signature = (mark: Mark) => JSON.stringify({ ...mark, x: 0, y: 0 });
const pageWidth = (isWide: boolean) => (isWide ? WIDE : NARROW);
const boardWidth = (isWide: boolean) => 2 * MARGIN + pageWidth(isWide);
/**
 * Whether a board `screenW` pixels across takes the wide page: it must be wide
 * enough, and the wide page at the student's size must still fit across it,
 * since the board never goes off the sides (a larger size takes the narrow page).
 */
const takesWidePage = (screenW: number, size: number) => screenW >= WIDE_FROM && sizeFits(screenW, boardWidth(true), size);

/** The tutor's pen, with their name beside it, where they are writing. */
function TutorPen({ color, name }: { color: string; name: string }) {
  return (
    <>
      <svg width="36" height="36" viewBox="0 0 36 36" style={{ position: "absolute", left: -3, top: -33, filter: "drop-shadow(0 2px 3px rgb(0 0 0 / 0.25))" }}>
        <path d="M4 32 L8 22 L26 4 a3 3 0 0 1 4.2 0 l1.8 1.8 a3 3 0 0 1 0 4.2 L14 28 Z" fill={color} stroke="white" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M4 32 L8 22 L14 28 Z" fill="#fde8c8" stroke="white" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M4 32 L5.6 28.2 L7.8 30.4 Z" fill="#1f2937" />
      </svg>
      <span className="absolute top-1 left-6 rounded-full px-2.5 py-0.5 text-[13px] font-bold whitespace-nowrap text-white shadow-md" style={{ background: color }}>
        {name}
      </span>
    </>
  );
}

export interface TeacherBoardProps {
  board: BoardState;
  empty: ReactNode;
  paused?: boolean;
  hand?: boolean;
  zoom?: number;
  agenda?: ReactNode;
  onAnswer?: (answer: string) => void;
  tutor: { id: string; name: string };
  /** The tutor's speech as the student hears it: diagrams are built up piece by piece as it comes to them (see gate.ts). */
  speech?: SpeechFeed;
  /** How fast the tutor's voice plays (1 as spoken): the pen writes at the same pace. */
  speed?: number;
}

export default function TeacherBoard({ board, empty, paused = false, hand = true, zoom = 1, agenda, onAnswer, tutor, speech, speed = 1 }: TeacherBoardProps) {
  const penColor = PEN_COLOR[tutor.id] ?? "#4f46e5";
  const [ready, setReady] = useState(false);
  const [follow, setFollow] = useState(true);
  const [showPath, setShowPath] = useState(true);
  /** How wide the board is on screen, in pixels. */
  const [screenW, setScreenW] = useState(0);
  const wide = takesWidePage(screenW, zoom);
  const followRef = useRef(true);
  const wideRef = useRef(true);
  const zoomRef = useRef(zoom);
  const placed = useRef(new Map<string, Placed>());
  const page = useRef({ index: 0, top: MARGIN, wipes: board.wipes ?? 0 });
  /** The pages before this one, which stay up above it, and the blocks on this one as last laid out. */
  const pastPages = useRef<Page[]>([]);
  const pageBlocks = useRef<BoardBlock[]>([]);
  /** How wide the page is that the board's blocks were laid out for, in board units. */
  const laidOutAt = useRef(pageWidth(true));
  const highlight = useRef<{ block: string | null; id: string | null }>({ block: null, id: null });
  /** The top of the page the pen is on: following it, the camera does not go back up past it. */
  const floorRef = useRef(0);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HTMLDivElement | null>(null);
  const penRef = useRef<HTMLDivElement | null>(null);
  const measureRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);

  const store = useMemo(() => new MarkStore(), []);
  const groups = useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot);
  const pen = useMemo(() => new Pen(store), [store]);
  const gate = useMemo(() => new SpeechGate(speech ?? null), [speech]);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  // The tutor's pen on the page: where the tip is, the same size at any zoom, and out of the way once it rests.
  const restTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const placePen = useCallback(
    (z: number) => {
      const el = penRef.current;
      if (!el) return;
      const at = pen.at;
      el.style.transform = `translate(${at.x}px, ${at.y}px) scale(${1 / z})`;
    },
    [pen],
  );

  const camera = useMemo(() => new Camera(), []);
  useEffect(() => {
    camera.setPaint((cam) => {
      const world = worldRef.current;
      const view = viewportRef.current;
      if (!world || !view) return;
      world.style.transform = `scale(${cam.z}) translate(${cam.x}px, ${cam.y}px)`;
      // The paper's dots move and grow with the board.
      const step = GRID * cam.z;
      view.style.backgroundSize = `${step}px ${step}px`;
      view.style.backgroundPosition = `${cam.x * cam.z}px ${cam.y * cam.z}px`;
      placePen(cam.z);
    });
    return () => camera.stop();
  }, [camera, placePen]);

  useEffect(() => {
    pen.setOnTip(() => {
      placePen(camera.get().z);
      const el = penRef.current;
      if (!el) return;
      el.classList.remove("is-resting");
      clearTimeout(restTimer.current);
      restTimer.current = setTimeout(() => el.classList.add("is-resting"), PEN_REST_MS);
    });
    return () => clearTimeout(restTimer.current);
  }, [pen, camera, placePen]);

  const screen = useCallback(() => {
    const el = viewportRef.current;
    return { w: el?.clientWidth ?? 0, h: el?.clientHeight ?? 0 };
  }, []);

  /** The view `cam` would give, kept on the board. */
  const keepOnBoard = useCallback(
    (cam: Cam) => clampCam(cam, { screen: screen(), width: boardWidth(wideRef.current), bottom: store.bottom(page.current.top) }),
    [screen, store],
  );

  /** The zoom that shows the board's full width, times the student's own size, never wider than the screen. */
  const fitZoom = useCallback(() => fitZoomFor(screen().w, boardWidth(wideRef.current), zoomRef.current), [screen]);

  /** Moves the camera to keep `bounds` on screen, at the zoom that shows the board's full width. */
  const keepInView = useCallback(
    (bounds: Box | null, opts: { force?: boolean; instant?: boolean; toTop?: boolean } = {}) => {
      if (!followRef.current && !opts.force) return;
      const { w, h } = screen();
      if (!w || !h) return;
      const z = fitZoom();
      const cam = camera.get();
      let top = -cam.y;
      // The answers to tap, when they are up, cover the foot of the board: what is written stays above them.
      const answers = hostRef.current?.querySelector<HTMLElement>("[data-answers]")?.offsetHeight ?? 0;
      const viewH = (h - (answers ? answers + 24 : 0)) / z;
      if (bounds && opts.toTop) {
        floorRef.current = bounds.y;
        top = bounds.y - 40 / z;
      } else if (bounds) {
        const bottom = bounds.y + bounds.h;
        if (opts.force || bottom > top + viewH - 90 / z || bounds.y < top + 30 / z) {
          // Bring the mark into view with room below it for what comes next, but never past its top.
          top = Math.min(bounds.y - 40 / z, bottom - viewH * 0.62);
          top = Math.max(top, bounds.y - viewH + Math.min(bounds.h, viewH * 0.6) + 60 / z);
        }
      }
      const left = centredX(w, z, boardWidth(wideRef.current));
      top = Math.max(top, floorRef.current - 40 / z);
      const next = { x: left, y: -Math.max(0, top), z };
      if (Math.abs(next.x - cam.x) < 1 && Math.abs(next.y - cam.y) < 1 && Math.abs(next.z - cam.z) < 0.001) return;
      camera.set(next, opts.instant ? 0 : 520);
    },
    [camera, screen, fitZoom],
  );

  useEffect(() => pen.setOnMark((b) => keepInView(b)), [pen, keepInView]);
  useEffect(() => {
    pen.start();
    return () => pen.dispose();
  }, [pen]);
  useEffect(() => {
    gate.start();
    return () => gate.dispose();
  }, [gate]);
  useEffect(() => pen.setPaused(paused), [pen, paused]);
  useEffect(() => pen.setPace(speed), [pen, speed]);

  /** The student has taken the camera: the board stops following the pen. */
  const stopFollowing = useCallback(() => {
    camera.stop();
    if (!followRef.current) return;
    followRef.current = false;
    setFollow(false);
  }, [camera]);

  useEffect(() => {
    wideRef.current = wide;
  }, [wide]);

  // The board's width on screen decides the width of its page, and how far the camera zooms to show it.
  useEffect(() => {
    const el = viewportRef.current!;
    const measure = () => setScreenW(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // The student moves up and down the board, never sideways: the wheel scrolls it, a finger or the mouse drags
  // it, and the arrow keys move it when it has the keyboard. Ctrl with the wheel, and a pinch, are left to the
  // browser, which makes the whole page bigger; the board then fits itself to its new width.
  useEffect(() => {
    const el = viewportRef.current!;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? el.clientHeight : 1;
      // Shift turns the wheel sideways in most apps; here there is only up and down.
      const dy = (e.deltaY || (e.shiftKey ? e.deltaX : 0)) * unit;
      if (!dy) return;
      stopFollowing();
      const cam = camera.get();
      camera.set(keepOnBoard({ ...cam, y: cam.y - dy / cam.z }));
    };

    // One finger (or the mouse) moves the board; a second finger is left alone.
    let finger: { id: number; startY: number; y: number } | null = null;
    let moving = false;
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (finger) return;
      el.setPointerCapture(e.pointerId);
      finger = { id: e.pointerId, startY: e.clientY, y: e.clientY };
      moving = false;
    };
    const onMove = (e: PointerEvent) => {
      if (!finger || e.pointerId !== finger.id) return;
      const was = finger.y;
      finger.y = e.clientY;
      if (!moving && Math.abs(e.clientY - finger.startY) < DRAG_FROM) return;
      if (!moving) {
        moving = true;
        stopFollowing();
        el.classList.add("is-dragging");
      }
      const cam = camera.get();
      camera.set(keepOnBoard({ ...cam, y: cam.y + (e.clientY - was) / cam.z }));
    };
    const onUp = (e: PointerEvent) => {
      if (!finger || e.pointerId !== finger.id) return;
      finger = null;
      el.classList.remove("is-dragging");
    };
    const onKey = (e: KeyboardEvent) => {
      const step = { ArrowDown: 60, ArrowUp: -60, PageDown: el.clientHeight * 0.8, PageUp: -el.clientHeight * 0.8 }[e.key];
      if (step === undefined) return;
      e.preventDefault();
      stopFollowing();
      const cam = camera.get();
      camera.set(keepOnBoard({ ...cam, y: cam.y - step / cam.z }), 200);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("keydown", onKey);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("keydown", onKey);
    };
  }, [camera, keepOnBoard, stopFollowing]);

  // The fonts the board writes in, loaded before anything is measured in them (but never waited on for long).
  useEffect(() => {
    let live = true;
    const css = getComputedStyle(rootRef.current!);
    const families = ["--font-shantell", "--font-hand", "--font-jakarta"].map((v) => css.getPropertyValue(v).trim()).filter(Boolean);
    const loads = families.flatMap((f) => [`400 24px ${f}`, `700 24px ${f}`]).map((spec) => document.fonts.load(spec).catch(() => []));
    loads.push(document.fonts.load("24px KaTeX_Main").catch(() => []));
    void Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, 3000))]).then(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, []);

  const measure = useMemo<Measure>(() => {
    // A new set of sizes for each kind of writing (handwriting or plain type).
    void hand;
    const sizes = new Map<string, { w: number; h: number }>();
    const host = () => measureRef.current ?? document.body;
    return {
      text(text, size, maxWidth, opts) {
        const scale = opts?.scale ?? 1;
        const width = maxWidth === null ? null : Math.max(16, Math.floor(maxWidth / scale));
        const key = `${size}|${width}|${opts?.bold ? 1 : 0}|${text}`;
        let r = sizes.get(key);
        if (!r) {
          // Laid out just as the board writes it (see MarkView), out of sight.
          const el = document.createElement("div");
          el.className = "teach-write";
          el.style.fontSize = `${FONT_PX[size]}px`;
          el.style.fontWeight = opts?.bold ? "700" : "400";
          el.style.width = "max-content";
          el.style.maxWidth = width === null ? "none" : `${width}px`;
          fillWriting(el, text);
          host().appendChild(el);
          const b = el.getBoundingClientRect();
          el.remove();
          // A line that is not to wrap is given a hair more room than it needs, so that it does not.
          r = { w: Math.ceil(b.width) + (width === null ? 1 : 0), h: Math.ceil(b.height) };
          sizes.set(key, r);
        }
        return { w: r.w * scale, h: r.h * scale };
      },
      widget(widget, maxWidth) {
        const el = document.createElement("div");
        el.style.width = `${maxWidth}px`;
        const inner = document.createElement("div");
        inner.style.display = "inline-block";
        // Safe: the same escaped markup the widget shows (see widgets.tsx).
        inner.innerHTML = widget.kind === "math" ? `<div class="teach-math">${mathHtml(widget.latex)}</div>` : tableHtml(widget.headers, widget.rows);
        el.appendChild(inner);
        host().appendChild(el);
        const r = inner.getBoundingClientRect();
        el.remove();
        return { w: Math.min(maxWidth, Math.ceil(r.width) + 6), h: Math.ceil(r.height) + 6 };
      },
    };
  }, [hand]);

  /**
   * Where each block of a page goes: one under another down the page from `top`, in the order they came, each
   * drawing in the middle. Gives how far down the page reaches.
   */
  const layout = useCallback(
    (blocks: BoardBlock[], on: Map<string, Placed>, top: number) => {
      const width = laidOutAt.current;
      let y = top;
      let bottom = top;
      for (const block of blocks) {
        const p = on.get(block.id);
        if (!p) continue;
        const x = CENTRED_KINDS.has(block.kind) ? Math.max(0, (width - p.sketch.w) / 2) : 0;
        p.origin = { x: MARGIN + x, y };
        bottom = y + p.sketch.h;
        y += p.sketch.h + GAP_Y;
        store.place(p.group, p.origin);
      }
      return bottom;
    },
    [store],
  );

  /** How big a mark's writing comes out. */
  const sizeOf = useCallback((mark: Mark) => (mark.type === "write" ? measure.text(mark.text, mark.size, mark.w, { bold: mark.bold, scale: mark.scale }) : undefined), [measure]);

  /** The ring round a block's words and drawing themselves, not the whole width they could have taken. */
  const ringFor = useCallback(
    (block: string, sketch: Sketch): Mark => {
      const ink = inkBox(sketch, measure);
      return { type: "stroke", key: "ring", x: ink.x, y: ink.y, points: ring(ink.w, ink.h, `${block}:ring`), ink: "light-blue", thick: "l" };
    },
    [measure],
  );

  /**
   * The whole board laid out again for a page `width` across, after the board's width on screen, the student's
   * size or the kind of writing has changed: every block made to fit at once, without the pen going over it again,
   * and the pages stacked one under another again. Nothing is left off the side of the board.
   */
  const relayout = useCallback(
    (width: number) => {
      laidOutAt.current = width;
      const pages: Page[] = [...pastPages.current, { index: page.current.index, top: page.current.top, blocks: pageBlocks.current, placed: placed.current }];
      let top = pages[0].top;
      for (const pg of pages) {
        pg.top = top;
        for (const block of pg.blocks) {
          const p = pg.placed.get(block.id);
          if (!p) continue;
          const sketch = sketchBlock(block, width, measure);
          const shapes = new Map<string, { id: string; sig: string }>();
          for (const mark of sketch.marks) {
            const sig = signature(mark);
            const old = p.shapes.get(mark.key);
            const id = old?.id ?? markId(pg.index, block.id, p.born, mark.key);
            shapes.set(mark.key, { id, sig });
            if (old && old.sig === sig) {
              store.moveMark(id, mark.x, mark.y);
              continue;
            }
            // On the board already, or a new line of writing that has wrapped differently: it takes its new shape
            // at once. A mark the pen has still to make is made in its new shape when the pen comes to it.
            if (store.has(id) || !old) store.redo({ id, group: p.group, mark, size: sizeOf(mark) });
          }
          store.remove([...p.shapes].filter(([key]) => !shapes.has(key)).map(([, old]) => old.id));
          p.sketch = sketch;
          p.shapes = shapes;
          if (p.ring && store.has(p.ring)) store.redo({ id: p.ring, group: p.group, mark: ringFor(block.id, sketch) });
        }
        top = layout(pg.blocks, pg.placed, top) + PAGE_GAP;
      }
      page.current.top = pages[pages.length - 1].top;
      if (page.current.index > 0) floorRef.current = page.current.top;
    },
    [measure, store, sizeOf, ringFor, layout],
  );

  // A new width for the page, or the other kind of writing (whose words take other room), lays the board out again.
  const laidOutWith = useRef<Measure | null>(null);
  useEffect(() => {
    if (!ready) return;
    const width = pageWidth(wide);
    if (width === laidOutAt.current && measure === laidOutWith.current) return;
    laidOutWith.current = measure;
    relayout(width);
  }, [ready, wide, measure, relayout]);

  // The tutor's blocks, made into marks on the board: new ones drawn, changed ones redrawn, and those taken away rubbed out.
  useEffect(() => {
    if (!ready) return;

    // A wiped board: what was on it stays above, and a fresh one starts below.
    if ((board.wipes ?? 0) !== page.current.wipes) {
      const bottom = store.bottom(page.current.top);
      pastPages.current.push({ index: page.current.index, top: page.current.top, blocks: pageBlocks.current, placed: new Map(placed.current) });
      pageBlocks.current = [];
      page.current = { index: page.current.index + 1, top: bottom + PAGE_GAP, wipes: board.wipes ?? 0 };
      placed.current.clear();
      highlight.current = { block: null, id: null };
      // Like a wiped board: the clean page fills the view, and what was before is up above if the student scrolls back.
      const index = page.current.index;
      pen.enqueue(0, async () => {
        if (page.current.index === index) keepInView({ x: 0, y: page.current.top, w: 1, h: 1 }, { toTop: true });
      });
    }

    // Blocks taken off the board are rubbed out at once, before anything is written where they were
    // (the tutor may have written the next goal's blocks first, which now move up into their place).
    const here = new Set(board.blocks.map((b) => b.id));
    for (const [id, p] of placed.current) {
      if (here.has(id)) continue;
      void pen.erase([...p.shapes.values()].map((s) => s.id));
      placed.current.delete(id);
    }

    // New and changed blocks are planned; what is to be drawn is listed in order.
    const toDraw: { block: string; born: number; mark: Mark; part: number | null; cues: string[] }[] = [];
    for (const block of board.blocks) {
      const born = board.born?.[block.id] ?? 0;
      const before = placed.current.get(block.id);
      if (before && before.born === born) continue;
      const sketch = sketchBlock(block, laidOutAt.current, measure);
      const shapes = new Map<string, { id: string; sig: string }>();
      const gone: string[] = [];
      const fresh: Mark[] = [];
      for (const mark of sketch.marks) {
        const sig = signature(mark);
        const old = before?.shapes.get(mark.key);
        if (old && old.sig === sig) {
          // Just as it was: it stays, moving if the block has grown round it.
          shapes.set(mark.key, old);
          store.moveMark(old.id, mark.x, mark.y);
          continue;
        }
        if (old) gone.push(old.id);
        shapes.set(mark.key, { id: markId(page.current.index, block.id, born, mark.key), sig });
        fresh.push(mark);
      }
      // A diagram is built up a piece at a time, in step with what the tutor says: each piece, with the arrow
      // that leads to it, follows the one before, and those after the first wait for the tutor to reach them.
      if (gate.on) {
        fresh.sort((a, b) => rankOf(block, a.key) - rankOf(block, b.key));
        const parts = fresh.map((m) => partOf(block, m.key)).filter((p): p is number => p !== null);
        if (parts.length) gate.open(`${block.id}@${born}`, Math.min(...parts));
      }
      for (const mark of fresh) {
        const part = gate.on ? partOf(block, mark.key) : null;
        toDraw.push({ block: block.id, born, mark, part, cues: part === null ? [] : cuesOf(block, part) });
      }
      for (const [key, old] of before?.shapes ?? []) if (!sketch.marks.some((m) => m.key === key)) gone.push(old.id);
      if (gone.length) pen.enqueue(300, () => pen.erase(gone));
      const group = before?.group ?? `p${page.current.index}-${block.id}`;
      placed.current.set(block.id, { born, group, sketch, origin: before?.origin ?? { x: MARGIN, y: page.current.top }, shapes });
    }

    // Everything takes its place; what is on the board already slides there.
    layout(board.blocks, placed.current, page.current.top);
    pageBlocks.current = board.blocks;

    // Then the pen makes the new marks one after another: first what goes up at once (a heading, a line of
    // notes, the first piece of a drawing), then the pieces of drawings that wait for the tutor to reach them.
    const first = new Map<string, number>();
    for (const d of toDraw) if (d.part !== null) first.set(`${d.block}@${d.born}`, Math.min(first.get(`${d.block}@${d.born}`) ?? d.part, d.part));
    const waitsFor = (d: (typeof toDraw)[number]) => gate.on && d.part !== null && d.part > (first.get(`${d.block}@${d.born}`) ?? d.part);
    toDraw.sort((a, b) => Number(waitsFor(a)) - Number(waitsFor(b)));
    for (const d of toDraw) {
      const { block, born, mark, part, cues } = d;
      const id = markId(page.current.index, block, born, mark.key);
      // Taken off the board, or replaced by a different mark, before the pen got to it. A mark the tutor sent
      // again unchanged (a line of notes, with another line added after it) is still the one to make.
      const stillWanted = () => {
        const p = placed.current.get(block);
        const s = p?.shapes.get(mark.key);
        return p && s && s.id === id && !store.has(id) ? p : null;
      };
      const version = `${block}@${born}`;
      // A piece that waits for the tutor lets other writing go ahead of it, but not the rest of its drawing.
      const ready = waitsFor(d) && part !== null ? gate.readiness(version, part, cues, () => pen.held) : undefined;
      pen.enqueue(
        Pen.timeOf(mark),
        async () => {
          const p = stillWanted();
          if (!p) return;
          const now = p.sketch.marks.find((m) => m.key === mark.key) ?? mark;
          await pen.make(now, id, p.group, sizeOf(now));
        },
        { lane: first.has(version) ? version : undefined, ready: ready && (() => !stillWanted() || ready()) },
      );
    }

    // A ring round the block the tutor is talking about.
    const wanted = board.highlight && placed.current.has(board.highlight) ? board.highlight : null;
    if (wanted !== highlight.current.block) {
      if (highlight.current.id) {
        const old = highlight.current.id;
        const was = highlight.current.block ? placed.current.get(highlight.current.block) : undefined;
        if (was?.ring === old) was.ring = undefined;
        pen.enqueue(300, () => pen.erase([old]));
      }
      highlight.current = { block: wanted, id: null };
      if (wanted) {
        const p = placed.current.get(wanted)!;
        const id = markId(page.current.index, `ring-${wanted}`, Date.now(), "ring");
        highlight.current.id = id;
        p.ring = id;
        const mark = ringFor(wanted, p.sketch);
        pen.enqueue(Pen.timeOf(mark), async () => {
          const now = placed.current.get(wanted);
          if (!now || highlight.current.id !== id) return;
          await pen.make(now.ring === id ? ringFor(wanted, now.sketch) : mark, id, now.group);
        });
      }
    }
  }, [board, ready, pen, gate, store, measure, layout, keepInView, sizeOf, ringFor]);

  // A change of width (any change: the board always fits across the screen) or size shows the board at the new
  // size: still following the pen, or, once the student has looked away, still looking at the same place.
  useEffect(() => {
    if (!ready) return;
    if (followRef.current) {
      keepInView({ ...pen.at, w: 1, h: 1 }, { instant: true });
      return;
    }
    const { w, h } = screen();
    camera.set(keepOnBoard(zoomAbout(camera.get(), fitZoom(), w / 2, h / 2)));
  }, [ready, screenW, wide, zoom, keepInView, keepOnBoard, fitZoom, camera, screen, pen]);

  const closePath = useCallback(() => setShowPath(false), []);

  // Once the tutor is writing, the path would sit over the drawings: it shows for a moment, then tucks itself away.
  const writing = board.blocks.length > 0;
  useEffect(() => {
    if (!showPath || !writing) return;
    const t = setTimeout(closePath, 6000);
    return () => clearTimeout(t);
  }, [showPath, writing, closePath]);

  const followAgain = () => {
    followRef.current = true;
    setFollow(true);
    keepInView({ ...pen.at, w: 1, h: 1 }, { force: true });
  };

  // The question on the board the student can answer by tapping, if there is one.
  const question = [...board.blocks].reverse().find((b): b is Extract<BoardBlock, { kind: "choice" }> => b.kind === "choice");
  const questionKey = question ? `${question.id}:${board.born?.[question.id] ?? 0}` : null;

  return (
    <div ref={rootRef} className={`board teacher-board relative h-full overflow-hidden ${hand ? "board-hand" : ""}`} data-board-paused={paused || undefined}>
      <div ref={viewportRef} className="teach-viewport" role="region" aria-label="Whiteboard" tabIndex={0}>
        <div ref={worldRef} className="teach-world">
          {groups.map((g) => (
            <div key={g.key} className="teach-group" style={{ transform: `translate(${g.origin.x}px, ${g.origin.y}px)` }}>
              {g.items.map((item) => (
                <MarkItem key={item.id} item={item} store={store} />
              ))}
            </div>
          ))}
          <div ref={penRef} className="teach-pen is-resting" aria-hidden>
            <TutorPen color={penColor} name={tutor.name} />
          </div>
        </div>
      </div>
      <div ref={measureRef} className="teach-measure" aria-hidden />

      <div ref={hostRef} className="pointer-events-none absolute inset-0 z-[300]">
        {!board.blocks.length && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-8 text-center">
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-surface text-accent shadow-lift ring-1 ring-line" aria-hidden>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-7 w-7">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" />
              </svg>
            </span>
            <div className="max-w-sm text-xl text-muted">{empty}</div>
          </div>
        )}

        {agenda && (
          <div className="pointer-events-auto absolute top-3 right-3 flex max-w-[min(18rem,calc(100%-1.5rem))] flex-col items-end gap-2">
            {/* On a phone, a small round button, so that it covers as little of the writing as it can. */}
            <button
              type="button"
              onClick={() => setShowPath((s) => !s)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full border border-line bg-surface/95 text-sm font-semibold text-muted shadow-card backdrop-blur transition hover:text-fg ${wide ? "min-h-9 px-3" : "h-11 w-11"}`}
              aria-expanded={showPath}
              aria-label={wide ? undefined : showPath ? "Hide today’s path" : "Today’s path"}
            >
              {wide ? (
                showPath ? "Hide path" : "Today’s path"
              ) : (
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M9 6h11M9 12h11M9 18h11" />
                  <path d="M4 6h.01M4 12h.01M4 18h.01" />
                </svg>
              )}
            </button>
            {showPath && wide && <div className="rounded-2xl border border-line bg-surface/95 p-4 shadow-card backdrop-blur">{agenda}</div>}
          </div>
        )}
        {agenda && !wide && showPath && <NarrowPath agenda={agenda} onClose={closePath} />}

        {question && questionKey && <Answers key={questionKey} block={question} onAnswer={onAnswer} />}

        {!follow && (
          <button
            type="button"
            onClick={followAgain}
            className="pointer-events-auto absolute right-4 bottom-4 inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold text-white shadow-lift transition hover:-translate-y-0.5"
            style={{ background: penColor }}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" />
            </svg>
            Follow {tutor.name}
          </button>
        )}
      </div>
    </div>
  );
}

/** Today's path on a narrow board: a card over the top of it, until the student closes it. */
function NarrowPath({ agenda, onClose }: { agenda: ReactNode; onClose: () => void }) {
  return (
    <div className="pointer-events-auto absolute top-14 right-3 left-3 rounded-2xl border border-line bg-surface/95 p-4 shadow-lift backdrop-blur">
      {agenda}
      <button type="button" onClick={onClose} className="mt-2 text-sm font-semibold text-accent">
        Close
      </button>
    </div>
  );
}

/** The answers to the question on the board, to tap instead of saying one. */
function Answers({ block, onAnswer }: { block: Extract<BoardBlock, { kind: "choice" }>; onAnswer?: (answer: string) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  if (!onAnswer && picked === null) return null;
  return (
    <div data-answers className="pointer-events-auto absolute inset-x-3 bottom-3 mx-auto max-w-2xl rounded-2xl border border-line bg-surface/95 p-3 shadow-lift backdrop-blur sm:p-4">
      <div className="flex flex-wrap gap-2.5" role="group" aria-label="Answers">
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
              className={`inline-flex min-h-12 items-center gap-2.5 rounded-full border-2 bg-surface py-2 pr-5 pl-2 text-left text-base font-semibold transition duration-200 ${
                chosen
                  ? "border-accent bg-accent-soft text-accent"
                  : picked !== null
                    ? "border-line opacity-50"
                    : "border-line enabled:hover:-translate-y-0.5 enabled:hover:border-accent enabled:hover:shadow-lift enabled:active:scale-[0.98]"
              }`}
            >
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${chosen ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted"}`}>{LETTERS[i]}</span>
              {plainText(option)}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-sm text-muted" aria-live="polite">
        {picked !== null ? "Answer sent." : "Tap an answer, or say it."}
      </p>
    </div>
  );
}
