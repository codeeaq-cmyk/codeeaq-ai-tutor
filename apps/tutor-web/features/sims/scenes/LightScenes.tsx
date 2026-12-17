"use client";

import { fmt, MATERIALS, RAD, refractAngle, SPECTRUM, throughPrism, type Values } from "../explore";
import { Arc, Label, Ray, type P } from "../draw";

// Light: a ray going from air into water, glass or diamond and bending at the
// surface; and white light going through a glass prism and coming out as the
// seven colours, which land on a screen.

const LIGHT = "var(--ink-orange)";
const TINT = ["#dbeafe", "#e2e8f0", "#ede9fe"];

export function RefractionScene({ w, h, values, before }: { w: number; h: number; values: Values; before: Values | null }) {
  const narrow = w < 600;
  const mat = MATERIALS[values.material];
  const i = values.angle;
  const r = refractAngle(i, 1, mat.n)!;
  const Y = Math.round(h * 0.5);
  const O = { x: w / 2, y: Y };
  // Each ray as long as the scene lets it be, in its direction.
  const above = (a: number) => Math.min((Y - 34) / Math.max(Math.cos(a * RAD), 1e-6), (O.x - 24) / Math.max(Math.sin(a * RAD), 1e-6));
  const below = (a: number) => Math.min((h - Y - 18) / Math.max(Math.cos(a * RAD), 1e-6), (w - O.x - 24) / Math.max(Math.sin(a * RAD), 1e-6));
  const along = (a: number) => ({ x: O.x + below(a) * Math.sin(a * RAD), y: O.y + below(a) * Math.cos(a * RAD) });
  const S = { x: O.x - above(i) * Math.sin(i * RAD), y: O.y - above(i) * Math.cos(i * RAD) };
  const E = along(r);
  const straight = along(i);

  // The ray of the last setting, faint, so the change can be seen.
  let ghost: P | null = null;
  let r0 = 0;
  if (before && (before.angle !== values.angle || before.material !== values.material)) {
    r0 = refractAngle(before.angle, 1, MATERIALS[before.material].n)!;
    ghost = along(r0);
  }
  // The faint lines are named in a key in the top right of the air, where no
  // ray ever goes, so their names never sit on top of each other.
  const keyRight = w - 16;
  const keyTop = narrow ? 50 : 24;
  const keyRows = [
    ...(i > 0 ? [{ text: "if it did not bend", dashed: true, opacity: 0.7 }] : []),
    ...(ghost ? [{ text: `before: r = ${fmt(r0, 1)}°`, dashed: false, opacity: 0.55 }] : []),
  ];
  // i is named beside its ray: to its left while the ray is steep, inside the wide angle once it is not.
  const iSteep = i < 45;
  const iAt = iSteep
    ? { x: O.x - 40 * Math.tan(i * RAD) - 12, y: O.y - 40 }
    : { x: O.x + 92 * Math.cos(-Math.PI / 2 - (i * RAD) / 2), y: O.y + 92 * Math.sin(-Math.PI / 2 - (i * RAD) / 2) };

  const up = -Math.PI / 2;
  const down = Math.PI / 2;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={`A ray of light going from air into ${mat.name.toLowerCase()}`}>
      <rect x={0} y={Y} width={w} height={h - Y} fill={TINT[values.material]} style={{ transition: "fill 400ms ease" }} />
      <line x1={0} y1={Y} x2={w} y2={Y} stroke="var(--fg)" strokeWidth={2.5} />
      <Label x={16} y={22} anchor="start" size={narrow ? 16 : 18} weight={800}>
        Air
      </Label>
      <Label x={16} y={h - 18} anchor="start" size={narrow ? 16 : 18} weight={800}>{`${mat.name} (n = ${mat.n})`}</Label>

      <line x1={O.x} y1={14} x2={O.x} y2={h - 8} stroke="var(--ink-gray)" strokeWidth={2} strokeDasharray="8 7" />
      <Label x={O.x + 10} y={22} anchor="start" size={14} color="var(--muted)" weight={600}>
        normal
      </Label>

      {/* Where it would go if it did not bend. */}
      {i > 0 && <Ray a={O} b={straight} color="var(--ink-gray)" width={2} at={null} dashed opacity={0.7} />}
      {ghost && <Ray a={O} b={ghost} color="var(--ink-gray)" width={2.5} at={null} opacity={0.55} />}
      {keyRows.map((row, k) => {
        const y = keyTop + k * (narrow ? 24 : 22);
        return (
          <g key={row.text}>
            <line x1={keyRight - 26} y1={y - 5} x2={keyRight} y2={y - 5} stroke="var(--ink-gray)" strokeWidth={row.dashed ? 2 : 2.5} strokeDasharray={row.dashed ? "6 5" : undefined} opacity={row.opacity} />
            <Label x={keyRight - 34} y={y} anchor="end" size={narrow ? 14.5 : 13} color="var(--muted)" weight={600}>
              {row.text}
            </Label>
          </g>
        );
      })}

      <Ray a={S} b={O} color={LIGHT} width={4.5} at={0.55} head={15} />
      <Ray a={O} b={E} color={LIGHT} width={4.5} at={0.55} head={15} />
      <circle cx={O.x} cy={O.y} r={4} fill="var(--fg)" />

      {i > 0 && <Arc c={O} r={56} from={up - i * RAD} to={up} color="var(--ink-blue)" />}
      {i > 0 && (
        <Label x={iAt.x} y={iAt.y} anchor={iSteep ? "end" : "middle"} size={narrow ? 15 : 17} weight={800} color="var(--ink-blue)">{`i = ${fmt(i)}°`}</Label>
      )}
      {r > 0 && <Arc c={O} r={66} from={down - r * RAD} to={down} color="var(--ink-green)" />}
      {/* r is named on the far side of the normal, clear of the rays. */}
      <Label x={O.x - 14} y={O.y + 92} anchor="end" size={narrow ? 15 : 17} weight={800} color="var(--ink-green)">{`r = ${fmt(r, 1)}°`}</Label>
    </svg>
  );
}

