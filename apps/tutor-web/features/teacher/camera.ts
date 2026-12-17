// Where the student is looking on the board. A point of the board at (x, y)
// is on screen at ((x + cam.x) × cam.z, (y + cam.y) × cam.z), so cam.x and
// cam.y are minus the board's point at the top-left of the screen, and cam.z
// is how much bigger than a board unit a pixel shows things.

export interface Cam {
  x: number;
  y: number;
  z: number;
}

export const MIN_ZOOM = 0.3;
export const MAX_ZOOM = 2.5;

export interface Limits {
  /** The size of the board on screen, in pixels. */
  screen: { w: number; h: number };
  /** How wide the board's writing is, and how far down it goes, in board units. */
  width: number;
  bottom: number;
}

/** The most the board is made bigger to fill the screen, before the student's own size. */
export const FIT_MAX = 1.25;

/**
 * The zoom for a board `boardW` units across on a screen `screenW` pixels
 * across: as big as fills the screen (up to FIT_MAX), times the student's
 * `size`, but never so big that the board is wider than the screen.
 */
export function fitZoomFor(screenW: number, boardW: number, size: number): number {
  const fills = Math.max(MIN_ZOOM, screenW / boardW);
  return Math.min(Math.min(FIT_MAX, fills) * size, fills);
}

/** Whether the student's `size` can be had in full with a board `boardW` units across. */
export function sizeFits(screenW: number, boardW: number, size: number): boolean {
  const fills = screenW / boardW;
  return Math.min(FIT_MAX, fills) * size <= fills + 1e-6;
}

/**
 * The board's left edge on screen, in board units, at zoom `z`: the board sits
 * in the middle, or at the left when it is wider than the screen. The student
 * only ever moves up and down it.
 */
export function centredX(screenW: number, z: number, width: number): number {
  return Math.max(0, (screenW / z - width) / 2);
}

/**
 * The nearest view to `cam` that still shows the board: no higher than a little
 * above its top, no lower than half a screen past its writing, and always
 * across the middle of the screen.
 */
export function clampCam(cam: Cam, limits: Limits): Cam {
  const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, cam.z));
  const viewH = limits.screen.h / z;
  const lowest = Math.max(0, limits.bottom + 120 - viewH * 0.5);
  const top = Math.min(lowest, Math.max(-40, -cam.y));
  return { x: centredX(limits.screen.w, z, limits.width), y: -top, z };
}

/** The view after zooming `cam` to `z` about the screen point (px, py), which stays where it is. */
export function zoomAbout(cam: Cam, z: number, px: number, py: number): Cam {
  return { x: cam.x + px / z - px / cam.z, y: cam.y + py / z - py / cam.z, z };
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** The camera: sets the view at once or slides to it, and shows each step with `paint`. */
export class Camera {
  private cam: Cam = { x: 0, y: 0, z: 1 };
  private frame = 0;
  private paint: (cam: Cam) => void = () => {};

  /** How each step of the view is shown; it is shown at once. */
  setPaint(paint: (cam: Cam) => void) {
    this.paint = paint;
    paint(this.cam);
  }

  get(): Cam {
    return this.cam;
  }

  /** Moves the view to `next`, sliding there over `ms` (at once with none). */
  set(next: Cam, ms = 0) {
    cancelAnimationFrame(this.frame);
    if (ms <= 0) {
      this.cam = next;
      this.paint(next);
      return;
    }
    const from = this.cam;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / ms));
      const e = ease(t);
      this.cam = { x: from.x + (next.x - from.x) * e, y: from.y + (next.y - from.y) * e, z: from.z + (next.z - from.z) * e };
      this.paint(this.cam);
      if (t < 1) this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  /** Stops a slide where it is. */
  stop() {
    cancelAnimationFrame(this.frame);
  }
}
