import { describe, expect, it } from "vitest";
import { piecesOf, plainText, wordsOf } from "./rich";

describe("board text", () => {
  it("keeps the ==marked== words, with the highlighter marks taken off", () => {
    expect(plainText("Current is the ==flow of charge==.")).toBe("Current is the flow of charge.");
    const marked = piecesOf("Current is the ==flow of charge==.").filter((p) => p.mark !== undefined && p.kind === "word");
    expect(marked.map((p) => p.text)).toEqual(["flow", "of", "charge"]);
  });

  it("writes maths in plain characters, as a teacher would", () => {
    const line = plainText("So $I = \\frac{Q}{t}$ here");
    expect(line).toContain("I = Q/t");
    expect(line).not.toContain("\\frac");
    expect(line).not.toContain("$");
  });

  it("gives each piece the words it shows", () => {
    expect(piecesOf("one $x^2$").map(wordsOf)).toEqual(["one", " ", "x²"]);
  });
});
