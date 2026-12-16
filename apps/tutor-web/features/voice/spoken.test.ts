import { describe, expect, it } from "vitest";
import { HeardFeed, SpeechClock } from "./spoken";

describe("SpeechClock", () => {
  // Speech arrives in two pieces of two seconds each, queued to play from 10s on playback time.
  function turn() {
    const clock = new SpeechClock();
    clock.begin();
    clock.queued(10, 2, 0, 2);
    clock.said("This is the battery.", 2);
    clock.queued(12, 2, 2, 4);
    clock.said("This is the battery. And here is the bulb.", 4);
    return clock;
  }

  it("gives the words the student has heard by now, not those that have only arrived", () => {
    const clock = turn();
    expect(clock.heardAt(9)).toBe("");
    expect(clock.heardAt(11)).toBe("");
    expect(clock.heardAt(12)).toBe("This is the battery.");
    expect(clock.heardAt(13)).toBe("This is the battery.");
    expect(clock.heardAt(14.5)).toBe("This is the battery. And here is the bulb.");
  });

  it("counts turns, and puts a board change with the speech that follows it", () => {
    const clock = new SpeechClock();
    expect(clock.turn).toBe(0);
    clock.toolCall(true);
    expect(clock.toolTurn).toBe(1);
    clock.begin();
    expect(clock.turn).toBe(1);
    // A call once this turn's speech has begun goes with this turn.
    clock.toolCall(false);
    expect(clock.toolTurn).toBe(1);
    clock.toolCall(true);
    expect(clock.toolTurn).toBe(2);
  });

  it("never hears what was cut or stopped", () => {
    const cut = turn();
    cut.cut(2);
    expect(cut.heardAt(20)).toBe("This is the battery.");
    const stopped = turn();
    stopped.stop(11);
    expect(stopped.secondsAt(20)).toBeCloseTo(1);
    expect(stopped.heardAt(20)).toBe("");
  });

  it("starts each turn afresh", () => {
    const clock = turn();
    clock.begin();
    expect(clock.heardAt(20)).toBe("");
  });
});

describe("HeardFeed", () => {
  it("tells its listeners only of a change", () => {
    const feed = new HeardFeed();
    let calls = 0;
    const stop = feed.subscribe(() => calls++);
    const heard = { turn: 1, text: "Hello", playing: true, toolTurn: 1 };
    feed.set(heard);
    feed.set({ ...heard });
    expect(calls).toBe(1);
    expect(feed.get()).toEqual(heard);
    stop();
    feed.set({ ...heard, text: "Hello there" });
    expect(calls).toBe(1);
  });
});
