// The science behind the explorers, and what the board says about it: the
// answer each one works out, a plain sentence on what the student is seeing
// (and on what changed, when they move a slider), and the note that tells the
// tutor. Nothing here draws; the scenes are in scenes/.

import { SIMS, simValueText, type SimName } from "@codeeaq/shared-types";

export type Values = Record<string, number>;

export const RAD = Math.PI / 180;

/** A number as the board writes it: at most two decimals, none when it is whole. */
export function fmt(n: number, places = 2): string {
  const r = Math.round(n * 10 ** places) / 10 ** places;
  return Object.is(r, -0) ? "0" : String(r);
}

// ---------- Light ----------

export const MATERIALS = [
  { name: "Water", n: 1.33 },
  { name: "Glass", n: 1.5 },
  { name: "Diamond", n: 2.42 },
] as const;

/** The angle (degrees) a ray leaves at, going from index n1 into n2 at `i` degrees; null when none gets through. */
export function refractAngle(i: number, n1: number, n2: number): number | null {
  const s = (n1 / n2) * Math.sin(i * RAD);
  return Math.abs(s) > 1 ? null : Math.asin(s) / RAD;
}

/**
 * The seven colours of white light, red to violet, each with the index of the
 * prism's glass for it. Real glass spreads them about a third as much: here
 * the spread is drawn larger, so it can be seen.
 */
export const SPECTRUM = [
  { name: "Red", ink: "var(--ink-red)", n: 1.5 },
  { name: "Orange", ink: "var(--ink-orange)", n: 1.51 },
  { name: "Yellow", ink: "var(--ink-yellow)", n: 1.52 },
  { name: "Green", ink: "var(--ink-green)", n: 1.53 },
  { name: "Blue", ink: "var(--ink-blue)", n: 1.54 },
  { name: "Indigo", ink: "var(--ink-indigo)", n: 1.55 },
  { name: "Violet", ink: "var(--ink-violet)", n: 1.56 },
] as const;

export const PRISM_ANGLE = 60;

/**
 * A ray through a prism of `apex` degrees, meeting the first face at `i`
 * degrees: the angles inside (r1, r2), the angle it leaves at (e), and how far
 * it is turned from its path (deviation, i + e − A). Null if it cannot get out.
 */
export function throughPrism(i: number, n: number, apex = PRISM_ANGLE): { r1: number; r2: number; e: number; deviation: number } | null {
  const r1 = refractAngle(i, 1, n);
  if (r1 === null) return null;
  const r2 = apex - r1;
  const e = refractAngle(r2, n, 1);
  if (e === null) return null;
  return { r1, r2, e, deviation: i + e - apex };
}

/** Where a convex lens of focal length `f` puts the image of an object `u` cm in front of it (both as distances, so positive). */
export function lensImage(u: number, f: number) {
  // The sign convention of the textbook: the object is on the left, so u is negative.
  const us = -u;
  const atInfinity = Math.abs(u - f) < 1e-9;
  // 1/v = 1/f + 1/u, written so that whole numbers come out whole.
  const v = atInfinity ? Infinity : (u * f) / (u - f);
  const m = atInfinity ? Infinity : v / us;
  const real = atInfinity || v > 0;
  const size = !Number.isFinite(m) ? "highly enlarged" : Math.abs(m) > 1.04 ? "enlarged" : Math.abs(m) < 0.96 ? "smaller than the object" : "the same size as the object";
  const object =
    u > 2 * f + 1e-9 ? "beyond 2F₁" : Math.abs(u - 2 * f) < 1e-9 ? "at 2F₁" : u > f ? "between F₁ and 2F₁" : atInfinity ? "at F₁" : "between F₁ and the lens";
  const image = atInfinity
    ? "at infinity, very far away"
    : !real
      ? "on the same side as the object"
      : v > 2 * f + 1e-9
        ? "beyond 2F₂"
        : Math.abs(v - 2 * f) < 1e-9
          ? "at 2F₂"
          : "between F₂ and 2F₂";
  return { v, m, real, upright: !real, atInfinity, size, object, image };
}

// ---------- What changed ----------

/** A change by `k` times in words, when it is a simple one: "doubled", "halved". */
function simply(k: number): string | null {
  const near = (a: number) => Math.abs(k - a) < 0.02;
  if (near(2)) return "doubled";
  if (near(3)) return "tripled";
  if (near(4)) return "went up four times";
  if (near(0.5)) return "halved";
  if (near(1 / 3)) return "fell to a third";
  if (near(0.25)) return "fell to a quarter";
  return null;
}

/**
 * One thing changed from `a` to `b` (written with `unit`), and the answer
 * with it, the same way (`same`) or the other way. "the force doubled, so the
 * acceleration doubled too", or, when the times are not simple, "the force
 * went up from 20 to 45 N, so the acceleration went up by the same factor".
 */
