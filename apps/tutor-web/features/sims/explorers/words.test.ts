import { describe, expect, it } from "vitest";
import type { ExplorerBlock } from "@codeeaq/shared-types";
import { explorerLayout } from "./layout";
import { roleInk } from "./SentenceExplorer";
import {
  crossings,
  features,
  formulaInsight,
  formulaReport,
  formulaResult,
  orderReport,
  orderResult,
  sentenceChange,
  shuffled,
  sortReport,
  sortResult,
  turning,
  valuesOf,
  withUnit,
} from "./words";

type Of<K extends ExplorerBlock["kind"]> = Extract<ExplorerBlock, { kind: K }>;

const interest: Of<"formula_explorer"> = {
  kind: "formula_explorer",
  id: "si",
  title: "Simple interest",
  formula: "SI = P*R*T/100",
  unit: "₹",
  vars: [
    { key: "P", label: "Principal", unit: "₹", min: 1000, max: 20000, step: 500, value: 5000 },
    { key: "R", label: "Rate", unit: "%", min: 1, max: 20, step: 1, value: 10 },
    { key: "T", label: "Time", unit: "years", min: 1, max: 10, step: 1, value: 2 },
  ],
};

const speed: Of<"formula_explorer"> = {
  kind: "formula_explorer",
  id: "speed",
  formula: "t = d/v",
  unit: "h",
  vars: [
    { key: "d", label: "Distance", unit: "km", min: 10, max: 500, step: 10, value: 120 },
    { key: "v", label: "Speed", unit: "km/h", min: 10, max: 120, step: 10, value: 40 },
  ],
};

const area: Of<"formula_explorer"> = {
  kind: "formula_explorer",
  id: "circle",
  formula: "A = pi*r^2",
  vars: [{ key: "r", label: "Radius", unit: "cm", min: 1, max: 10, step: 1, value: 2 }],
};

describe("formula explorers", () => {
  // Numbers are grouped only from 10,000 up, as in Indian textbooks (1000, 10,000, 1,00,000).
  it("works out the answer and writes its working with the numbers put in", () => {
    const r = formulaResult(interest, valuesOf(interest.vars));
    expect(r.value).toBe(1000);
    expect(r.text).toBe("₹1000");
    expect(r.working).toBe("SI = 5000 × 10 × 2 ÷ 100 = ₹1000");
  });

  it("puts units where a reader expects them", () => {
    expect(withUnit(5, "%")).toBe("5%");
    expect(withUnit(250, "₹")).toBe("₹250");
    expect(withUnit(3, "km")).toBe("3 km");
  });

  it("says how the answer followed the one slider that moved", () => {
    const before = valuesOf(interest.vars);
    expect(formulaInsight(interest, before, { ...before, T: 4 })).toContain("SI doubled too");
    const goes = valuesOf(speed.vars);
    expect(formulaInsight(speed, goes, { ...goes, v: 80 })).toContain("t halved");
    expect(formulaInsight(speed, goes, { ...goes, v: 80 })).toContain("comes down in the same proportion");
    const r = valuesOf(area.vars);
    expect(formulaInsight(area, r, { r: 4 })).toContain("became 4 times as big");
    expect(formulaInsight(area, r, { r: 4 })).toContain("follows the square of r");
  });

  it("tells the tutor what the student set, and what stayed the same", () => {
    const before = valuesOf(interest.vars);
    const note = formulaReport(interest, before, { ...before, R: 5 });
    expect(note).toContain("Rate (R) 10% → 5%");
    expect(note).toContain("Principal still ₹5000");
    expect(note).toContain("SI is now ₹500; it was ₹1000");
    expect(formulaReport(interest, before, before)).toBeNull();
  });
});

describe("graph explorers", () => {
  const quadratic: Of<"graph_explorer"> = {
    kind: "graph_explorer",
    id: "q",
    formulas: ["y = x^2 + b*x + c"],
    vars: [
      { key: "b", label: "b", min: -5, max: 5, step: 1, value: -3 },
      { key: "c", label: "c", min: -5, max: 5, step: 1, value: 2 },
    ],
    xMin: -2,
    xMax: 5,
    yMin: -3,
    yMax: 10,
  };

  it("finds where a curve crosses the x-axis, and where it turns", () => {
    const f = (x: number) => x * x - 3 * x + 2;
    expect(crossings(f, -2, 5)).toEqual([1, 2]);
    expect(turning(f, -2, 5)).toEqual({ x: 1.5, y: -0.25, low: true });
    expect(turning((x) => 2 * x + 1, -2, 5)).toBeNull();
  });

  it("names the curve with its numbers put in, and what it does", () => {
    const said = features(quadratic, valuesOf(quadratic.vars));
    expect(said).toContain("y = x² − 3x + 2");
    expect(said).toContain("crosses the x-axis at x = 1 and x = 2");
    expect(said).toContain("meets the y-axis at y = 2");
    expect(said).toContain("is lowest at (1.5, −0.25)");
  });
});

