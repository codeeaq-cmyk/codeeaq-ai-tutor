"use client";

import { fmt, type Values } from "../explore";
import { Head, Label } from "../draw";

// Ohm's law: a battery of 1.5 V cells drives a current round a circuit
// through a bulb. Dots of charge go round faster as the current grows, the
// bulb glows brighter, and the ammeter's needle swings further.

const DOTS = 18;
const MAX_CURRENT = 12;

export function OhmScene({ w, h, values, still }: { w: number; h: number; values: Values; still: boolean }) {
  const V = values.voltage;
  const R = values.resistance;
  const I = V / R;
  const narrow = w < 600;
  const L = narrow ? 34 : 70;
  const Rx = w - (narrow ? 70 : 110);
  const T = 70;
  const B = h - 60;
  const cx = (L + Rx) / 2;

  // The battery: cells side by side, the long plate of each its + side.
  const cells = Math.max(1, Math.round(V / 1.5));
  const cellW = narrow ? 18 : 22;
  const batteryW = cells * cellW + 8;
  const bl = cx - batteryW / 2;
  const br = cx + batteryW / 2;

  // The way the current goes: out of the + end on the left, round through the bulb and the ammeter, into the − end.
  const path = `M ${bl} ${B} L ${L} ${B} L ${L} ${T} L ${Rx} ${T} L ${Rx} ${B} L ${br} ${B}`;
  const length = bl - L + (B - T) + (Rx - L) + (B - T) + (Rx - br);
  const speed = 16 * I;
  const dur = speed > 0 ? length / speed : 0;

  // The bulb glows with the power it takes, V × I.
  const glow = Math.min(1, Math.sqrt((V * I) / 144));
  const bulbR = narrow ? 22 : 26;

  // The ammeter's needle: from 0 on the left to 12 A on the right of its dial.
  const meter = { x: Rx, y: (T + B) / 2, r: narrow ? 28 : 34 };
  const needle = Math.PI * (1.15 + 0.7 * Math.min(1, I / MAX_CURRENT));

  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label="A circuit with a battery, a bulb and an ammeter">
      <path d={`M ${bl} ${B} L ${L} ${B} L ${L} ${T} L ${Rx} ${T} L ${Rx} ${B} L ${br} ${B}`} fill="none" stroke="var(--fg)" strokeWidth={3.5} strokeLinejoin="round" />

      {/* Charge going round. */}
      {dur > 0 &&
        Array.from({ length: DOTS }, (_, i) => (
          <circle key={`${i}`} r={4.5} fill="var(--ink-blue)">
            {still ? null : <animateMotion dur={`${dur}s`} repeatCount="indefinite" path={path} begin={`${(-i * dur) / DOTS}s`} />}
          </circle>
        ))}
      {still &&
        dur > 0 &&
        Array.from({ length: 6 }, (_, i) => {
          const along = (i + 0.5) / 6;
          const p = pointOn(along * length, bl, br, L, Rx, T, B);
          return <circle key={`s${i}`} cx={p.x} cy={p.y} r={4.5} fill="var(--ink-blue)" />;
        })}
      <Head x={L} y={(T + B) / 2 - 8} angle={-Math.PI / 2} size={14} color="var(--ink-blue)" />
      <Label x={L + 12} y={(T + B) / 2 + 22} anchor="start" size={14} color="var(--ink-blue)">
        current
      </Label>

      {/* The bulb, glowing. */}
      <circle cx={cx} cy={T} r={bulbR + 50 * glow} fill="var(--ink-yellow)" opacity={0.12 + 0.4 * glow} />
      <circle cx={cx} cy={T} r={bulbR + 22 * glow} fill="var(--ink-yellow)" opacity={0.1 + 0.45 * glow} />
      <circle cx={cx} cy={T} r={bulbR} fill={glow > 0.08 ? "#fff7d1" : "var(--surface)"} stroke="var(--fg)" strokeWidth={3} />
      <path d={`M ${cx - bulbR * 0.55} ${T + 4} l ${bulbR * 0.18} -10 l ${bulbR * 0.18} 10 l ${bulbR * 0.18} -10 l ${bulbR * 0.18} 10 l ${bulbR * 0.18} -10`} fill="none" stroke="var(--ink-amber)" strokeWidth={2.4} strokeLinejoin="round" />
      <Label x={cx} y={18} size={narrow ? 15 : 17} weight={800}>{`Bulb: R = ${fmt(R)} Ω`}</Label>

      {/* The battery. */}
      <rect x={bl - 2} y={B - 26} width={batteryW + 4} height={52} fill="var(--surface)" />
      {Array.from({ length: cells }, (_, i) => {
        const x = bl + 6 + i * cellW;
        return (
          <g key={i}>
            <line x1={x} y1={B - 22} x2={x} y2={B + 22} stroke="var(--fg)" strokeWidth={2.5} />
            <line x1={x + 8} y1={B - 11} x2={x + 8} y2={B + 11} stroke="var(--fg)" strokeWidth={6} />
            {i < cells - 1 && <line x1={x + 8} y1={B} x2={x + cellW} y2={B} stroke="var(--fg)" strokeWidth={2.5} />}
          </g>
        );
      })}
      <Label x={bl - 10} y={B - 22} size={18} weight={800} color="var(--ink-red)">
        +
      </Label>
      <Label x={br + 10} y={B - 22} size={20} weight={800} color="var(--fg)">
        −
      </Label>
      <Label x={cx} y={B + 40} size={narrow ? 14 : 16} weight={700}>{`Battery: ${cells} × 1.5 V = ${fmt(V)} V`}</Label>

      {/* The ammeter. */}
      <circle cx={meter.x} cy={meter.y} r={meter.r} fill="var(--surface)" stroke="var(--fg)" strokeWidth={3} />
      <path
        d={`M ${meter.x + (meter.r - 7) * Math.cos(Math.PI * 1.15)} ${meter.y + (meter.r - 7) * Math.sin(Math.PI * 1.15)} A ${meter.r - 7} ${meter.r - 7} 0 0 1 ${meter.x + (meter.r - 7) * Math.cos(Math.PI * 1.85)} ${meter.y + (meter.r - 7) * Math.sin(Math.PI * 1.85)}`}
        fill="none"
        stroke="var(--ink-gray)"
        strokeWidth={2}
      />
      <line x1={meter.x} y1={meter.y + 4} x2={meter.x + (meter.r - 9) * Math.cos(needle)} y2={meter.y + 4 + (meter.r - 9) * Math.sin(needle)} stroke="var(--ink-red)" strokeWidth={3} strokeLinecap="round" style={{ transition: still ? undefined : "all 400ms ease" }} />
      <circle cx={meter.x} cy={meter.y + 4} r={3.5} fill="var(--fg)" />
      <Label x={meter.x} y={meter.y + meter.r * 0.55} size={14} weight={800}>
        A
      </Label>
      <Label x={meter.x + meter.r + 8} y={meter.y - 12} anchor="start" size={narrow ? 14 : 16} weight={800} color="var(--ink-red)">{`${fmt(I)} A`}</Label>
      <Label x={meter.x + meter.r + 8} y={meter.y + 12} anchor="start" size={narrow ? 14.5 : 13} color="var(--muted)" weight={500}>
        ammeter
      </Label>
    </svg>
  );
}

/** The point `d` along the circuit's path from the + end of the battery. */
function pointOn(d: number, bl: number, br: number, L: number, Rx: number, T: number, B: number) {
  const legs: [number, number, number, number][] = [
    [bl, B, L, B],
    [L, B, L, T],
    [L, T, Rx, T],
    [Rx, T, Rx, B],
    [Rx, B, br, B],
  ];
  let left = d;
  for (const [x1, y1, x2, y2] of legs) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (left <= len) return { x: x1 + ((x2 - x1) * left) / len, y: y1 + ((y2 - y1) * left) / len };
    left -= len;
  }
  return { x: br, y: B };
}