function followed(thing: string, a: number, b: number, unit: string, answer: string, same: boolean): string {
  const k = b / a;
  const cause = simply(k);
  const effect = simply(same ? k : 1 / k);
  if (cause && effect) return `the ${thing} ${cause}, so the ${answer} ${effect}${same ? " too" : ""}`;
  const up = b > a;
  return `the ${thing} went ${up ? "up" : "down"} from ${fmt(a)} to ${fmt(b)} ${unit}, so the ${answer} went ${up === same ? "up" : "down"} by the same factor`;
}

/** A value of `name` as the board writes it. */
function said(name: SimName, key: string, value: number): string {
  const v = SIMS[name].vars.find((x) => x.key === key)!;
  return simValueText(v, value);
}

/** The answer an explorer works out for `values`, and how it got there. */
export function result(name: SimName, values: Values): { label: string; value: string; working: string } {
  switch (name) {
    case "force": {
      const { force: F, mass: m } = values;
      return { label: "Acceleration", value: `${fmt(F / m)} m/s²`, working: `a = F ÷ m = ${fmt(F)} N ÷ ${fmt(m)} kg` };
    }
    case "ohm": {
      const { voltage: V, resistance: R } = values;
      return { label: "Current", value: `${fmt(V / R)} A`, working: `I = V ÷ R = ${fmt(V)} V ÷ ${fmt(R)} Ω` };
    }
    case "refraction": {
      const mat = MATERIALS[values.material];
      const r = refractAngle(values.angle, 1, mat.n)!;
      return { label: "Angle of refraction", value: `r = ${fmt(r, 1)}°`, working: `sin ${fmt(values.angle)}° ÷ sin r = ${mat.n} (${mat.name.toLowerCase()})` };
    }
    case "prism": {
      if (values.light === 1) {
        const red = throughPrism(values.angle, SPECTRUM[0].n)!;
        return { label: "Red light is turned by", value: `${fmt(red.deviation, 1)}°`, working: "One colour in, one colour out" };
      }
      const red = throughPrism(values.angle, SPECTRUM[0].n)!;
      const violet = throughPrism(values.angle, SPECTRUM[6].n)!;
      return { label: "Turned from its path", value: `red ${fmt(red.deviation, 1)}°, violet ${fmt(violet.deviation, 1)}°`, working: "Each colour bends by a different amount" };
    }
    case "lens": {
      const img = lensImage(values.distance, values.focal);
      if (img.atInfinity) return { label: "Image distance", value: "v = infinity", working: `1/v = 1/${fmt(values.focal)} − 1/${fmt(values.distance)} = 0` };
      return {
        label: "Image distance",
        value: `v = ${img.v > 0 ? "+" : "−"}${fmt(Math.abs(img.v), 1)} cm`,
        working: `1/v = 1/f + 1/u = 1/${fmt(values.focal)} + 1/(−${fmt(values.distance)}), m = v/u = ${fmt(img.m, 2)}`,
      };
    }
  }
}

/**
 * What the student is looking at, in a plain sentence or two. With `before`
 * (the values they last saw), it says what their change did.
 */