describe("sentences", () => {
  const voice: Of<"sentence"> = {
    kind: "sentence",
    id: "s",
    forms: [
      {
        label: "Active",
        words: [
          { text: "Ravi", role: "subject" },
          { text: "wrote", role: "verb" },
          { text: "the", role: "article" },
          { text: "letter", role: "object" },
        ],
      },
      {
        label: "Passive",
        words: [
          { text: "The", role: "article" },
          { text: "letter", role: "subject" },
          { text: "was", role: "helping verb" },
          { text: "written", role: "verb" },
          { text: "by", role: "preposition" },
          { text: "Ravi", role: "object" },
        ],
      },
    ],
  };

  it("says which words changed their job, came in or went out", () => {
    const said = sentenceChange(voice, 0, 1);
    expect(said).toContain('"letter" was the object and is now the subject');
    expect(said).toContain('"was", "written" and "by" come in');
    expect(said).toContain('"wrote" goes out');
  });

  it("colours a word by its job, an adverb not as a verb", () => {
    expect(roleInk("adverb")).toBe("var(--ink-amber)");
    expect(roleInk("verb")).toBe("var(--ink-red)");
    expect(roleInk("helping verb")).toBe("var(--ink-orange)");
    expect(roleInk("क्रिया विशेषण")).toBe("var(--ink-amber)");
  });
});

describe("activities", () => {
  const diets: Of<"sort"> = {
    kind: "sort",
    id: "diet",
    text: "Sort the animals by what they eat",
    groups: [
      { name: "Herbivore", items: ["Cow", "Deer"] },
      { name: "Carnivore", items: ["Tiger", "Lion"] },
    ],
  };

  it("marks a sort and tells the tutor what went where", () => {
    const placed = { Cow: 0, Deer: 1, Tiger: 1, Lion: 1 };
    expect(sortResult(diets, placed)).toEqual({ right: 3, total: 4, wrong: [{ item: "Deer", put: "Carnivore", belongs: "Herbivore" }] });
    const note = sortReport(diets, placed);
    expect(note).toContain("3 of 4 in the right group");
    expect(note).toContain('"Deer" put in Carnivore, but it belongs in Herbivore');
    expect(note).toContain("call record_answer");
  });

  const digestion: Of<"order"> = { kind: "order", id: "d", items: ["Mouth", "Food pipe", "Stomach", "Small intestine"] };

  it("marks an order and gives the tutor both orders", () => {
    const theirs = ["Mouth", "Stomach", "Food pipe", "Small intestine"];
    expect(orderResult(digestion, theirs)).toEqual({ right: 2, total: 4, firstWrong: 1 });
    expect(orderReport(digestion, theirs)).toContain("The right order: Mouth, Food pipe, Stomach, Small intestine");
  });

  it("mixes the steps the same way each time, and never leaves them in order", () => {
    const a = shuffled(digestion.items, "d");
    expect(a).toEqual(shuffled(digestion.items, "d"));
    expect([...a].sort()).toEqual([...digestion.items].sort());
    for (const seed of ["a", "b", "c", "d", "e", "f", "g", "h"]) expect(shuffled(["1", "2"], seed)).toEqual(["2", "1"]);
  });
});

describe("explorer layout", () => {
  it("fits the page, and is taller on a phone than on a laptop", () => {
    const wide = explorerLayout(interest, 1000);
    const narrow = explorerLayout(interest, 360);
    expect(wide.w).toBeLessThanOrEqual(880);
    expect(narrow.w).toBeLessThanOrEqual(360);
    expect(narrow.wide).toBe(false);
    expect(narrow.h).toBeGreaterThan(wide.h);
    expect(Object.values(wide.parts).every((h) => h > 0)).toBe(true);
  });
});