export function PrismScene({ w, h, values }: { w: number; h: number; values: Values }) {
  const narrow = w < 600;
  const i = values.angle;
  const colours = values.light === 1 ? [SPECTRUM[0]] : [...SPECTRUM];
  const side = narrow ? 170 : 220;
  const by = 26 + (side * Math.sqrt(3)) / 2;
  const cx = narrow ? w * 0.34 : w * 0.34;
  const A = { x: cx, y: by - (side * Math.sqrt(3)) / 2 };
  const B = { x: cx - side / 2, y: by };
  const C = { x: cx + side / 2, y: by };
  const P1 = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
  const screen = w - (narrow ? 96 : 160);

  // Angles of travel on the screen's axes (y down), in degrees: the first face's inward normal points along +30°.
  const dirIn = (30 - i) * RAD;
  // From the left edge, or from the bottom when it comes in steeply.
  const inLen = Math.min((P1.x - 12) / Math.cos(dirIn), (h - 16 - P1.y) / Math.max(1e-6, -Math.sin(dirIn)));
  const S = { x: P1.x - inLen * Math.cos(dirIn), y: P1.y - inLen * Math.sin(dirIn) };

  const rays = colours.flatMap((c) => {
    const path = throughPrism(i, c.n);
    if (!path) return [];
    const inside = (30 - path.r1) * RAD;
    const P2 = hitRightFace(P1, inside, A, C);
    const out = (-30 + path.e) * RAD;
    const t = (screen - P2.x) / Math.cos(out);
    const E = { x: screen, y: P2.y + t * Math.sin(out) };
    return [{ c, P2, E }];
  });

  // The colours' names, in a column beside the screen, each joined to where its ray lands.
  const mid = rays.reduce((s, r) => s + r.E.y, 0) / Math.max(1, rays.length);
  const gap = narrow ? 17 : 19;
  const top = Math.min(Math.max(mid - ((rays.length - 1) * gap) / 2, 16), h - 16 - (rays.length - 1) * gap);
  const white = values.light !== 1;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={white ? "White light going through a glass prism and splitting into seven colours" : "Red light going through a glass prism"}>
      {/* The screen the light lands on. */}
      <line x1={screen} y1={20} x2={screen} y2={h - 24} stroke="var(--ink-gray)" strokeWidth={7} strokeLinecap="round" opacity={0.35} />
      <Label x={screen} y={10} size={narrow ? 14.5 : 13} color="var(--muted)" weight={600}>
        screen
      </Label>

      {/* The light going in. */}
      {white ? (
        <g>
          <line x1={S.x} y1={S.y} x2={P1.x} y2={P1.y} stroke="#94a3b8" strokeWidth={8} strokeLinecap="round" />
          <line x1={S.x} y1={S.y} x2={P1.x} y2={P1.y} stroke="#ffffff" strokeWidth={3} strokeLinecap="round" />
        </g>
      ) : (
        <Ray a={S} b={P1} color="var(--ink-red)" width={4} at={0.5} />
      )}
      <Label x={S.x + 8} y={S.y - 16} anchor="start" size={narrow ? 15 : 17} weight={800}>
        {white ? "White light" : "Red light"}
      </Label>

      {/* The prism. */}
      <path d={`M ${A.x} ${A.y} L ${B.x} ${B.y} L ${C.x} ${C.y} Z`} fill="#e0f2fe" fillOpacity={0.7} stroke="var(--fg)" strokeWidth={3} strokeLinejoin="round" />
      <Label x={cx} y={by + 18} size={14} color="var(--muted)" weight={600}>
        glass prism
      </Label>
      <line x1={P1.x - 46 * Math.cos(30 * RAD)} y1={P1.y - 46 * Math.sin(30 * RAD)} x2={P1.x + 34 * Math.cos(30 * RAD)} y2={P1.y + 34 * Math.sin(30 * RAD)} stroke="var(--ink-gray)" strokeWidth={1.6} strokeDasharray="5 5" />
      <Label x={P1.x - 58} y={P1.y - 40} size={14} color="var(--ink-blue)" weight={800}>{`i = ${fmt(i)}°`}</Label>

      {/* Inside the glass, and out to the screen. */}
      {rays.map(({ c, P2 }) => (
        <line key={`in-${c.name}`} x1={P1.x} y1={P1.y} x2={P2.x} y2={P2.y} stroke={c.ink} strokeWidth={2} />
      ))}
      {rays.map(({ c, P2, E }) => (
        <Ray key={`out-${c.name}`} a={P2} b={E} color={c.ink} width={white ? 2.6 : 4} at={0.45} head={white ? 9 : 13} />
      ))}
      {rays.map(({ c, E }, k) => {
        const ly = top + k * gap;
        return (
          <g key={`name-${c.name}`}>
            <line x1={screen + 4} y1={E.y} x2={screen + 16} y2={ly} stroke={c.ink} strokeWidth={1.4} />
            <Label x={screen + 20} y={ly} anchor="start" size={narrow ? 13 : 15} weight={800} color={c.ink}>
              {c.name}
            </Label>
          </g>
        );
      })}

      {white && (
        <Label x={w / 2} y={h - 12} size={12} color="var(--muted)" weight={500}>
          The colours spread more here than in real life, so you can see them.
        </Label>
      )}
    </svg>
  );
}

/** Where a ray from `p` going along `angle` (radians) meets the prism's right face, from `a` to `c`. */
function hitRightFace(p: P, angle: number, a: P, c: P): P {
  const d = { x: Math.cos(angle), y: Math.sin(angle) };
  const e = { x: c.x - a.x, y: c.y - a.y };
  // p + t·d = a + u·e
  const det = d.x * -e.y - d.y * -e.x;
  const t = ((a.x - p.x) * -e.y - (a.y - p.y) * -e.x) / det;
  return { x: p.x + t * d.x, y: p.y + t * d.y };
}
