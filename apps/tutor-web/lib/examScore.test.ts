import { describe, expect, it } from "vitest";
import type { Question } from "@codeeaq/shared-types";
import {
  autoMarks,
  clock,
  isAnswered,
  paperQuestions,
  paperToMark,
  scoreAttempt,
  selfMarks,
  typedToMark,
  verdict,
  wordCount,
  type ExamAttempt,
} from "./examScore";

const mcq = (id: string, topic: string): Question => ({
  id,
  kind: "mcq",
  marks: 1,
  question: `${id}?`,
  options: ["a", "b", "c", "d"],
  correct: 2,
  answer: "Because.",
  scheme: [{ text: "Right option", marks: 1 }],
  topic,
});

const written = (id: string, topic: string): Question => ({
  id,
  kind: "three",
  marks: 3,
  question: `${id}?`,
  answer: "Model answer.",
  scheme: [
    { text: "Formula", marks: 1 },
    { text: "Working and answer", marks: 2 },
  ],
  topic,
});

function attempt(extra: Partial<ExamAttempt> = {}): ExamAttempt {
  return {
    id: "x",
    size: "quick",
    minutes: 20,
    sections: [
      { kind: "mcq", questions: [mcq("m1", "Current"), mcq("m2", "Ohm")] },
      { kind: "three", questions: [written("w1", "Ohm"), written("w2", "Current"), written("w3", "Power")] },
    ],
    createdAt: 0,
    elapsedMs: 0,
    responses: {},
    flagged: [],
    at: 0,
    marks: {},
    ...extra,
  };
}

describe("a paper", () => {
  it("numbers its questions through every section", () => {
    expect(paperQuestions(attempt()).map((p) => [p.q.id, p.section, p.number])).toEqual([
      ["m1", 0, 1],
      ["m2", 0, 2],
      ["w1", 1, 3],
      ["w2", 1, 4],
      ["w3", 1, 5],
    ]);
  });

  it("counts an answer written on paper as answered, and blank text as not", () => {
    const q = written("w", "t");
    expect(isAnswered(q, { onPaper: true })).toBe(true);
    expect(isAnswered(q, { text: "  " })).toBe(false);
    expect(isAnswered(mcq("m", "t"), { choice: 0 })).toBe(true);
  });
});

describe("marking a paper", () => {
  const handedIn = attempt({
    responses: { m1: { choice: 2 }, m2: { choice: 0 }, w1: { text: "V = IR, so 2 ohms" }, w2: { onPaper: true } },
  });

  it("marks multiple choice and blank answers as soon as it is handed in", () => {
    const marks = autoMarks(handedIn);
    expect(marks.m1.awarded).toBe(1);
    expect(marks.m2.awarded).toBe(0);
    expect(marks.w3).toMatchObject({ awarded: 0, by: "auto" });
    expect(marks.w1).toBeUndefined();
    expect(marks.w2).toBeUndefined();
  });

  it("sends typed answers to the examiner and leaves answers on paper to the student", () => {
    const marked = { ...handedIn, marks: autoMarks(handedIn) };
    expect(typedToMark(marked).map((q) => q.id)).toEqual(["w1"]);
    expect(paperToMark(marked).map((q) => q.id)).toEqual(["w2"]);
  });

  it("gives the marks of the scheme points ticked", () => {
    expect(selfMarks(written("w", "t"), [1])).toBe(2);
    expect(selfMarks(written("w", "t"), [0, 1])).toBe(3);
  });

  it("scores what is marked and counts what is still waiting", () => {
    const marked = { ...handedIn, marks: { ...autoMarks(handedIn), w1: { awarded: 2.5, met: [0, 1], by: "examiner" as const } } };
    const score = scoreAttempt(marked);
    expect(score).toMatchObject({ awarded: 3.5, marked: 8, total: 11, pending: 1 });
    expect(score.bySection.map((s) => [s.kind, s.awarded, s.marked, s.total])).toEqual([
      ["mcq", 1, 2, 2],
      ["three", 2.5, 6, 9],
    ]);
    expect(score.byTopic.map((t) => [t.topic, t.awarded, t.marked, t.total])).toEqual([
      ["Current", 1, 1, 4],
      ["Ohm", 2.5, 4, 4],
      ["Power", 0, 3, 3],
    ]);
  });
});

describe("words and time", () => {
  it("shows minutes and seconds, and hours when there are any", () => {
    expect(clock(65_000)).toBe("01:05");
    expect(clock(3_725_000)).toBe("1:02:05");
    expect(clock(-5)).toBe("00:00");
  });

  it("counts words", () => {
    expect(wordCount("  Ohm's law  states that\nV = IR ")).toBe(7);
    expect(wordCount(undefined)).toBe(0);
  });

  it("finds a word for every score", () => {
    expect(verdict(1).title).toBe("Outstanding!");
    expect(verdict(0).title).toBe("Keep going");
  });
});
