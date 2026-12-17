import { describe, expect, it } from "vitest";
import { insight, lensImage, refractAngle, report, result, SPECTRUM, throughPrism } from "./explore";

describe("the science of the explorers", () => {
  it("bends light by Snell's law, and lets none out past the critical angle", () => {
    expect(refractAngle(0, 1, 1.5)).toBe(0);
    expect(refractAngle(30, 1, 1.5)).toBeCloseTo(19.47, 2);
    expect(refractAngle(60, 1.5, 1)).toBeNull();
  });

  it("turns violet more than red through the prism, at every angle the slider gives", () => {
    for (let i = 40; i <= 75; i += 5) {
      const red = throughPrism(i, SPECTRUM[0].n);
      const violet = throughPrism(i, SPECTRUM[6].n);
      expect(red).not.toBeNull();
      expect(violet).not.toBeNull();
      expect(violet!.deviation).toBeGreaterThan(red!.deviation);
    }
  });

  it("finds the image of a convex lens for each place of the object, as in the textbook's table", () => {
    expect(lensImage(30, 10)).toMatchObject({ v: 15, m: -0.5, real: true, object: "beyond 2F₁", image: "between F₂ and 2F₂", size: "smaller than the object" });
    expect(lensImage(20, 10)).toMatchObject({ v: 20, real: true, object: "at 2F₁", image: "at 2F₂", size: "the same size as the object" });
    expect(lensImage(15, 10)).toMatchObject({ v: 30, real: true, object: "between F₁ and 2F₁", image: "beyond 2F₂", size: "enlarged" });
    expect(lensImage(10, 10)).toMatchObject({ atInfinity: true, object: "at F₁", image: "at infinity, very far away" });
    const glass = lensImage(5, 10);
    expect(glass).toMatchObject({ v: -10, m: 2, real: false, upright: true, object: "between F₁ and the lens" });
  });
});

describe("what the board says", () => {
  it("works out the answer with its working", () => {
    expect(result("force", { force: 20, mass: 10 })).toEqual({ label: "Acceleration", value: "2 m/s²", working: "a = F ÷ m = 20 N ÷ 10 kg" });
    expect(result("ohm", { voltage: 6, resistance: 3 }).value).toBe("2 A");
    expect(result("lens", { distance: 30, focal: 10 }).value).toBe("v = +15 cm");
    expect(result("lens", { distance: 5, focal: 10 }).value).toBe("v = −10 cm");
  });

  it("says what a change did, in plain words", () => {
    expect(insight("force", { force: 20, mass: 10 }, { force: 20, mass: 20 })).toBe(
      "With the same push, the mass doubled, so the acceleration halved (2 → 1 m/s²). A heavier trolley speeds up more slowly.",
    );
    expect(insight("force", { force: 20, mass: 10 }, { force: 40, mass: 10 })).toContain("the force doubled, so the acceleration doubled too (2 → 4 m/s²)");
    expect(insight("force", { force: 20, mass: 10 }, { force: 40, mass: 20 })).toContain("the acceleration stayed 2 m/s²");
    expect(insight("force", null, { force: 0, mass: 10 })).toContain("No push, no acceleration");
    expect(insight("ohm", { voltage: 6, resistance: 3 }, { voltage: 6, resistance: 6 })).toContain("the current halved (2 → 1 A), and the bulb glows dimmer");
    // A change that is not a simple number of times is said by its values.
    expect(insight("ohm", { voltage: 12, resistance: 3 }, { voltage: 4.5, resistance: 3 })).toContain(
      "the voltage went down from 12 to 4.5 V, so the current went down by the same factor (4 → 1.5 A), and the bulb glows dimmer",
    );
    expect(insight("force", { force: 20, mass: 10 }, { force: 20, mass: 15 })).toContain(
      "the mass went up from 10 to 15 kg, so the acceleration went down by the same factor (2 → 1.33 m/s²). A heavier trolley",
    );
    expect(insight("refraction", { angle: 40, material: 1 }, { angle: 40, material: 2 })).toContain("Diamond is optically denser than glass");
    expect(insight("prism", null, { angle: 50, light: 1 })).toContain("does not split");
    expect(insight("lens", { distance: 30, focal: 10 }, { distance: 15, focal: 10 })).toContain("moved the image further away and made it bigger");
    expect(insight("lens", null, { distance: 5, focal: 10 })).toContain("magnifying glass");
  });

  it("tells the tutor what the student changed, and says nothing when nothing did", () => {
    const note = report("force", { force: 20, mass: 10 }, { force: 20, mass: 20 })!;
    expect(note).toContain('the student moved the "Push a trolley" explorer themselves: mass of the trolley 10 kg → 20 kg (push (force) still 20 N)');
    expect(note).toContain("Acceleration is now 1 m/s²; it was 2 m/s²");
    expect(note.startsWith("(") && note.endsWith(")")).toBe(true);
    expect(report("force", { force: 20, mass: 10 }, { force: 20, mass: 10 })).toBeNull();
  });
});
