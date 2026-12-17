"use client";

import { fmt, lensImage, type Values } from "../explore";
import { Head, Label, Ray, type P } from "../draw";

// A convex lens: the object stands on the principal axis, three rays leave
// its top (one parallel to the axis, one through the centre, one through F₁),
// and where they meet after the lens is the image. When they spread out and
// never meet, dashed lines traced back show the virtual image behind.

const RAY = "var(--ink-orange)";

export function LensScene({ w, h, values, before }: { w: number; h: number; values: Values; before: Values | null }) {
  const narrow = w < 600;
  const u = values.distance;
  const f = values.focal;
  const img = lensImage(u, f);
  const Y = Math.round(h * 0.5);
  const xL = w / 2;
  const k = (w / 2 - 24) / 64;
  const H = narrow ? 44 : 56;
  const half = Y - 14;

  const xo = xL - u * k;
  const T = { x: xo, y: Y - H };
  const O = { x: xL, y: Y };
  const F1 = { x: xL - f * k, y: Y };
  const F2 = { x: xL + f * k, y: Y };
  const box = { left: 6, right: w - 6, top: 6, bottom: h - 6 };

  // Ray 1: parallel to the axis, then through F₂.
  const Q1 = { x: xL, y: Y - H };
  const out1 = toEdge(Q1, { x: F2.x - Q1.x, y: F2.y - Q1.y }, box);
  // Ray 2: straight through the centre.
  const out2 = toEdge(O, { x: O.x - T.x, y: O.y - T.y }, box);
  // Ray 3: along the line through F₁, then parallel to the axis. It misses the lens when the object is near F₁.
  const s3 = (xL - T.x) / (F1.x - T.x);
  const Q3 = Math.abs(F1.x - T.x) > 1e-6 ? { x: xL, y: T.y + s3 * (F1.y - T.y) } : null;
  const ray3 = Q3 && Math.abs(Q3.y - Y) < half - 4 ? Q3 : null;

  const xi = Number.isFinite(img.v) ? xL + img.v * k : Infinity;
  const tip = Number.isFinite(img.m) ? { x: xi, y: Y - img.m * H } : null;
  const shown = tip !== null && tip.x > box.left + 4 && tip.x < box.right - 4 && tip.y > box.top + 4 && tip.y < box.bottom - 4;
  const imageInk = "var(--ink-red)";

  // Where the image was before the object or the lens changed, faint.
  let ghost: P | null = null;
  if (before && (before.distance !== u || before.focal !== f)) {
    const old = lensImage(before.distance, before.focal);
    if (Number.isFinite(old.v)) {
      const g = { x: xL + old.v * k, y: Y - old.m * H };
      if (g.x > box.left && g.x < box.right && g.y > box.top && g.y < box.bottom) ghost = g;
    }
  }

  const marks: [P, string][] = [
    [{ x: xL - 2 * f * k, y: Y }, "2F₁"],
    [F1, "F₁"],
    [F2, "F₂"],
    [{ x: xL + 2 * f * k, y: Y }, "2F₂"],
  ];

  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label="A convex lens forming the image of an object">
      {/* The principal axis and the lens. */}
      <line x1={4} y1={Y} x2={w - 4} y2={Y} stroke="var(--ink-gray)" strokeWidth={1.8} strokeDasharray="10 6" />
      <path d={`M ${xL} ${Y - half} Q ${xL + 22} ${Y} ${xL} ${Y + half} Q ${xL - 22} ${Y} ${xL} ${Y - half} Z`} fill="#dbeafe" fillOpacity={0.75} stroke="var(--ink-blue)" strokeWidth={2.5} />
      <Label x={xL + 16} y={Y - half + 10} anchor="start" size={14} color="var(--ink-blue)" weight={700}>
        convex lens
      </Label>
      {marks.map(([p, name]) =>
        p.x > 10 && p.x < w - 10 ? (
          <g key={name}>
            <circle cx={p.x} cy={p.y} r={3.5} fill="var(--fg)" />
            <Label x={p.x} y={Y + 18} size={narrow ? 13 : 15} weight={700}>
              {name}
            </Label>
          </g>
        ) : null,
      )}
      <Label x={xL - 12} y={Y + 18} size={narrow ? 13 : 15} weight={700}>
        O
      </Label>

      {/* The rays. */}
      <Ray a={T} b={Q1} color={RAY} width={2.6} at={0.5} />
      <Ray a={Q1} b={out1} color={RAY} width={2.6} at={0.4} />
      <Ray a={T} b={O} color={RAY} width={2.6} at={0.5} />
      <Ray a={O} b={out2} color={RAY} width={2.6} at={0.4} />
      {ray3 && (
        <g>
          {F1.x < T.x && <line x1={F1.x} y1={F1.y} x2={T.x} y2={T.y} stroke={RAY} strokeWidth={1.6} strokeDasharray="5 5" opacity={0.8} />}
          <Ray a={T} b={ray3} color={RAY} width={2.6} at={0.5} />
          <Ray a={ray3} b={{ x: box.right, y: ray3.y }} color={RAY} width={2.6} at={0.4} />
        </g>
      )}
      {/* A virtual image: the rays traced back, dashed, to where they seem to come from. */}
      {!img.real && tip && (
        <g opacity={0.85}>
          <line x1={Q1.x} y1={Q1.y} x2={tip.x} y2={tip.y} stroke={RAY} strokeWidth={1.8} strokeDasharray="6 5" />
          <line x1={T.x} y1={T.y} x2={tip.x} y2={tip.y} stroke={RAY} strokeWidth={1.8} strokeDasharray="6 5" />
          {ray3 && <line x1={ray3.x} y1={ray3.y} x2={tip.x} y2={ray3.y} stroke={RAY} strokeWidth={1.8} strokeDasharray="6 5" />}
        </g>
      )}

      {ghost && (
        <g opacity={0.45}>
          <line x1={ghost.x} y1={Y} x2={ghost.x} y2={ghost.y} stroke="var(--ink-gray)" strokeWidth={4} strokeLinecap="round" />
          <Label x={ghost.x} y={ghost.y + (ghost.y > Y ? 14 : -14)} size={narrow ? 14.5 : 13} color="var(--muted)" weight={600}>
            before
          </Label>
        </g>
      )}

      {/* The object. */}
      <line x1={xo} y1={Y} x2={xo} y2={Y - H + 10} stroke="var(--ink-blue)" strokeWidth={5} strokeLinecap="round" />
      <Head x={xo} y={Y - H - 2} angle={-Math.PI / 2} size={16} color="var(--ink-blue)" />
      <Label x={xo} y={Y - H - 18} size={narrow ? 14 : 16} weight={800} color="var(--ink-blue)">
        object
      </Label>

      {/* The image, or where it has gone. */}
      {img.atInfinity ? (
        <Label x={w - 10} y={20} anchor="end" size={narrow ? 13 : 15} weight={700} color={imageInk}>
          The rays come out side by side: the image is at infinity
        </Label>
      ) : shown && tip ? (
        <g>
          <line x1={tip.x} y1={Y} x2={tip.x} y2={tip.y + (img.m < 0 ? -10 : 10)} stroke={imageInk} strokeWidth={5} strokeLinecap="round" strokeDasharray={img.real ? undefined : "8 7"} />
          <Head x={tip.x} y={tip.y + (img.m < 0 ? 2 : -2)} angle={img.m < 0 ? Math.PI / 2 : -Math.PI / 2} size={16} color={imageInk} />
          <Label x={tip.x + 12} y={(Y + tip.y) / 2} anchor="start" size={narrow ? 14 : 16} weight={800} color={imageInk}>
            {img.real ? "image (real)" : "image (virtual)"}
          </Label>
        </g>
      ) : (
        <Label x={img.real ? w - 10 : 10} y={20} anchor={img.real ? "end" : "start"} size={narrow ? 13 : 15} weight={700} color={imageInk}>
          {`The image is ${fmt(Math.abs(img.v), 0)} cm away, past the edge of the board`}
        </Label>
      )}
    </svg>
  );
}

/** Where a ray from `p` going along `d` leaves the box. */
function toEdge(p: P, d: P, box: { left: number; right: number; top: number; bottom: number }): P {
  const ts: number[] = [];
  if (d.x > 1e-9) ts.push((box.right - p.x) / d.x);
  if (d.x < -1e-9) ts.push((box.left - p.x) / d.x);
  if (d.y > 1e-9) ts.push((box.bottom - p.y) / d.y);
  if (d.y < -1e-9) ts.push((box.top - p.y) / d.y);
  const t = Math.max(0, Math.min(...ts.filter((x) => x >= 0)));
  return { x: p.x + d.x * t, y: p.y + d.y * t };
}
