// The paths a teacher's pen takes on the board: a box drawn round a word, a
// line under a heading, a ring round something to look at. Every path is a list
// of points a few units apart, relative to where the stroke starts on the board,
// so that it can be drawn out a point at a time. Hands are not rulers: each path
// wobbles a little and overshoots where it closes, the same way every time for
// the same seed, so a stroke that is drawn again looks as it did.

export interface Vec {
  x: number;
  y: number;
}

/** How far apart the points of a path are. */
export const STEP = 9;

/** Numbers from 0 to 1 that look random but are the same for the same seed (mulberry32). */
export function seeded(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const distance = (a: Vec, b: Vec) => Math.hypot(b.x - a.x, b.y - a.y);

/** The length of a path. */
export function lengthOf(points: Vec[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distance(points[i - 1], points[i]);
  return total;
}

/** The same path with its points `step` apart, so the pen moves along it at an even pace. */
export function resample(points: Vec[], step = STEP): Vec[] {
  if (points.length < 2) return points.map((p) => ({ ...p }));
  const out: Vec[] = [{ ...points[0] }];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const d = distance(a, b);
    let at = step - carry;
    while (at <= d) {
      const t = at / d;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      at += step;
    }
    carry = d - (at - step);
  }
  const last = points[points.length - 1];
  if (distance(out[out.length - 1], last) > 0.5) out.push({ ...last });
  return out;
}

/** A gentle bow between two points, as a hand draws a "straight" line. */
export function line(from: Vec, to: Vec, seed: string, bow = 0.025): Vec[] {
  const rand = seeded(seed);
  const len = distance(from, to);
  const nx = -(to.y - from.y) / (len || 1);
  const ny = (to.x - from.x) / (len || 1);
  const sag = (rand() - 0.5) * 2 * bow * len;
  const pts: Vec[] = [];
  const n = Math.max(2, Math.ceil(len / STEP));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const bend = Math.sin(Math.PI * t) * sag;
    pts.push({ x: from.x + (to.x - from.x) * t + nx * bend, y: from.y + (to.y - from.y) * t + ny * bend });
  }
  return pts;
}

/** A line under a word or a heading, rising a touch to the right as a hand does. */
export function underline(width: number, seed: string): Vec[] {
  const rand = seeded(seed);
  const rise = 2 + rand() * 3;
  return line({ x: -4, y: rise * 0.4 }, { x: width + 6, y: -rise }, seed, 0.012);
}

/**
 * A box drawn by hand round `w` × `h`: from near its top-left corner, round
 * the four sides, and a little past where it began. `round` softens its corners.
 */
export function box(w: number, h: number, seed: string, round = 10): Vec[] {
  const rand = seeded(seed);
  const j = () => (rand() - 0.5) * 3;
  const r = Math.min(round, w / 3, h / 3);
  const corner = (cx: number, cy: number, from: number) => {
    const pts: Vec[] = [];
    for (let i = 0; i <= 4; i++) {
      const a = from + (i / 4) * (Math.PI / 2);
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
    return pts;
  };
  const outline: Vec[] = [
    { x: r + 4 + j(), y: j() },
    { x: w - r + j(), y: j() },
    ...corner(w - r, r, -Math.PI / 2),
    { x: w + j(), y: h - r + j() },
    ...corner(w - r, h - r, 0),
    { x: r + j(), y: h + j() },
    ...corner(r, h - r, Math.PI / 2),
    { x: j(), y: r + j() },
    ...corner(r, r, Math.PI),
    // Past the start, as a pen that does not stop exactly where it began.
    { x: r + 14 + rand() * 10, y: j() - 1.5 },
  ];
  return resample(outline);
}

/** An oval drawn by hand to fill `w` × `h`, starting top-left and closing with a small overlap. */
export function oval(w: number, h: number, seed: string): Vec[] {
  const rand = seeded(seed);
  const cx = w / 2;
  const cy = h / 2;
  const start = -2.3 + rand() * 0.3;
  const sweep = Math.PI * 2 + 0.25 + rand() * 0.2;
  const phase = rand() * Math.PI * 2;
  const n = Math.max(24, Math.ceil((Math.PI * (w + h)) / 2 / STEP));
  const pts: Vec[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = start + sweep * t;
    // The second time round it drifts out a little, as a hand that comes back to the start does.
    const wobble = 1 + 0.025 * Math.sin(3 * a + phase) + 0.03 * t;
    pts.push({ x: cx + Math.cos(a) * (w / 2) * wobble, y: cy + Math.sin(a) * (h / 2) * wobble });
  }
  return pts;
}

/** A diamond, for a question in a flowchart, drawn from its top. */
export function diamond(w: number, h: number, seed: string): Vec[] {
  const rand = seeded(seed);
  const j = () => (rand() - 0.5) * 3;
  const top = { x: w / 2 + j(), y: j() };
  return resample([top, { x: w + j(), y: h / 2 + j() }, { x: w / 2 + j(), y: h + j() }, { x: j(), y: h / 2 + j() }, top, { x: w / 2 + 10, y: 5 }]);
}

/** A closed outline through `points` and back to the first, as a hand traces a shape. */
export function outline(points: Vec[], seed: string): Vec[] {
  if (points.length < 2) return points;
  const rand = seeded(seed);
  const j = () => (rand() - 0.5) * 2.5;
  return resample([...points, points[0]].map((p) => ({ x: p.x + j(), y: p.y + j() })));
}

/** A ring drawn round a block the teacher wants the student to look at, a little larger than it. */
export function ring(w: number, h: number, seed: string): Vec[] {
  const padX = Math.min(40, 14 + w * 0.06);
  const padY = Math.min(30, 12 + h * 0.08);
  return oval(w + padX * 2, h + padY * 2, seed).map((p) => ({ x: p.x - padX, y: p.y - padY }));
}

/** A small dot for a bullet point. */
export function dot(seed: string, size = 7): Vec[] {
  return oval(size, size, seed);
}
