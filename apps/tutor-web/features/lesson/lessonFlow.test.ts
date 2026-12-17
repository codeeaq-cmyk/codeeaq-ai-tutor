import { describe, expect, it } from "vitest";
import { emptyModuleProgress, markMissed, type BoardState, type ModulePlan, type ModuleProgress } from "@codeeaq/shared-types";
import {
  askedOnBoard,
  BOARD_BEHIND,
  CARRY_ON,
  carryOnLimit,
  carryOnPrompt,
  endsOnQuestion,
  carryOverNote,
  checkIn,
  Evidence,
  goalInHand,
  handoverPrompt,
  howLong,
  openingFor,
  quizReport,
  quizResultPrompt,
  revisionOpening,
  startingMode,
  welcomeBack,
  untaughtGoals,
  SAY_THIS_STEP,
  fittingSims,
  withoutStraySims,
  withoutEarlyActivities,
} from "./lessonFlow";

const plan: ModulePlan = { id: "m", title: "Ohm's law", goals: ["State the law", "Calculate resistance"] };
const fresh = emptyModuleProgress(2);

describe("startingMode", () => {
  it("starts with the explanation for a new, half-explained or completed module", () => {
    expect(startingMode(undefined)).toBe("explain");
    expect(startingMode(fresh)).toBe("explain");
    expect(startingMode({ ...fresh, goals: ["learning", "todo"] })).toBe("explain");
    expect(startingMode({ ...fresh, explained: true, learned: true })).toBe("explain");
  });

  it("goes straight to practice only when the explanation was finished but the module was not", () => {
    expect(startingMode({ ...fresh, explained: true, goals: ["understood", "learning"] })).toBe("practice");
  });
});

describe("openingFor", () => {
  it("opens a new module with the explanation, and no question in the opening turn", () => {
    const opening = openingFor(plan, undefined);
    expect(opening).toContain("Start with part 1, explaining");
    expect(opening).toContain("Do not ask them anything in this opening turn");
  });

  it("resumes a half-explained module where the explanation stopped", () => {
    const opening = openingFor(plan, { ...fresh, goals: ["learning", "todo"] });
    expect(opening).toContain("You had not finished explaining it");
    expect(opening).toContain("1. State the law — learning; 2. Calculate resistance — todo");
    expect(opening).toContain("Do not ask them anything in this turn");
    // The welcome back replaces the opening greeting: without this she gives both.
    expect(opening).toContain("this takes the place of your opening greeting: greet them only this once");
  });

  it("resumes practice when the explanation was already finished", () => {
    const opening = openingFor(plan, { ...fresh, explained: true, goals: ["understood", "learning"] });
    expect(opening).toContain("you are in part 2, practising");
    expect(opening).toContain("first goal that is not understood");
  });

  it("goes straight to practice when the student chooses it, even on a new module", () => {
    const opening = openingFor(plan, undefined, Date.now(), "practice");
    expect(opening).toContain("The student just opened this module and has asked to go straight to practice");
    expect(opening).toContain("Begin by calling start_practice");
    const back = openingFor(plan, { ...fresh, goals: ["learning", "todo"] }, Date.now(), "practice");
    expect(back).toContain("The student is back at this module and has asked to go straight to practice");
    expect(back).toContain("1. State the law — learning; 2. Calculate resistance — todo");
  });

  it("explains again when the student chooses it, though they had reached practice", () => {
    const opening = openingFor(plan, { ...fresh, explained: true, goals: ["understood", "learning"] }, Date.now(), "explain");
    expect(opening).toContain("has asked to hear the explanation again before practising");
    expect(opening).toContain("Start with part 1, explaining");
    expect(opening).toContain("without asking them anything until practice");
  });

  it("opens as usual when the part chosen is the one already reached", () => {
    const reached: ModuleProgress = { ...fresh, explained: true, goals: ["understood", "learning"] };
    expect(openingFor(plan, reached, 5, "practice")).toBe(openingFor(plan, reached, 5));
    expect(openingFor(plan, undefined, 5, "explain")).toBe(openingFor(plan, undefined, 5));
  });

  it("explains again, briefly, on a revisit", () => {
    const opening = openingFor(plan, { ...fresh, explained: true, learned: true, attempts: [{ score: 4, total: 5, at: 1 }] });
    expect(opening).toContain("revisiting this module");
    expect(opening).toContain("best quiz score so far is 4 of 5");
    expect(opening).toContain("Explain the module once more, briefly");
  });
});

