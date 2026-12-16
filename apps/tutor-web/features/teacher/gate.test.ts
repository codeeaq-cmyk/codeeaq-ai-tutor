import { describe, expect, it } from "vitest";
import type { BoardBlock } from "@codeeaq/shared-types";
import type { Heard, SpeechFeed } from "@/features/voice/spoken";
import { cuesOf, findCue, partOf, rankOf, sameWord, stemsOf } from "./cues";
import { MAX_WAIT_MS, SpeechGate, STEP_MS } from "./gate";

const flow: BoardBlock = {
  kind: "flow",
  id: "f",
  steps: [
    { label: "Sun heats the sea", picture: "☀️", then: "evaporates" },
    { label: "Water vapour rises" },
    { label: "Clouds form", then: "rain" },
  ],
  loop: true,
  caption: "The water cycle",
};

describe("the pieces of a diagram", () => {
  it("puts each step of a flow with the arrow that leads to it", () => {
    expect(partOf(flow, "box0")).toBe(0);
    expect(partOf(flow, "s0pic")).toBe(0);
    expect(partOf(flow, "arrow0")).toBe(1);
    expect(partOf(flow, "then0")).toBe(1);
    expect(partOf(flow, "s1name")).toBe(1);
    expect(partOf(flow, "box2")).toBe(2);
    expect(partOf(flow, "back")).toBe(2);
    expect(partOf(flow, "caption")).toBeNull();
    expect(rankOf(flow, "caption")).toBe(Number.POSITIVE_INFINITY);
  });

  it("puts a chart's arrows with the box they lead to, and a labelled picture's centre first", () => {
    const chart: BoardBlock = {
      kind: "chart",
      id: "c",
      title: "Matter",
      nodes: [
        { id: "m", text: "Matter" },
        { id: "p", text: "Pure substances" },
      ],
      links: [{ from: "m", to: "p", label: "one kind" }],
    };
    expect(partOf(chart, "nodem")).toBe(0);
    expect(partOf(chart, "n:p:name")).toBe(1);
    expect(partOf(chart, "link:m>p")).toBe(1);
    expect(partOf(chart, "linklabel:m>p")).toBe(1);
    expect(rankOf(chart, "title")).toBe(-1);
    expect(cuesOf(chart, 1)).toEqual(["pure", "substances", "kind"]);
    const labelled: BoardBlock = { kind: "labelled", id: "l", title: "Leaf", labels: [{ text: "Sunlight", side: "left", arrow: "in" }] };
    expect(partOf(labelled, "ring")).toBe(0);
    expect(partOf(labelled, "cname")).toBe(0);
    expect(partOf(labelled, "label0")).toBe(1);
    expect(partOf(labelled, "arrow0")).toBe(1);
  });

  it("names a piece by its own words and what is written on the arrow to it", () => {
    expect(cuesOf(flow, 1)).toEqual(["water", "vapour", "rises", "evaporates"]);
    expect(stemsOf(["The ==flow== of $I$ and 22 things"])).toEqual(["flow"]);
  });

  it("hears another form of a word", () => {
    expect(sameWord("evaporation", "evaporates")).toBe(true);
    expect(sameWord("clouds", "cloud")).toBe(true);
    expect(sameWord("rise", "rises")).toBe(true);
    expect(sameWord("sun", "sun")).toBe(true);
    expect(sameWord("sunday", "sun")).toBe(false);
    expect(sameWord("water", "watt")).toBe(false);
  });

  it("finds a piece's words only after the place it is told to look from", () => {
    const text = "The water heats up. Then the water vapour rises.";
    const first = findCue(text, 0, ["vapour"]);
    expect(text.slice(0, first)).toBe("The water heats up. Then the water vapour");
    expect(findCue(text, first, ["vapour"])).toBe(-1);
    expect(findCue(text, 0, [])).toBe(-1);
  });
});

/** A feed whose speech the test sets. */
function feedOf(start: Partial<Heard> = {}) {
  let now: Heard = { turn: 0, text: "", playing: false, toolTurn: 1, ...start };
  const feed: SpeechFeed = { get: () => now, subscribe: () => () => {} };
  return { feed, say: (next: Partial<Heard>) => (now = { ...now, ...next }) };
}

