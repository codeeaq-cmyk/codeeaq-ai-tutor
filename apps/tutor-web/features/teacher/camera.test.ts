import { describe, expect, it } from "vitest";
import { centredX, clampCam, FIT_MAX, fitZoomFor, MAX_ZOOM, MIN_ZOOM, sizeFits, zoomAbout } from "./camera";

const limits = { screen: { w: 1000, h: 800 }, width: 1000, bottom: 2000 };

describe("clampCam", () => {
  it("leaves a view on the board as it is", () => {
    expect(clampCam({ x: 0, y: -500, z: 1 }, limits)).toEqual({ x: 0, y: -500, z: 1 });
  });

  it("goes no higher than a little above the top of the board", () => {
    expect(clampCam({ x: 0, y: 900, z: 1 }, limits).y).toBe(40);
  });

  it("goes no lower than half a screen past the writing", () => {
    // Writing ends at 2000: the top of the view can come down to 2000 + 120 - 400.
    expect(clampCam({ x: 0, y: -9000, z: 1 }, limits).y).toBe(-1720);
  });

  it("never moves the board sideways: it stays across the middle of the screen", () => {
    expect(clampCam({ x: -5000, y: -500, z: 1 }, limits)).toEqual({ x: 0, y: -500, z: 1 });
    expect(clampCam({ x: 5000, y: -500, z: 1 }, limits)).toEqual({ x: 0, y: -500, z: 1 });
    // A board narrower than the screen sits in the middle of it.
    expect(clampCam({ x: 0, y: 0, z: 0.5 }, limits).x).toBe(500);
  });

  it("keeps the zoom within bounds", () => {
    expect(clampCam({ x: 0, y: 0, z: 9 }, limits).z).toBe(MAX_ZOOM);
    expect(clampCam({ x: 0, y: 0, z: 0.01 }, limits).z).toBe(MIN_ZOOM);
  });
});

describe("centredX", () => {
  it("puts the board in the middle of a wider screen", () => {
    expect(centredX(1200, 1, 1000)).toBe(100);
    expect(centredX(1200, 2, 400)).toBe(100);
  });

  it("shows a board wider than the screen from its left edge", () => {
    expect(centredX(400, 1, 1000)).toBe(0);
  });
});

describe("fitZoomFor", () => {
  it("fills the screen with the board, up to a limit", () => {
    expect(fitZoomFor(500, 1000, 1)).toBe(0.5);
    expect(fitZoomFor(2000, 1000, 1)).toBe(FIT_MAX);
  });

  it("makes the board smaller for a smaller size", () => {
    expect(fitZoomFor(500, 1000, 0.8)).toBeCloseTo(0.4);
  });

  it("never makes the board wider than the screen for a larger size", () => {
    expect(fitZoomFor(500, 1000, 1.4)).toBe(0.5);
    expect(fitZoomFor(1100, 1000, 1.4)).toBeCloseTo(1.1);
    expect(fitZoomFor(2000, 1000, 1.4)).toBe(1.75);
  });
});

describe("sizeFits", () => {
  it("is true while the board at that size still fits across the screen", () => {
    expect(sizeFits(1280, 1056, 1)).toBe(true);
    expect(sizeFits(1280, 1056, 1.1)).toBe(false);
    expect(sizeFits(1280, 616, 1.4)).toBe(true);
    expect(sizeFits(2000, 1056, 1.4)).toBe(true);
  });
});

describe("zoomAbout", () => {
  it("keeps the point under the pointer where it is", () => {
    const cam = { x: -100, y: -300, z: 1 };
    const next = zoomAbout(cam, 2, 400, 200);
    // The board point under (400, 200) before and after.
    expect(400 / cam.z - cam.x).toBeCloseTo(400 / next.z - next.x);
    expect(200 / cam.z - cam.y).toBeCloseTo(200 / next.z - next.y);
    expect(next.z).toBe(2);
  });
});