describe("weak spots", () => {
  const NOW = 1_000_000_000_000;
  const done = { ...fresh, explained: true, learned: true };

  it("tells Ceeq what the student got wrong before when they repeat a lesson", () => {
    const opening = openingFor(plan, markMissed(done, 1, "divided I by V", NOW), NOW);
    expect(opening).toContain("They got these wrong before: goal 2 (divided I by V).");
    expect(opening).toContain("Take extra care over them");
  });

  it("says nothing about weak spots when there are none", () => {
    expect(openingFor(plan, done, NOW)).not.toContain("wrong before");
    expect(openingFor(plan, undefined, NOW)).not.toContain("wrong before");
  });

  it("starts a revision at the top of the list, or where a dropped connection left it", () => {
    expect(revisionOpening()).toContain("start the first topic on your revision list");
    const resumed = revisionOpening([2, 3]);
    expect(resumed).toContain("Already dealt with: goal 2, goal 3.");
    expect(resumed).toContain("carry on with the next topic");
  });

  it("takes an answer with no goal to be about the first goal not yet settled", () => {
    expect(goalInHand([0, 1, 2], new Set())).toBe(0);
    expect(goalInHand([0, 1, 2], new Set([0]))).toBe(1);
    expect(goalInHand([2, 0], new Set([2]))).toBe(0);
    expect(goalInHand([0, 1], new Set([0, 1]))).toBe(1);
  });
});