describe("SpeechGate", () => {
  it("draws the first piece at once and each later one when the tutor names it", () => {
    const { feed, say } = feedOf();
    const gate = new SpeechGate(feed);
    gate.open("f@1", 0);
    const cues = cuesOf(flow, 1);
    expect(gate.step("f@1", 0, cuesOf(flow, 0), feed.get(), 100, 100)).toBe(true);
    // Before the turn's speech starts, nothing more.
    expect(gate.step("f@1", 1, cues, feed.get(), 100, 200)).toBe(false);
    say({ turn: 1, text: "Here the sun heats the sea.", playing: true });
    expect(gate.step("f@1", 1, cues, feed.get(), 100, 300)).toBe(false);
    say({ text: "Here the sun heats the sea. The water evaporates," });
    expect(gate.step("f@1", 1, cues, feed.get(), 100, 400)).toBe(true);
    // The next piece's words must come after that.
    expect(gate.step("f@1", 2, cuesOf(flow, 2), feed.get(), 100, 100)).toBe(false);
    say({ text: "Here the sun heats the sea. The water evaporates, and rises to form clouds." });
    expect(gate.step("f@1", 2, cuesOf(flow, 2), feed.get(), 100, 200)).toBe(true);
  });

  it("does not take words said before the board changed for the tutor coming to a piece", () => {
    const { feed, say } = feedOf({ turn: 1, text: "Clouds are made of tiny drops.", playing: true, toolTurn: 2 });
    const gate = new SpeechGate(feed);
    gate.open("f@2", 0);
    expect(gate.step("f@2", 2, cuesOf(flow, 2), feed.get(), 100, 100)).toBe(false);
    say({ turn: 2, text: "Now look at the clouds." });
    expect(gate.step("f@2", 2, cuesOf(flow, 2), feed.get(), 100, 200)).toBe(true);
  });

  it("brings a piece the tutor never names after a while of talking, and the rest when they stop", () => {
    const { feed, say } = feedOf({ turn: 1, text: "Something else entirely.", playing: true });
    const gate = new SpeechGate(feed);
    gate.open("f@1", 0);
    expect(gate.step("f@1", 1, ["vapour"], feed.get(), STEP_MS - 100, STEP_MS - 100)).toBe(false);
    expect(gate.step("f@1", 1, ["vapour"], feed.get(), 200, STEP_MS + 100)).toBe(true);
    expect(gate.step("f@1", 2, ["clouds"], feed.get(), 100, 100)).toBe(false);
    say({ playing: false });
    expect(gate.step("f@1", 2, ["clouds"], feed.get(), 100, 200)).toBe(true);
    expect(gate.step("f@1", 3, [], feed.get(), 0, 0)).toBe(true);
  });

  it("never holds a piece back for ever, and holds nothing back without a voice", () => {
    const { feed } = feedOf();
    const gate = new SpeechGate(feed);
    gate.open("f@1", 0);
    expect(gate.step("f@1", 1, ["vapour"], feed.get(), 100, MAX_WAIT_MS)).toBe(true);
    const silent = new SpeechGate(null);
    expect(silent.on).toBe(false);
    expect(silent.readiness("f@1", 5, [], () => false)()).toBe(true);
  });

  it("is asked again and again whether a piece is ready, and waits while the lesson is paused", () => {
    const { feed, say } = feedOf();
    const gate = new SpeechGate(feed);
    gate.start();
    gate.open("f@1", 0);
    let paused = false;
    const ready = gate.readiness("f@1", 1, ["vapour"], () => paused);
    expect(ready()).toBe(false);
    say({ turn: 1, text: "The water vapour rises.", playing: true });
    paused = true;
    expect(ready()).toBe(false);
    paused = false;
    expect(ready()).toBe(true);
    // Once ready, it stays so.
    say({ text: "" });
    expect(ready()).toBe(true);
  });
});