export function insight(name: SimName, before: Values | null, now: Values): string {
  const was = before && SIMS[name].vars.some((v) => before[v.key] !== now[v.key]) ? before : null;
  const moved = (key: string) => was !== null && was[key] !== now[key];
  switch (name) {
    case "force": {
      const { force: F, mass: m } = now;
      const a = F / m;
      if (F === 0) return "No push, no acceleration: the trolley does not speed up at all.";
      if (was && was.force > 0 && moved("force") && !moved("mass")) {
        return `You ${F > was.force ? "pushed harder" : "pushed more gently"} on the same mass: ${followed("force", was.force, F, "N", "acceleration", true)} (${fmt(was.force / m)} → ${fmt(a)} m/s²).`;
      }
      if (was && moved("mass") && !moved("force")) {
        return `With the same push, ${followed("mass", was.mass, m, "kg", "acceleration", false)} (${fmt(F / was.mass)} → ${fmt(a)} m/s²). A ${m > was.mass ? "heavier trolley speeds up more slowly" : "lighter trolley speeds up faster"}.`;
      }
      if (was && was.force > 0 && Math.abs(was.force / was.mass - a) < 1e-9) return `Force and mass both changed by the same times, so the acceleration stayed ${fmt(a)} m/s². It is the force divided by the mass that counts.`;
      return `A push of ${fmt(F)} N on ${fmt(m)} kg gives an acceleration of ${fmt(a)} m/s²: every second, the trolley goes ${fmt(a)} m/s faster.`;
    }
    case "ohm": {
      const { voltage: V, resistance: R } = now;
      const I = V / R;
      if (was && moved("voltage") && !moved("resistance")) {
        return `With the same resistance, ${followed("voltage", was.voltage, V, "V", "current", true)} (${fmt(was.voltage / R)} → ${fmt(I)} A), and the bulb glows ${V > was.voltage ? "brighter" : "dimmer"}.`;
      }
      if (was && moved("resistance") && !moved("voltage")) {
        return `With the same voltage, ${followed("resistance", was.resistance, R, "Ω", "current", false)} (${fmt(V / was.resistance)} → ${fmt(I)} A), and the bulb glows ${R > was.resistance ? "dimmer" : "brighter"}.`;
      }
      return `A battery of ${fmt(V)} V pushes a current of ${fmt(I)} A through a resistance of ${fmt(R)} Ω. More voltage pushes more current; more resistance lets less through.`;
    }
    case "refraction": {
      const mat = MATERIALS[now.material];
      const r = refractAngle(now.angle, 1, mat.n)!;
      if (now.angle === 0) return `Light that meets the surface straight on, along the normal, goes into the ${mat.name.toLowerCase()} without bending.`;
      if (was && moved("material") && !moved("angle")) {
        const old = MATERIALS[was.material];
        const r0 = refractAngle(now.angle, 1, old.n)!;
        const more = mat.n > old.n;
        return `${mat.name} is optically ${more ? "denser" : "less dense"} than ${old.name.toLowerCase()} (n = ${mat.n}, not ${old.n}), so the ray bends ${more ? "more" : "less"} towards the normal: r went from ${fmt(r0, 1)}° to ${fmt(r, 1)}°.`;
      }
      if (was && moved("angle") && !moved("material") && was.angle > 0) {
        const r0 = refractAngle(was.angle, 1, mat.n)!;
        return `A ${now.angle > was.angle ? "bigger" : "smaller"} angle in gives a ${now.angle > was.angle ? "bigger" : "smaller"} angle out (r ${fmt(r0, 1)}° → ${fmt(r, 1)}°), but r always stays smaller than i: going into ${mat.name.toLowerCase()}, light bends towards the normal.`;
      }
      return `Going from air into ${mat.name.toLowerCase()}, light slows down and bends towards the normal: it goes in at ${fmt(now.angle)}° and on at ${fmt(r, 1)}°.`;
    }
    case "prism": {
      if (now.light === 1) return "Red light alone bends as it goes through, but it does not split: it is already just one colour.";
      const red = throughPrism(now.angle, SPECTRUM[0].n)!;
      const violet = throughPrism(now.angle, SPECTRUM[6].n)!;
      const base = `White light is a mix of seven colours. Glass bends violet most (${fmt(violet.deviation, 1)}°) and red least (${fmt(red.deviation, 1)}°), so they spread apart: this is dispersion.`;
      return was && moved("angle") ? `${base} The angle changes how much they bend, never their order.` : base;
    }
    case "lens": {
      const img = lensImage(now.distance, now.focal);
      if (img.atInfinity) return "The object is at F₁: the rays leave the lens side by side and never meet, so the image is at infinity and very large.";
      if (!img.real) return `The object is ${img.object}: the rays spread out and never meet, so there is no image on a screen. Looking through the lens, you see a virtual, upright, enlarged image ${img.image}. This is how a magnifying glass works.`;
      let text = `The object is ${img.object}, so the image is ${img.image}: real, inverted and ${img.size}.`;
      if (was && moved("distance") && !moved("focal")) {
        const old = lensImage(was.distance, now.focal);
        if (old.real && !old.atInfinity) text += now.distance < was.distance ? " Bringing the object closer to F₁ moved the image further away and made it bigger." : " Moving the object away from the lens brought the image closer to F₂ and made it smaller.";
      }
      return text;
    }
  }
}

/** The note that tells the tutor what the student did with an explorer, so they can talk about it. */
export function report(name: SimName, before: Values, now: Values): string | null {
  const vars = SIMS[name].vars;
  const changes = vars.filter((v) => before[v.key] !== now[v.key]).map((v) => `${v.label.toLowerCase()} ${said(name, v.key, before[v.key])} → ${said(name, v.key, now[v.key])}`);
  if (!changes.length) return null;
  const kept = vars.filter((v) => before[v.key] === now[v.key]).map((v) => `${v.label.toLowerCase()} still ${said(name, v.key, now[v.key])}`);
  const r0 = result(name, before);
  const r1 = result(name, now);
  return `(On the board, the student moved the "${SIMS[name].title}" explorer themselves: ${changes.join(", ")}${kept.length ? ` (${kept.join(", ")})` : ""}. ${r1.label} is now ${r1.value}; it was ${r0.value}. The board tells them: "${insight(name, before, now)}" In a sentence or two, say what their change shows and tie it to the rule, then ask one short question about it or carry on.)`;
}
