import { describe, expect, it } from "vitest";
import { validateBoardUpdate, type BoardBlock } from "@codeeaq/shared-types";
import { chartRanks, sketchBlock, type Mark, type Measure } from "./plan";

// Text measured as if every letter were half as wide as the font is tall.
const PX = { s: 18, m: 24, l: 36, xl: 44 } as const;
const measure: Measure = {
  text(text, size, maxWidth) {
    const one = text.length * PX[size] * 0.5;
    const w = maxWidth ? Math.min(one, maxWidth) : one;
    const lines = maxWidth ? Math.max(1, Math.ceil(one / maxWidth)) : 1;
    return { w, h: lines * PX[size] * 1.35 };
  },
  widget(widget, maxWidth) {
    return widget.kind === "math" ? { w: Math.min(220, maxWidth), h: 56 } : { w: Math.min(360, maxWidth), h: 34 * (widget.rows.length + 1) };
  },
};

function block(raw: Record<string, unknown>): BoardBlock {
  const { update, errors } = validateBoardUpdate({ add: [{ id: "b", ...raw }] });
  expect(errors).toEqual([]);
  return update.add![0];
}

/** The box that holds a mark, on the block's own page. */
function boundsOf(m: Mark) {
  const pts =
    m.type === "stroke" ? m.points.map((p) => ({ x: m.x + p.x, y: m.y + p.y })) : m.type === "arrow" ? [m.from, m.to].map((p) => ({ x: m.x + p.x, y: m.y + p.y })) : [{ x: m.x, y: m.y }, { x: m.x + m.w, y: m.y }];
  return { left: Math.min(...pts.map((p) => p.x)), right: Math.max(...pts.map((p) => p.x)) };
}

const even = {
  kind: "chart",
  title: "Is it even?",
  nodes: [
    { id: "start", text: "Take a number", shape: "round" },
    { id: "ask", text: "Divisible by 2?", shape: "diamond" },
    { id: "yes", text: "Even" },
    { id: "no", text: "Odd" },
  ],
  links: [
    { from: "start", to: "ask" },
    { from: "ask", to: "yes", label: "yes" },
    { from: "ask", to: "no", label: "no" },
  ],
};

describe("chartRanks", () => {
  it("puts each box one row below the box its arrow comes from", () => {
    const ranks = chartRanks(even.nodes, even.links);
    expect([...ranks.entries()]).toEqual([
      ["start", 0],
      ["ask", 1],
      ["yes", 2],
      ["no", 2],
    ]);
  });

  it("lets an arrow that goes back round a loop point upwards, rather than pushing the rows down for ever", () => {
    const ranks = chartRanks([{ id: "a" }, { id: "b" }, { id: "c" }], [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
      { from: "c", to: "a" },
    ]);
    expect([ranks.get("a"), ranks.get("b"), ranks.get("c")]).toEqual([0, 1, 2]);
  });

  it("starts boxes that nothing points at on the top row", () => {
    const ranks = chartRanks([{ id: "a" }, { id: "b" }, { id: "c" }], [{ from: "b", to: "c" }]);
    expect([ranks.get("a"), ranks.get("b"), ranks.get("c")]).toEqual([0, 0, 1]);
  });
});

