"use client";

import { fmt, type Values } from "../explore";
import { Head, Label, useRunClock } from "../draw";

// Newton's second law: a person pushes a trolley loaded with boxes along a
// 20 m track, and it speeds up. Dots on the ground show where it was every
// half second, so a bigger acceleration shows as dots that spread apart
// faster. After a change, the run before races alongside, faded.

const TRACK_M = 20;
const LONGEST_RUN = 4;
const DOT_EVERY = 0.5;

interface Lane {
  force: number;
  mass: number;
  top: number;
  ghost: boolean;
}

export function ForceScene({ w, h, values, before, run, still }: { w: number; h: number; values: Values; before: Values | null; run: string; still: boolean }) {
  const lanes: Lane[] = [];
  const laneH = (h - 14) / 2;
  if (before) lanes.push({ force: before.force, mass: before.mass, top: 4, ghost: true });
  lanes.push({ force: values.force, mass: values.mass, top: 4 + laneH, ghost: false });

  // Each run lasts until the faster trolley reaches the end, or four seconds at most.
  const ends = lanes.map((l) => (l.force > 0 ? Math.sqrt((2 * TRACK_M) / (l.force / l.mass)) : LONGEST_RUN));
  const until = Math.max(1.5, Math.min(LONGEST_RUN, Math.max(...ends) + 0.3));
  const t = useRunClock(`${run}:${until}`, until, still);

  const narrow = w < 600;
  const trolleyW = narrow ? 96 : 124;
  const x0 = 74;
  const x1 = w - 16 - trolleyW - 78;
  const perM = (x1 - x0) / TRACK_M;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label="A person pushing a loaded trolley along a track">
      {!before && (
        <g>
          <rect x={10} y={10} width={w - 20} height={laneH - 18} rx={14} fill="var(--bg, #f6f7fb)" stroke="var(--line)" strokeDasharray="6 6" />
          <Label x={w / 2} y={laneH / 2} size={narrow ? 15 : 17} color="var(--muted)" weight={500}>
            Change the push or the mass: the last run will race the new one here.
          </Label>
        </g>
      )}
      {lanes.map((lane) => (
        <TrolleyLane key={lane.ghost ? "before" : "now"} lane={lane} laneH={laneH} t={t} w={w} x0={x0} perM={perM} trolleyW={trolleyW} narrow={narrow} />
      ))}
    </svg>
  );
}

