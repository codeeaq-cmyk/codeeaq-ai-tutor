import { describe, expect, it } from "vitest";
import { clampCam, MAX_ZOOM, MIN_ZOOM, zoomAbout } from "./camera";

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

  it("keeps a strip of the board on screen at either side", () => {
    expect(-clampCam({ x: -5000, y: 0, z: 1 }, limits).x).toBeLessThan(1000);
    expect(-clampCam({ x: 5000, y: 0, z: 1 }, limits).x).toBeGreaterThan(-1000);
  });

  it("keeps the zoom within bounds", () => {
    expect(clampCam({ x: 0, y: 0, z: 9 }, limits).z).toBe(MAX_ZOOM);
    expect(clampCam({ x: 0, y: 0, z: 0.01 }, limits).z).toBe(MIN_ZOOM);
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
