import { describe, expect, it } from "vitest";
import { arrowDrawn, arrowHead, arrowLine, drawnPart, markBox, smoothPath, straightPath } from "./ink";

const L = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
];

describe("drawnPart", () => {
  it("has only the first point before the pen moves, and the whole path once it is done", () => {
    expect(drawnPart(L, 0)).toEqual([{ x: 0, y: 0 }]);
    expect(drawnPart(L, 1)).toBe(L);
  });

  it("ends exactly where the pen is, part way along a side", () => {
    // Half of 200 units is the corner; three quarters is halfway down the second side.
    expect(drawnPart(L, 0.5).at(-1)).toEqual({ x: 100, y: 0 });
    expect(drawnPart(L, 0.75)).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }]);
  });
});

describe("paths", () => {
  it("runs a smooth path from the first point to the last, closing it when asked", () => {
    const d = smoothPath(L);
    expect(d.startsWith("M0 0")).toBe(true);
    expect(d.endsWith("L100 100")).toBe(true);
    expect(smoothPath(L, true).endsWith("Z")).toBe(true);
    expect(smoothPath([{ x: 5, y: 5 }])).toContain("M5 5");
    expect(smoothPath([])).toBe("");
  });

  it("joins an arrow's head with sharp turns", () => {
    expect(straightPath(L)).toBe("M0 0 L100 0 L100 100");
  });
});

describe("arrows", () => {
  const from = { x: 0, y: 0 };
  const to = { x: 200, y: 0 };

  it("runs from its tail to its tip", () => {
    const line = arrowLine(from, to, 0, "a");
    expect(line[0]).toEqual(from);
    expect(line.at(-1)).toEqual(to);
    // Without a bend it bows only a hair.
    for (const p of line) expect(Math.abs(p.y)).toBeLessThan(4);
  });

  it("bows out by its bend: to the right of the way it goes for a positive one", () => {
    const down = arrowLine(from, to, 40);
    const mid = down[Math.floor(down.length / 2)];
    expect(mid.y).toBeCloseTo(40, 0);
    const up = arrowLine(from, to, -40);
    expect(up[Math.floor(up.length / 2)].y).toBeCloseTo(-40, 0);
  });

  it("puts the head at the tip, its barbs behind it on either side", () => {
    const head = arrowHead(arrowLine(from, to, 0, "a"));
    expect(head[1]).toEqual(to);
    expect(head[0].x).toBeLessThan(to.x);
    expect(head[2].x).toBeLessThan(to.x);
    expect(Math.sign(head[0].y)).not.toBe(Math.sign(head[2].y));
  });

  it("draws the line first and the head last, with the pen always at the end of what is drawn", () => {
    const line = arrowLine(from, to, 0, "a");
    const head = arrowHead(line);
    const early = arrowDrawn(line, head, 0.4);
    expect(early.head).toEqual([]);
    expect(early.tip).toEqual(early.line.at(-1));
    const shaftDone = arrowDrawn(line, head, 0.8);
    expect(shaftDone.line).toBe(line);
    expect(shaftDone.head).toEqual([]);
    const done = arrowDrawn(line, head, 1);
    expect(done.head).toBe(head);
    expect(done.tip).toEqual(head[2]);
    // Without a head, the line takes all the time.
    expect(arrowDrawn(line, [], 0.9).line).not.toBe(line);
    expect(arrowDrawn(line, [], 1).line).toBe(line);
  });
});

describe("markBox", () => {
  it("puts centred writing in the middle of the width it was given", () => {
    const box = markBox({ type: "write", key: "t", x: 10, y: 20, w: 300, text: "Hi", size: "m", ink: "black", align: "middle" }, { w: 100, h: 32 });
    expect(box).toEqual({ x: 110, y: 20, w: 100, h: 32 });
  });

  it("holds a stroke and the width of its ink", () => {
    const box = markBox({ type: "stroke", key: "s", x: 5, y: 5, points: L, ink: "black", thick: "m" });
    expect(box.x).toBeLessThan(5);
    expect(box.x + box.w).toBeGreaterThan(105);
  });
});