describe("a replaced connection", () => {
  const halfway: ModuleProgress = { ...fresh, goals: ["learning", "todo"] };

  it("tells her where the explanation stands and to wait until asked to carry on", () => {
    const note = carryOverNote(plan, halfway, { at: "explain" }, true);
    expect(note).toContain("Do not greet the student again and do not mention the break.");
    expect(note).toContain("1. State the law — learning; 2. Calculate resistance — todo");
    expect(note).toContain("You are in part 1, explaining");
    expect(note).toContain("The last thing you said to the student follows this note.");
    expect(note).toContain("Say nothing more until you are asked to carry on.");
  });

  it("has her wait for the answer to a question she had asked while explaining", () => {
    const note = carryOverNote(plan, halfway, { at: "explain", asking: true }, true);
    expect(note).toContain("You had just asked the student a question, and are waiting for their answer");
    expect(note).not.toContain("Say nothing more until you are asked to carry on.");
    expect(handoverPrompt({ at: "explain", asking: true }, "Meera")).toContain("ask again, in your own words, the question that was waiting");
  });

  it("tells a tutor connected afresh how the student has answered so far", () => {
    const note = carryOverNote(plan, halfway, { at: "explain" }, true, undefined, [
      { goal: 0, correct: true },
      { goal: 1, correct: false, mistake: "mixed up volts and amps" },
    ]);
    expect(note).toContain("How the student answered your questions so far: goal 1: right; goal 2: not yet (mixed up volts and amps).");
    expect(carryOverNote(plan, halfway, { at: "explain" }, true)).not.toContain("How the student answered");
  });

  it("has her wait for the answer to the practice question she had asked", () => {
    const note = carryOverNote(plan, { ...halfway, explained: true }, { at: "practice" }, true);
    expect(note).toContain("You are in part 2, practising");
    expect(note).toContain("Wait for their answer to it and judge it as usual.");
  });

  it("hands the lesson to a new tutor with what the last one said, and has the question asked again", () => {
    const note = carryOverNote(plan, { ...halfway, explained: true }, { at: "practice" }, true, { from: "Ceeq", to: "Meera", lastWords: "What is the unit of resistance?" });
    expect(note).toContain("The student has just switched tutors: Ceeq was teaching them until now, and from now on you, Meera, are. Introduce yourself before anything else");
    expect(note).toContain('The last thing Ceeq said to the student was: "What is the unit of resistance?"');
    expect(note).not.toContain("Do not greet the student again");
    expect(note).not.toContain("Wait for their answer");
    expect(handoverPrompt({ at: "practice" }, "Meera")).toContain("ask it again in your own words");
    expect(handoverPrompt({ at: "explain" }, "Meera")).toMatch(/^\(Before anything else, say to the student: "Hi, I'm Meera! I'll be teaching you from here\." Then carry on explaining/);
    expect(handoverPrompt({ at: "quiz", report: null }, "Meera")).toContain("stay silent until you are told the result");
  });

  it("carries a revision on down its list", () => {
    const note = carryOverNote(plan, halfway, { at: "revision", revised: [2], over: false }, true);
    expect(note).toContain("The student is revising this module with you. Already dealt with: goal 2.");
    expect(note).toContain("then carry on down your revision list");
    expect(note).not.toContain("Goal status");
  });

  it("does not have her wait for an answer when she had not yet asked anything", () => {
    const note = carryOverNote(plan, halfway, { at: "revision", revised: [], over: false }, false);
    expect(note).toContain("You have not said anything to the student yet.");
    expect(note).not.toContain("Wait for their answer");
  });

  it("keeps her quiet while the student takes the quiz", () => {
    const note = carryOverNote(plan, halfway, { at: "quiz", report: null }, true);
    expect(note).toContain("the student is taking the quiz on their screen");
    expect(note).toContain("Stay silent until you are told the result.");
    expect(note).not.toContain("Wait for their answer");
  });

  it("tells her how the quiz went once the student has finished it", () => {
    const report = quizReport(4, 5, ["What is the unit of resistance?"]);
    expect(report).toBe('Quiz result: 4 out of 5. Questions they missed: "What is the unit of resistance?".');
    expect(quizReport(5, 5, [])).toBe("Quiz result: 5 out of 5. They missed nothing.");
    expect(quizResultPrompt(report)).toBe(`(${report} Respond as instructed for a quiz result.)`);
    const note = carryOverNote(plan, halfway, { at: "quiz", report }, true);
    expect(note).toContain(`the student has taken the quiz. ${report}`);
    expect(note).toContain("Do not start teaching another module.");
  });

  it("does not send her back down a revision list that is finished", () => {
    const note = carryOverNote(plan, halfway, { at: "revision", revised: [1, 2], over: true }, true);
    expect(note).toContain("The student has finished revising this module with you");
    expect(note).not.toContain("carry on down your revision list");
  });
});

describe("Evidence", () => {
  it("lets nothing be recorded before the student has said anything", () => {
    const evidence = new Evidence();
    expect(evidence.allowAnswer()).toBe(false);
    expect(evidence.allowResult()).toBe(false);
    expect(evidence.practised).toBe(false);
  });

  it("lets one answer and one result rest on what the student said", () => {
    const evidence = new Evidence();
    evidence.studentSpoke();
    evidence.studentSpoke(); // the rest of the same sentence arriving
    expect(evidence.allowAnswer()).toBe(true);
    expect(evidence.allowResult()).toBe(true);
    // A second answer or result needs the student to speak again.
    expect(evidence.allowAnswer()).toBe(false);
    expect(evidence.allowResult()).toBe(false);
    evidence.studentSpoke();
    expect(evidence.allowAnswer()).toBe(true);
    expect(evidence.allowResult()).toBe(true);
  });

  it("counts practice only from when it began", () => {
    const evidence = new Evidence();
    evidence.studentSpoke(); // a question during the explanation
    evidence.practiceBegan();
    expect(evidence.practised).toBe(false);
    evidence.studentSpoke();
    expect(evidence.practised).toBe(true);
  });

  it("marks the same answer, word for word, only once", () => {
    const evidence = new Evidence();
    const answer = "I think the current is the charge that flows each second.";
    expect(evidence.givenBefore(answer)).toBe(false);
    expect(evidence.givenBefore(answer)).toBe(true);
    // Case, spacing and punctuation make no difference.
    expect(evidence.givenBefore("  i think the CURRENT is the charge that flows each second ")).toBe(true);
    expect(evidence.givenBefore("I think the current is what flows each second.")).toBe(false);
    // Short answers come round again by chance, and nothing said is no answer at all.
    expect(evidence.givenBefore("Yes.")).toBe(false);
    expect(evidence.givenBefore("Yes.")).toBe(false);
    expect(evidence.givenBefore("B) Reduction")).toBe(false);
    expect(evidence.givenBefore("B) Reduction")).toBe(false);
    expect(evidence.givenBefore("")).toBe(false);
  });
});

describe("a board that has fallen behind", () => {
  it("asks for the board to be brought up to date once turns pass with nothing written", () => {
    expect(carryOnPrompt(0)).toBe(CARRY_ON);
    expect(carryOnPrompt(1)).toBe(CARRY_ON);
    const behind = carryOnPrompt(2);
    expect(behind.startsWith("(Carry on:")).toBe(true);
    expect(behind).toContain(BOARD_BEHIND);
    expect(behind.endsWith("textbook note.)")).toBe(true);
    expect(behind.match(/\(/g)).toHaveLength(1);
  });

  it("says what to write, not what to keep quiet about", () => {
    expect(BOARD_BEHIND).toContain("call whiteboard");
    expect(BOARD_BEHIND).not.toMatch(/aloud|mention|never/i);
  });
});

describe("carryOnLimit", () => {
  it("allows more prompts for modules with more goals", () => {
    expect(carryOnLimit(2)).toBe(20);
    expect(carryOnLimit(4)).toBeGreaterThan(carryOnLimit(2));
  });
});

describe("the student out of view", () => {
  it("has Ceeq check in, saying what the camera showed, and wait", () => {
    const explaining = checkIn("away", "explain");
    expect(explaining).toContain("has not been in front of the camera");
    expect(explaining).toContain("Do not go on explaining");
    expect(explaining).toContain("wait for them");
    const practising = checkIn("turned", "practice");
    expect(practising).toContain("turned away from the screen");
    expect(practising).toContain("put it to them again");
    for (const note of [explaining, practising]) expect(note).toContain("Do not scold them");
  });

  it("says roughly how long the student was away", () => {
    expect(howLong(4_000)).toBe("about 10 seconds");
    expect(howLong(31_000)).toBe("about 30 seconds");
    expect(howLong(70_000)).toBe("about a minute");
    expect(howLong(150_000)).toBe("about 3 minutes");
  });

  it("has her welcome them back and pick up the thread of the part they are in", () => {
    const explaining = welcomeBack(70_000, "explain", false);
    expect(explaining).toContain("was away from the screen for about a minute");
    expect(explaining).toContain("recap in one sentence");
    expect(explaining).toContain("carry on explaining");
    const practising = welcomeBack(200_000, "practice", true);
    expect(practising).toContain("left the lesson for another app for about 3 minutes");
    expect(practising).toContain("put it to them again");
  });
});

describe("asking the student while explaining", () => {
  const board = (blocks: BoardState["blocks"]): BoardState => ({ blocks, highlight: null });

  it("waits for an answer to a question put on the board", () => {
    expect(askedOnBoard(board([]), { add: [{ kind: "callout", id: "q1", tone: "question", text: "Why does the bulb glow?" }] })).toBe("check");
    expect(askedOnBoard(board([]), { add: [{ kind: "choice", id: "c1", text: "Which unit?", options: ["volt", "ohm"] }] })).toBe("check");
  });

  it("does not take other blocks, or a question sent again unchanged, for a new question", () => {
    const question = { kind: "callout", id: "q1", tone: "question", text: "Why does the bulb glow?" } as const;
    expect(askedOnBoard(board([]), { add: [{ kind: "callout", id: "p", tone: "problem", text: "Why is the phone hot?" }] })).toBeNull();
    expect(askedOnBoard(board([]), { add: [{ kind: "heading", id: "h", text: "Current" }] })).toBeNull();
    expect(askedOnBoard(board([question]), { add: [question, { kind: "notes", id: "n", points: ["Current is flow."] }] })).toBeNull();
    expect(askedOnBoard(board([question]), { add: [{ ...question, text: "So why does it glow?" }] })).toBe("check");
  });

  it("knows a turn that ends on a question", () => {
    expect(endsOnQuestion("So, what do you think happens next?")).toBe(true);
    expect(endsOnQuestion('Can you guess?" ')).toBe(true);
    expect(endsOnQuestion("So what is moving? Tiny charges.")).toBe(false);
    expect(endsOnQuestion("")).toBe(false);
  });

  it("waits on a question followed by a word of encouragement, or cut off by a dash", () => {
    expect(endsOnQuestion("What do you think is happening to it? Any guess is absolutely fine!")).toBe(true);
    expect(endsOnQuestion("What would happen to the zinc? Tell me in your own words.")).toBe(true);
    expect(endsOnQuestion("Why does it fizz? Take a guess. No pressure!")).toBe(true);
    expect(endsOnQuestion("Does adding oxygen remove rust, or make it form?—")).toBe(true);
    expect(endsOnQuestion("Which gas is given off? …")).toBe(true);
    // A question put to the student, with a short hint after it.
    expect(endsOnQuestion("Can you tell me what the reactants are in this case? Reactants are the substances that start the reaction.")).toBe(true);
    expect(endsOnQuestion("Can you tell me what the reactants are? " + "She goes on and on about something else entirely. ".repeat(3))).toBe(false);
    // What follows the question answers it, or moves on: no wait.
    expect(endsOnQuestion("Why does it fizz? Because a gas is given off. Let us see which gas.")).toBe(false);
    expect(endsOnQuestion("What is a guess worth? Nothing, until you test it in the lab and write down every single result you see.")).toBe(false);
  });

  it("does not wait on a question that asks nothing of the student", () => {
    for (const filler of [
      "The strong acid wins. Does that make a little more sense?",
      "Good. How about we look at another example?",
      "Shall we go on?",
      "You see how the properties shift depending on who wins?",
      "It is the same idea, right?",
      "Ready? Let's begin.",
      "Are you with me?",
    ]) {
      expect(endsOnQuestion(filler), filler).toBe(false);
    }
    // A real question after a filler one still counts.
    expect(endsOnQuestion("Does that make sense? Now, why do you think the bulb glows?")).toBe(true);
    expect(endsOnQuestion("Can you think of a substance that is neutral?")).toBe(true);
    expect(endsOnQuestion("What should we find first?")).toBe(true);
  });
});

describe("explaining without questions", () => {
  it("sends the tutor back to goals not yet begun, naming them", () => {
    const goals = ["What life processes are", "Why maintenance is needed", "Nutrition"];
    expect(untaughtGoals(goals, ["learning", "learning", "learning"])).toBeNull();
    const said = untaughtGoals(goals, ["learning", "todo"]);
    expect(said).toContain('goal 2 ("Why maintenance is needed") and goal 3 ("Nutrition")');
    expect(said).toContain("beginning with update_progress for goal 2");
    expect(said).toContain("Practice has not started.");
  });

  it("asks for the same step again after an empty turn, not the next one", () => {
    expect(SAY_THIS_STEP).toContain("the same step and not a new one");
  });
});

describe("ready-made explorers", () => {
  it("shows one only in the lesson it belongs to", () => {
    const breathing = fittingSims({ title: "Respiration", goals: ["How cells release energy from glucose", "How we breathe"] });
    expect(breathing.size).toBe(0);
    const ohm = fittingSims({ title: "Ohm's Law", goals: ["State the law", "Calculate resistance"] });
    expect([...ohm]).toEqual(["ohm"]);
    const update = {
      add: [
        { kind: "heading" as const, id: "h", text: "Breathing" },
        { kind: "sim" as const, id: "chest", sim: "force" as const },
      ],
    };
    const kept = withoutStraySims(update, breathing);
    expect(kept.update.add?.map((b) => b.id)).toEqual(["h"]);
    expect(kept.refused[0]).toContain('The "force" explorer');
    expect(withoutStraySims(update, new Set(["force"])).update).toBe(update);
  });
});

describe("activities while explaining", () => {
  it("keeps sorts and orderings for practice", () => {
    const update = { add: [{ kind: "notes" as const, id: "n", points: ["One"] }, { kind: "order" as const, id: "o", items: ["a", "b", "c"] }] };
    const kept = withoutEarlyActivities(update);
    expect(kept.update.add?.map((b) => b.kind)).toEqual(["notes"]);
    expect(kept.refused).toHaveLength(1);
    const plain = { add: [{ kind: "notes" as const, id: "n", points: ["One"] }] };
    expect(withoutEarlyActivities(plain).update).toBe(plain);
  });
});
