import { describe, expect, it } from "vitest";
import { applyBoardUpdate, EMPTY_BOARD, type BoardBlock } from "@codeeaq/shared-types";
import { drawMs, drawTimes, writeMs } from "./reveal";
import { GAP_MS, pieces, unmarked, wordMs } from "./writing";

const heading: BoardBlock = { kind: "heading", id: "h", text: "The water cycle" };
const panels: BoardBlock = { kind: "panels", id: "p", panels: [{ title: "Solid" }, { title: "Liquid" }, { title: "Gas" }] };
const note: BoardBlock = { kind: "text", id: "t", text: "Matter exists in three forms." };

describe("writing a line", () => {
  it("writes each word when the one before it is done, longer words taking longer", () => {
    const [a, , b] = pieces("a word");
    expect(a.start).toBe(0);
    expect(b.start).toBe(a.dur + GAP_MS);
    expect(b.dur).toBeGreaterThan(a.dur);
  });

  it("marks the words between == and nothing else, and ignores a mark left open", () => {
    const marked = pieces("Current is the ==flow of charge==.").filter((p) => p.mark !== undefined && p.kind === "word");
    expect(marked.map((p) => p.text)).toEqual(["flow", "of", "charge"]);
    expect(pieces("an ==open mark").every((p) => p.mark === undefined)).toBe(true);
    expect(pieces("an ==open mark").map((p) => p.text).join("")).toBe("an open mark");
    expect(unmarked("the ==key== term")).toBe("the key term");
  });

  it("sets a formula down as one piece", () => {
    expect(pieces("so $V = IR$ here").map((p) => p.kind)).toEqual(["word", "space", "math", "space", "word"]);
  });
});

describe("drawing the board", () => {
  it("takes longer to write more words", () => {
    expect(writeMs("one two three four") - writeMs("one two")).toBe(2 * GAP_MS + wordMs("three") + wordMs("four"));
    expect(drawMs({ kind: "text", id: "a", text: "a much longer sentence than the other" })).toBeGreaterThan(drawMs({ kind: "text", id: "b", text: "short" }));
  });

  it("draws the blocks of one update one after another, each when the one before is done", () => {
    const board = applyBoardUpdate(EMPTY_BOARD, { add: [heading, panels, note] });
    const times = drawTimes(board);
    expect(times.h).toBe(0);
    expect(times.p).toBe(drawMs(heading));
    expect(times.t).toBe(drawMs(heading) + drawMs(panels));
  });

  it("starts a later update at once, whatever is still being drawn", () => {
    const first = applyBoardUpdate(EMPTY_BOARD, { add: [heading, panels] });
    const second = applyBoardUpdate(first, { add: [note] });
    const times = drawTimes(second);
    expect(times.p).toBe(drawMs(heading));
    expect(times.t).toBe(0);
  });

  it("never makes a block that is already drawn wait longer when another is replaced", () => {
    const first = applyBoardUpdate(EMPTY_BOARD, { add: [heading, panels] });
    const before = drawTimes(first).p;
    const replaced = applyBoardUpdate(first, { add: [{ ...heading, text: "The water cycle, again" }] });
    expect(drawTimes(replaced).p).toBeLessThanOrEqual(before);
  });
});