describe("sketchBlock", () => {
  it("draws a chart's boxes and arrows, with the words along its arrows", () => {
    const sketch = sketchBlock(block(even), 620, measure);
    const keys = sketch.marks.map((m) => m.key);
    for (const id of ["start", "ask", "yes", "no"]) expect(keys).toContain(`node${id}`);
    expect(sketch.marks.filter((m) => m.type === "arrow")).toHaveLength(3);
    expect(sketch.marks.filter((m) => m.type === "write" && (m.text === "yes" || m.text === "no"))).toHaveLength(2);
    expect(keys).toContain("title");
  });

  it("keeps what is drawn already when a chart grows, so only the new boxes are drawn", () => {
    const small = sketchBlock(block({ ...even, nodes: even.nodes.slice(0, 2), links: even.links.slice(0, 1) }), 620, measure);
    const large = sketchBlock(block(even), 620, measure);
    const largeKeys = new Set(large.marks.map((m) => m.key));
    for (const m of small.marks) expect(largeKeys).toContain(m.key);
    // A box keeps the same hand-drawn line wherever it moves to.
    const ask = (s: typeof small) => s.marks.find((m) => m.key === "nodeask");
    expect(ask(large)).toMatchObject({ points: (ask(small) as { points: unknown }).points });
  });

  it("takes an arrow back round a loop round the outside of the boxes, not through them", () => {
    const loop = {
      kind: "chart",
      nodes: [
        { id: "bat", text: "Battery", picture: "🔋" },
        { id: "swi", text: "Switch" },
        { id: "bul", text: "Bulb", picture: "💡" },
      ],
      links: [
        { from: "bat", to: "swi" },
        { from: "swi", to: "bul" },
        { from: "bul", to: "bat" },
      ],
    };
    for (const [direction, width] of [["down", 740], ["down", 520], ["right", 740]] as const) {
      const sketch = sketchBlock(block({ ...loop, direction }), width, measure);
      const boxes = sketch.marks.filter((m): m is Extract<Mark, { type: "stroke" }> => m.type === "stroke" && m.key.startsWith("node"));
      const back = sketch.marks.find((m) => m.key === "link:bul>bat") as Extract<Mark, { type: "arrow" }>;
      expect(back.bend, direction).not.toBe(0);
      if (direction === "down") {
        // Both ends on the same side of the column of boxes.
        const right = Math.max(...boxes.map((b) => b.x + Math.max(...b.points.map((p) => p.x))));
        const left = Math.min(...boxes.map((b) => b.x + Math.min(...b.points.map((p) => p.x))));
        const outside = (x: number) => x >= right - 2 || x <= left + 2;
        expect(outside(back.from.x) && outside(back.to.x), `${direction} ${width}`).toBe(true);
        expect(sketch.w).toBeLessThanOrEqual(width);
      } else {
        // Both ends under the row of boxes.
        const bottom = Math.max(...boxes.map((b) => b.y + Math.max(...b.points.map((p) => p.y))));
        expect(Math.min(back.from.y, back.to.y)).toBeGreaterThanOrEqual(bottom - 12);
        expect(sketch.h).toBeGreaterThan(bottom + 30);
      }
    }
  });

  it("draws the same thing every time", () => {
    expect(sketchBlock(block(even), 620, measure)).toEqual(sketchBlock(block(even), 620, measure));
  });

  it("underlines a heading and writes each line of notes on its own", () => {
    const heading = sketchBlock(block({ kind: "heading", text: "Electric current" }), 620, measure);
    expect(heading.marks.map((m) => m.type)).toEqual(["write", "stroke"]);
    const notes = sketchBlock(block({ kind: "notes", items: ["Current is the ==flow of charge==.", "It is measured in amperes."] }), 620, measure);
    expect(notes.marks.filter((m) => m.type === "write" && m.key.startsWith("line"))).toHaveLength(2);
  });

  it("writes the textbook words as a side note: each term, then its definition under it", () => {
    const one = sketchBlock(block({ kind: "textbook", points: ["Electric current: the rate of flow of electric charge."] }), 740, measure);
    const write = (s: typeof one, key: string) => s.marks.find((m) => m.key === key) as Extract<Mark, { type: "write" }>;
    expect(write(one, "title").text).toContain("Textbook words");
    expect(write(one, "term0")).toMatchObject({ text: "Electric current", bold: true, ink: "blue" });
    expect(write(one, "meaning0").text).toBe("the rate of flow of electric charge.");
    expect(write(one, "meaning0").y).toBeGreaterThan(write(one, "term0").y);
    // A line added later is only added: what was written stays as it was.
    const two = sketchBlock(block({ kind: "textbook", points: ["Electric current: the rate of flow of electric charge.", "Ampere: the SI unit of electric current."] }), 740, measure);
    for (const m of one.marks) expect(two.marks.find((n) => n.key === m.key)).toEqual(m);
    expect(write(two, "term1").text).toBe("Ampere");
  });

  it("joins each step of a process to the next with an arrow", () => {
    const flow = sketchBlock(block({ kind: "flow", steps: ["Seed", { label: "Seedling", then: "weeks" }, "Tree"] }), 620, measure);
    expect(flow.marks.filter((m) => m.type === "arrow")).toHaveLength(2);
    expect(flow.marks.some((m) => m.type === "write" && m.text === "weeks")).toBe(true);
  });

  it("writes what goes in above a labelled drawing and what comes out below it when there is no room beside it", () => {
    const leaf = block({ kind: "labelled", title: "Leaf", picture: "🍃", labels: [{ text: "Sunlight", arrow: "in" }, { text: "Water", arrow: "in" }, { text: "Oxygen", arrow: "out" }] });
    const wide = sketchBlock(leaf, 740, measure);
    const narrow = sketchBlock(leaf, 520, measure);
    const label = (s: typeof wide, i: number) => s.marks.find((m) => m.key === `label${i}`) as Extract<Mark, { type: "write" }>;
    const ring = (s: typeof wide) => s.marks.find((m) => m.key === "ring")!;
    // Beside it when wide...
    expect(label(wide, 0).x).toBeLessThan(ring(wide).x);
    expect(label(wide, 2).x).toBeGreaterThan(ring(wide).x);
    // ...above and below it on a phone, each with room for a word.
    expect(label(narrow, 0).y).toBeLessThan(ring(narrow).y);
    expect(label(narrow, 2).y).toBeGreaterThan(ring(narrow).y);
    for (const i of [0, 1, 2]) expect(label(narrow, i).w).toBeGreaterThan(120);
  });

  it("draws a drawing laid out small bigger, but not its writing, and keeps a line's place when it moves", () => {
    const small = block({
      kind: "diagram",
      shapes: [
        { type: "polygon", points: [{ x: 180, y: 200 }, { x: 220, y: 200 }, { x: 200, y: 160 }] },
        { type: "line", x1: 100, y1: 180, x2: 190, y2: 180, arrow: true },
        { type: "text", x: 80, y: 180, text: "incident ray" },
      ],
    });
    const big = block({ kind: "diagram", shapes: [{ type: "rect", x: 20, y: 20, w: 360, h: 200 }, { type: "text", x: 80, y: 180, text: "incident ray" }] });
    const s = sketchBlock(small, 960, measure);
    const b = sketchBlock(big, 960, measure);
    const prism = s.marks.find((m) => m.key === "shape0");
    // Twice the size it would have been drawn at, but its words the same size as in a full-size drawing.
    expect(prism && boundsOf(prism).right - boundsOf(prism).left).toBeGreaterThan(150);
    const words = (sk: typeof s) => sk.marks.find((m) => m.type === "write");
    expect(words(s)?.type === "write" && words(s)).toMatchObject({ scale: (words(b) as { scale: number }).scale });
    expect(s.w).toBeLessThanOrEqual(960);
    const arrow = s.marks.find((m) => m.type === "arrow");
    expect(arrow).toMatchObject({ from: { x: 0, y: 0 } });
  });

  it("keeps every kind of drawing within the width it is given, on a phone too", () => {
    const blocks = [
      even,
      { ...even, direction: "right" },
      { kind: "flow", steps: ["Sea", "Cloud", "Rain", "River"], loop: true },
      { kind: "panels", panels: [{ title: "Solid", picture: "🧊" }, { title: "Liquid", picture: "💧" }, { title: "Gas", picture: "♨️" }] },
      { kind: "labelled", title: "Leaf", picture: "🍃", labels: [{ text: "Sunlight", side: "left" }, { text: "Water", side: "left" }, { text: "Oxygen", side: "right" }] },
      { kind: "callout", tone: "why", text: "So you can work out how much a bill will cost." },
      { kind: "callout", tone: "problem", text: "Your phone is at 20% by evening. How fast is its charge running out?" },
      { kind: "callout", tone: "apply", text: "A 2 A charger pushes 2 coulombs of charge every second." },
      { kind: "textbook", points: ["Electric current: the rate of flow of electric charge.", "A line with no term in it at all."] },
      { kind: "list", items: ["one", "two"], ordered: true },
      { kind: "choice", text: "Which is a conductor?", options: ["Wood", "Copper", "Glass"] },
    ];
    for (const width of [620, 740, 340]) {
      for (const raw of blocks) {
        const sketch = sketchBlock(block(raw), width, measure);
        expect(sketch.marks.length, raw.kind).toBeGreaterThan(0);
        for (const m of sketch.marks) {
          const { left, right } = boundsOf(m);
          expect(left, `${raw.kind} ${m.key} at ${width}`).toBeGreaterThanOrEqual(-12);
          expect(right, `${raw.kind} ${m.key} at ${width}`).toBeLessThanOrEqual(width + 12);
        }
      }
    }
  });
});
