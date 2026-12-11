import { useStored, writeJson } from "./storage";

// How the student likes the whiteboard: in handwriting or plain type, and how
// large. Remembered on this device.

const KEY = "ceeq:board:v1";

export const ZOOMS = [0.8, 0.9, 1, 1.1, 1.25, 1.4] as const;

export interface BoardPrefs {
  hand: boolean;
  zoom: number;
}

const DEFAULTS: BoardPrefs = { hand: true, zoom: 1 };

function parse(value: unknown): BoardPrefs | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const v = value as Partial<BoardPrefs>;
  return {
    hand: typeof v.hand === "boolean" ? v.hand : DEFAULTS.hand,
    zoom: ZOOMS.find((z) => z === v.zoom) ?? DEFAULTS.zoom,
  };
}

/** The student's choices, and ways to change them. */
export function useBoardPrefs() {
  const prefs = useStored(KEY, parse) ?? DEFAULTS;
  const save = (change: Partial<BoardPrefs>) => writeJson(KEY, { ...prefs, ...change });
  const at = ZOOMS.indexOf(prefs.zoom as (typeof ZOOMS)[number]);
  return {
    ...prefs,
    setHand: (hand: boolean) => save({ hand }),
    /** One step larger (1) or smaller (-1), as far as it goes. */
    stepZoom: (by: 1 | -1) => save({ zoom: ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, at + by))] }),
    canZoom: { in: at < ZOOMS.length - 1, out: at > 0 },
  };
}
