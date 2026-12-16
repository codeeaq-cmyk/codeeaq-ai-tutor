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

/**
 * The nearest view to `cam` that still shows the board: no higher than a little
 * above its top, no lower than half a screen past its writing, and never so
 * far to the side that less than a strip of it is left on screen.
 */
export function clampCam(cam: Cam, limits: Limits): Cam {
  const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, cam.z));
  const viewW = limits.screen.w / z;
  const viewH = limits.screen.h / z;
  const lowest = Math.max(0, limits.bottom + 120 - viewH * 0.5);
  const top = Math.min(lowest, Math.max(-40, -cam.y));
  const strip = Math.min(160, viewW / 3, limits.width / 3);
  const left = Math.min(limits.width - strip, Math.max(strip - viewW, -cam.x));
  return { x: -left, y: -top, z };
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
