// Explorers: scenes on the board the student can play with. Each shows one
// idea happening (a trolley pushed, a circuit, a ray of light) with sliders
// for the things that change it, and works out the rest as they move. The
// tutor puts one on the board and sets its values; the student moves them
// too, and the app tells the tutor what they changed.
//
// What an explorer can be set to lives here, so the board can check what the
// tutor sends and the tool can tell the tutor; the scenes are in the web app.

export const SIM_NAMES = ['force', 'ohm', 'refraction', 'prism', 'lens'] as const;
export type SimName = (typeof SIM_NAMES)[number];

/** One thing the student can change: a number between `min` and `max`, or one of `options` (by its place). */
export interface SimVar {
  key: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  start: number;
  options?: string[];
}

export interface SimSpec {
  title: string;
  /** What it teaches, for the tutor. */
  topic: string;
  /** The rule it shows, as written on the board. */
  formula: string;
  vars: SimVar[];
}

export const SIMS: Record<SimName, SimSpec> = {
  force: {
    title: 'Push a trolley',
    topic: "Newton's second law: force, mass and acceleration",
    formula: 'a = F ÷ m',
    vars: [
      { key: 'force', label: 'Push (force)', unit: 'N', min: 0, max: 50, step: 5, start: 20 },
      { key: 'mass', label: 'Mass of the trolley', unit: 'kg', min: 5, max: 50, step: 5, start: 10 },
    ],
  },
  ohm: {
    title: 'Current in a circuit',
    topic: "Ohm's law: voltage, current and resistance",
    formula: 'I = V ÷ R',
    vars: [
      { key: 'voltage', label: 'Battery (voltage)', unit: 'V', min: 1.5, max: 12, step: 1.5, start: 6 },
      { key: 'resistance', label: 'Resistance of the bulb', unit: 'Ω', min: 1, max: 12, step: 1, start: 3 },
    ],
  },
  refraction: {
    title: 'Light bending at a surface',
    topic: 'Refraction of light from air into water, glass or diamond',
    formula: 'sin i ÷ sin r = n',
    vars: [
      { key: 'angle', label: 'Angle of incidence (i)', unit: '°', min: 0, max: 80, step: 5, start: 40 },
      { key: 'material', label: 'Material', unit: '', min: 0, max: 2, step: 1, start: 1, options: ['Water', 'Glass', 'Diamond'] },
    ],
  },
  prism: {
    title: 'White light through a prism',
    topic: 'Dispersion of white light by a glass prism into seven colours',
    formula: 'Violet bends most, red least',
    vars: [
      { key: 'angle', label: 'Angle of incidence (i)', unit: '°', min: 45, max: 75, step: 5, start: 50 },
      { key: 'light', label: 'Light going in', unit: '', min: 0, max: 1, step: 1, start: 0, options: ['White light', 'Red light only'] },
    ],
  },
  lens: {
    title: 'Image in a convex lens',
    topic: 'Where a convex lens forms the image, and what it is like, for each place of the object',
    formula: '1/v − 1/u = 1/f',
    vars: [
      { key: 'distance', label: 'Object distance (u)', unit: 'cm', min: 4, max: 60, step: 1, start: 30 },
      { key: 'focal', label: 'Focal length (f)', unit: 'cm', min: 5, max: 20, step: 1, start: 10 },
    ],
  },
};

/** Other names the tutor may give an explorer. */
const SIM_ALIASES: Record<string, SimName> = {
  newton: 'force',
  newtons_second_law: 'force',
  second_law: 'force',
  trolley: 'force',
  fma: 'force',
  'f=ma': 'force',
  acceleration: 'force',
  ohms_law: 'ohm',
  "ohm's_law": 'ohm',
  circuit: 'ohm',
  current: 'ohm',
  snell: 'refraction',
  snells_law: 'refraction',
  dispersion: 'prism',
  spectrum: 'prism',
  convex_lens: 'lens',
  convex: 'lens',
};

/** The explorer `name` stands for, if any. */
export function simName(name: unknown): SimName | undefined {
  if (typeof name !== 'string') return undefined;
  const key = name.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return SIM_NAMES.find((n) => n === key) ?? SIM_ALIASES[key];
}

