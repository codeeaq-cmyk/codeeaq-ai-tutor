import { SIMS, type SimName } from "@codeeaq/shared-types";

// How big an explorer is on the board, in board units, and how its parts are
// stacked: its title, the scene, the sliders, the answer and what it shows.
// The board sizes it before it is drawn, so these heights are fixed.

export const SIM_PAD = 20;
export const SIM_GAP = 14;
const MAX_W = 880;
const CONTROL = 86;

/** Each scene's height on a wide page and on a narrow one. */
const SCENE: Record<SimName, [number, number]> = {
  force: [370, 370],
  ohm: [320, 300],
  refraction: [330, 310],
  prism: [340, 300],
  lens: [310, 280],
};

export interface SimLayout {
  w: number;
  h: number;
  wide: boolean;
  /** The width inside the padding, which the scene fills. */
  inner: number;
  header: number;
  scene: number;
  controls: number;
  result: number;
  insight: number;
}

/** The layout of explorer `name` on a page `width` wide; a caption from the tutor goes under its title. */
export function simLayout(name: SimName, width: number, caption = false): SimLayout {
  const w = Math.min(width, MAX_W);
  const wide = w >= 640;
  const inner = w - 2 * SIM_PAD;
  const header = (wide ? 50 : 88) + (caption ? 28 : 0);
  const scene = SCENE[name][wide ? 0 : 1];
  const vars = SIMS[name].vars.length;
  const controls = (wide ? Math.ceil(vars / 2) : vars) * CONTROL;
  const result = wide ? 70 : 116;
  const insight = wide ? 132 : 268;
  const h = SIM_PAD + header + SIM_GAP + scene + SIM_GAP + controls + SIM_GAP + result + SIM_GAP + insight + SIM_PAD;
  return { w, h, wide, inner, header, scene, controls, result, insight };
}
