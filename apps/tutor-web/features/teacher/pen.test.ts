import { describe, expect, it } from "vitest";
import { MarkStore } from "./marks";
import { Pen } from "./pen";

const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

describe("Pen", () => {
  it("lets other writing go ahead of a piece of a drawing that is waiting, but keeps a drawing's pieces in order", async () => {
    const pen = new Pen(new MarkStore());
    const done: string[] = [];
    const job = (name: string) => async () => void done.push(name);
    let reached = false;
    pen.enqueue(10, job("heading"));
    pen.enqueue(10, job("step 1"), { lane: "flow" });
    pen.enqueue(10, job("step 2"), { lane: "flow", ready: () => reached });
    pen.enqueue(10, job("step 3"), { lane: "flow", ready: () => true });
    pen.enqueue(10, job("notes"));
    pen.start();
    await settle(20);
    // Step 3 is ready, but waits for step 2; the notes do not.
    expect(done).toEqual(["heading", "step 1", "notes"]);
    expect(pen.drawing).toBe(true);
    reached = true;
    await settle(250);
    expect(done).toEqual(["heading", "step 1", "notes", "step 2", "step 3"]);
    expect(pen.drawing).toBe(false);
    pen.dispose();
  });
});