/**
 * The one explorer whose controls are named in `values`, for a change sent
 * without its explorer's name. None when no key is a control, or when the
 * keys fit more than one explorer (`angle` alone is a prism's or a surface's).
 */
export function simFromValues(values: Record<string, unknown>): SimName | undefined {
  const keys = Object.keys(values).filter((k) => SIM_NAMES.some((n) => SIMS[n].vars.some((v) => v.key === k)));
  if (!keys.length) return undefined;
  const fits = SIM_NAMES.filter((n) => keys.every((k) => SIMS[n].vars.some((v) => v.key === k)));
  return fits.length === 1 ? fits[0] : undefined;
}

/**
 * The words a syllabus uses for the idea each explorer shows. Kept narrow:
 * an explorer offered for the wrong idea is worse than none (a mirror is not
 * a lens, and resistors joined in series are not what the circuit shows).
 */
const SIM_TOPICS: Record<SimName, RegExp> = {
  force: /second law|\bF\s*=\s*m\s*a\b|\b(force|mass)\b[^.]*\bacceleration\b|\bacceleration\b[^.]*\b(force|mass)\b/i,
  ohm: /\bohm|\bV\s*=\s*I\s*R\b|\bcurrent\b[^.]*\b(voltage|potential difference)\b|\b(voltage|potential difference)\b[^.]*\bcurrent\b/i,
  refraction: /refraction|refract|refractive index|snell|bending of light|light bends/i,
  prism: /prism|dispersion|spectrum|rainbow|white light/i,
  lens: /\blens(es)?\b/i,
};

/**
 * Which explorer fits each of a lesson's goals, each explorer at the first
 * goal it fits. `goal` counts from 1.
 */
export function simsForGoals(goals: readonly string[]): { goal: number; sim: SimName }[] {
  const out: { goal: number; sim: SimName }[] = [];
  goals.forEach((text, i) => {
    for (const sim of SIM_NAMES) {
      if (SIM_TOPICS[sim].test(text) && !out.some((o) => o.sim === sim)) out.push({ goal: i + 1, sim });
    }
  });
  return out;
}

/** `value` put on the nearest step of `v` and kept between its ends. */
export function snap(v: SimVar, value: number): number {
  const stepped = v.min + Math.round((value - v.min) / v.step) * v.step;
  return Math.round(Math.min(v.max, Math.max(v.min, stepped)) * 1e6) / 1e6;
}

/**
 * The values of `name` that `raw` sets, each made safe: numbers snapped to a
 * step and kept in range, an option given by its place or its name. Keys the
 * explorer does not have are dropped. Undefined when it sets none.
 */
export function cleanSimValues(name: SimName, raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const given = raw as Record<string, unknown>;
  const out: Record<string, number> = {};
  for (const v of SIMS[name].vars) {
    const value = given[v.key];
    if (typeof value === 'number' && Number.isFinite(value)) out[v.key] = snap(v, value);
    else if (typeof value === 'string' && v.options) {
      const words = value.trim().toLowerCase();
      const at = v.options.findIndex((o) => o.toLowerCase() === words || o.toLowerCase().startsWith(words) || words.startsWith(o.toLowerCase().split(' ')[0]));
      if (at !== -1 && words) out[v.key] = at;
    } else if (typeof value === 'string' && Number.isFinite(Number.parseFloat(value))) out[v.key] = snap(v, Number.parseFloat(value));
  }
  return Object.keys(out).length ? out : undefined;
}

/** Every value of `name`: those given, and the starting value of the rest. */
export function simValues(name: SimName, values?: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const v of SIMS[name].vars) out[v.key] = values?.[v.key] ?? v.start;
  return out;
}

/** A value as the student reads it: "20 N", "Glass". */
export function simValueText(v: SimVar, value: number): string {
  if (v.options) return v.options[Math.round(value)] ?? String(value);
  const n = Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
  return v.unit === '°' ? `${n}°` : v.unit ? `${n} ${v.unit}` : n;
}
