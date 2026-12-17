import { useStored, writeJson } from "./storage";

// How fast the student likes their tutor to speak: slower to follow a hard
// idea, faster to go over what they know. The voice stays at the same pitch
// (see features/voice/stretch.ts). Remembered on this device.

const KEY = "ceeq:speed:v1";

/** The speeds the student can choose, slowest first: 1 is as the tutor speaks. */
export const SPEEDS = [0.5, 1, 1.5, 2] as const;
export type Speed = (typeof SPEEDS)[number];

/** How a speed is shown: "0.5x", "1x". */
export const speedLabel = (speed: number) => `${speed}x`;

const parse = (value: unknown): Speed | undefined => SPEEDS.find((s) => s === value);

/** The speed the student chose (1 until they choose), and a way to change it. */
export function useVoiceSpeed() {
  const speed = useStored(KEY, parse) ?? 1;
  return { speed, setSpeed: (next: Speed) => writeJson(KEY, next) };
}