function TrolleyLane({ lane, laneH, t, w, x0, perM, trolleyW, narrow }: { lane: Lane; laneH: number; t: number; w: number; x0: number; perM: number; trolleyW: number; narrow: boolean }) {
  const { force: F, mass: m, top, ghost } = lane;
  const a = F / m;
  const reach = F > 0 ? Math.sqrt((2 * TRACK_M) / a) : Infinity;
  const time = Math.min(t, reach);
  const s = 0.5 * a * time * time;
  const speed = a * time;
  const ground = top + laneH - 34;
  const rear = x0 + s * perM;
  const front = rear + trolleyW;
  const bodyH = 44;
  const bodyTop = ground - 14 - bodyH;
  const ink = ghost ? "var(--ink-gray)" : "var(--fg)";
  const accent = ghost ? "var(--ink-gray)" : "var(--ink-accent)";
  const push = ghost ? "var(--ink-gray)" : "var(--ink-red)";

  // Where it was every half second, up to now.
  const dots: number[] = [];
  for (let tau = 0; tau <= time + 1e-9; tau += DOT_EVERY) dots.push(x0 + 0.5 * a * tau * tau * perM);

  // The boxes it carries, 5 kg each, in rows of five.
  const boxes = Math.max(1, Math.round(m / 5));
  const cols = 5;
  const box = (trolleyW - 14) / cols - 3;

  // The person walks behind it and leans into a harder push.
  const lean = F > 0 ? ((6 + (18 * F) / 50) * Math.PI) / 180 : 0;
  const hips = { x: rear - 34, y: ground - 44 };
  const along = (p: { x: number; y: number }, len: number) => ({ x: p.x + len * Math.sin(lean), y: p.y - len * Math.cos(lean) });
  const shoulder = along(hips, 40);
  const head = along(hips, 58);
  const hand = F > 0 ? { x: rear - 6, y: bodyTop - 16 } : { x: shoulder.x + 4, y: shoulder.y + 34 };
  const stride = F > 0 ? 9 * Math.sin((s * perM) / 16) : 0;
  const wheelTurn = (s * perM) / 12;

  const label = `${ghost ? "Before" : "Now"}: ${fmt(F)} N on ${fmt(m)} kg, a = ${fmt(a)} m/s²`;
  const done = time >= reach;
  const status = F === 0 ? "No push: it stays still" : done ? `Reached the end after ${fmt(reach, 1)} s` : `After ${fmt(time, 1)} s: ${fmt(speed, 1)} m/s`;

  return (
    <g opacity={ghost ? 0.55 : 1}>
      <Label x={16} y={top + 16} anchor="start" size={narrow ? 16 : 18} color={accent} weight={800}>
        {label}
      </Label>
      <Label x={w - 16} y={top + 16} anchor="end" size={narrow ? 14 : 16} color="var(--muted)" weight={600}>
        {status}
      </Label>
      {!ghost && (
        <g>
          <circle cx={w - 16 - (narrow ? 150 : 172)} cy={top + 35} r={4} fill={accent} />
          <Label x={w - 16} y={top + 35} anchor="end" size={narrow ? 14.5 : 13} color="var(--muted)" weight={500}>
            where it was every ½ second
          </Label>
        </g>
      )}

      {/* The ground, marked every 5 m. */}
      <line x1={10} y1={ground} x2={w - 10} y2={ground} stroke={ink} strokeWidth={2.5} strokeLinecap="round" />
      {[0, 5, 10, 15, 20].map((d) => (
        <g key={d}>
          <line x1={x0 + d * perM} y1={ground + 2} x2={x0 + d * perM} y2={ground + 9} stroke="var(--ink-gray)" strokeWidth={1.5} />
          <Label x={x0 + d * perM} y={ground + 27} size={narrow ? 14.5 : 13} color="var(--muted)" weight={500}>{`${d} m`}</Label>
        </g>
      ))}
      {dots.map((x, i) => (
        <circle key={i} cx={x} cy={ground + 10} r={4} fill={accent} />
      ))}

      {/* The person. */}
      <g stroke={ink} strokeWidth={5} strokeLinecap="round" fill="none">
        <line x1={hips.x} y1={hips.y} x2={hips.x + 12 + stride} y2={ground - 1} />
        <line x1={hips.x} y1={hips.y} x2={hips.x - 12 - stride} y2={ground - 1} />
        <line x1={hips.x} y1={hips.y} x2={shoulder.x} y2={shoulder.y} />
        <line x1={shoulder.x} y1={shoulder.y} x2={hand.x} y2={hand.y} />
      </g>
      <circle cx={head.x} cy={head.y} r={11} fill={ink} />

      {/* The trolley, its handle, its load and its wheels. */}
      <line x1={rear} y1={bodyTop + 6} x2={rear - 8} y2={bodyTop - 18} stroke={ink} strokeWidth={4} strokeLinecap="round" />
      <rect x={rear} y={bodyTop} width={trolleyW} height={bodyH} rx={7} fill="var(--surface)" stroke={ink} strokeWidth={2.5} />
      {Array.from({ length: Math.min(boxes, 10) }, (_, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        return <rect key={i} x={rear + 8 + col * (box + 3)} y={bodyTop - (row + 1) * (box + 2)} width={box} height={box} rx={2} fill={ghost ? "#e5e7eb" : "#fde7c7"} stroke={ghost ? "var(--ink-gray)" : "var(--ink-amber)"} strokeWidth={1.6} />;
      })}
      <Label x={rear + trolleyW / 2} y={bodyTop + bodyH / 2 + 1} size={narrow ? 16 : 18} weight={800} color={ink}>{`${fmt(m)} kg`}</Label>
      {[rear + 22, front - 22].map((cx) => (
        <g key={cx} transform={`rotate(${(wheelTurn * 180) / Math.PI} ${cx} ${ground - 12})`}>
          <circle cx={cx} cy={ground - 12} r={11} fill="var(--surface)" stroke={ink} strokeWidth={3} />
          <line x1={cx - 8} y1={ground - 12} x2={cx + 8} y2={ground - 12} stroke={ink} strokeWidth={2} />
          <line x1={cx} y1={ground - 20} x2={cx} y2={ground - 4} stroke={ink} strokeWidth={2} />
        </g>
      ))}

      {/* The push: an arrow as long as the force is big. */}
      {F > 0 && (
        <g>
          <line x1={front + 8} y1={bodyTop + bodyH / 2} x2={front + 8 + 10 + (56 * F) / 50 - 8} y2={bodyTop + bodyH / 2} stroke={push} strokeWidth={6} strokeLinecap="round" />
          <Head x={front + 8 + 10 + (56 * F) / 50 + 4} y={bodyTop + bodyH / 2} angle={0} size={16} color={push} />
          <Label x={front + 8 + (10 + (56 * F) / 50) / 2} y={bodyTop - 4} size={narrow ? 15 : 17} weight={800} color={push}>{`${fmt(F)} N`}</Label>
        </g>
      )}
    </g>
  );
}
