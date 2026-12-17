"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

// Pieces the scenes are drawn with: rays with an arrowhead along them, the
// arc that marks an angle, a label, and a clock for what moves.

export type P = { x: number; y: number };

export const FONT = "var(--font-jakarta), system-ui, sans-serif";

/** A filled arrowhead with its tip at (x, y), pointing along `angle` (radians, screen axes). */
export function Head({ x, y, angle, size = 12, color }: { x: number; y: number; angle: number; size?: number; color: string }) {
  const back = (a: number) => ({ x: x - size * Math.cos(angle + a), y: y - size * Math.sin(angle + a) });
  const l = back(0.45);
  const r = back(-0.45);
  return <path d={`M ${x} ${y} L ${l.x} ${l.y} L ${r.x} ${r.y} Z`} fill={color} />;
}

/**
 * A ray from `a` to `b`, with an arrowhead `at` the given fraction along it
 * (at its end with 1), showing which way the light or the push goes.
 */
export function Ray({ a, b, color, width = 3, at = 0.55, dashed = false, opacity = 1, head = 11 }: { a: P; b: P; color: string; width?: number; at?: number | null; dashed?: boolean; opacity?: number; head?: number }) {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const tip = at === null ? null : { x: a.x + (b.x - a.x) * at + Math.cos(angle) * head * 0.5, y: a.y + (b.y - a.y) * at + Math.sin(angle) * head * 0.5 };
  return (
    <g opacity={opacity}>
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={dashed ? `${width * 2.4} ${width * 2.2}` : undefined} />
      {tip && <Head x={tip.x} y={tip.y} angle={angle} size={head} color={color} />}
    </g>
  );
}

/** Words on a scene; `anchor` sets which end of them is at x. */
export function Label({ x, y, children, size = 17, color = "var(--fg)", anchor = "middle", weight = 600, opacity = 1 }: { x: number; y: number; children: React.ReactNode; size?: number; color?: string; anchor?: "start" | "middle" | "end"; weight?: number; opacity?: number }) {
  return (
    <text x={x} y={y} fontSize={size} fill={color} textAnchor={anchor} fontWeight={weight} fontFamily={FONT} dominantBaseline="middle" opacity={opacity} style={{ paintOrder: "stroke" }} stroke="var(--surface)" strokeWidth={4} strokeLinejoin="round">
      {children}
    </text>
  );
}

/** The arc that marks the angle at `c` from direction `from` to direction `to` (radians, screen axes). */
export function Arc({ c, r, from, to, color }: { c: P; r: number; from: number; to: number; color: string }) {
  const a = { x: c.x + r * Math.cos(from), y: c.y + r * Math.sin(from) };
  const b = { x: c.x + r * Math.cos(to), y: c.y + r * Math.sin(to) };
  const sweep = to > from ? 1 : 0;
  const large = Math.abs(to - from) > Math.PI ? 1 : 0;
  return <path d={`M ${a.x} ${a.y} A ${r} ${r} 0 ${large} ${sweep} ${b.x} ${b.y}`} fill="none" stroke={color} strokeWidth={2.2} />;
}

/** Whether the student's device asks for less motion: things then go straight to where they end. */
const LESS_MOTION = "(prefers-reduced-motion: reduce)";

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (on) => {
      const query = window.matchMedia(LESS_MOTION);
      query.addEventListener("change", on);
      return () => query.removeEventListener("change", on);
    },
    () => window.matchMedia(LESS_MOTION).matches,
    () => false,
  );
}

/**
 * Seconds since the run named `run` began, counted up to `until` and then
 * held there. A new `run` starts it again from zero. With `still` it stands at
 * `until` from the start.
 */
export function useRunClock(run: string, until: number, still: boolean): number {
  const [clock, setClock] = useState({ run, t: 0 });
  const frame = useRef(0);
  useEffect(() => {
    if (still) return;
    const start = performance.now();
    const tick = (now: number) => {
      const s = Math.min(until, (now - start) / 1000);
      setClock({ run, t: s });
      if (s < until) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [run, until, still]);
  if (still) return until;
  // A run that has not had its first frame yet is at its start.
  return clock.run === run ? clock.t : 0;
}
