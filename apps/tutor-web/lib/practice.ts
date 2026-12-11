import { useCallback, useEffect, useState } from "react";
import { parseQuestions, QUESTION_KINDS, type ChapterRef, type Question, type QuestionKind } from "@codeeaq/shared-types";
import { requestQuestions } from "./questions";
import { readJson, studentKey, useStored, writeJson } from "./storage";

// A chapter's question bank: every kind of question, each with its model
// answer and marking scheme. Written once, kept on the device under the
// student's id with how they did on each question, and added to on request.

/** How the student says they did on a question, once they have seen the answer. */
export type SelfMark = "got" | "revise";

export interface PracticeBank {
  sets: Partial<Record<QuestionKind, Question[]>>;
  /** By question id. */
  marks: Record<string, SelfMark>;
  /** The option picked for each multiple-choice question tried, by question id. */
  picks: Record<string, number>;
}

const EMPTY: PracticeBank = { sets: {}, marks: {}, picks: {} };

/** How many of each kind the bank starts with, and how many more are added at a time. */
export const FIRST_SET: Record<QuestionKind, number> = { mcq: 10, one: 8, two: 8, three: 6, case: 3, long: 5, essay: 3 };
export const MORE_SET: Record<QuestionKind, number> = { mcq: 8, one: 6, two: 6, three: 5, case: 2, long: 4, essay: 2 };

// v2: maths written by the model is no longer garbled (see repairLatexEscapes in the functions).
const bankKey = (chapterKey: string) => studentKey(`practice:v2:${chapterKey}`);

function parseBank(value: unknown): PracticeBank {
  const v = (value ?? {}) as { sets?: Record<string, unknown>; marks?: Record<string, unknown>; picks?: Record<string, unknown> };
  const sets: PracticeBank["sets"] = {};
  for (const { kind } of QUESTION_KINDS) {
    const questions = parseQuestions({ questions: v.sets?.[kind] }, kind);
    if (questions.length) sets[kind] = questions;
  }
  const ids = new Set(Object.values(sets).flatMap((qs) => qs.map((q) => q.id)));
  const marks: PracticeBank["marks"] = {};
  for (const [id, mark] of Object.entries(v.marks ?? {})) if (ids.has(id) && (mark === "got" || mark === "revise")) marks[id] = mark;
  const picks: PracticeBank["picks"] = {};
  for (const [id, pick] of Object.entries(v.picks ?? {})) if (ids.has(id) && Number.isInteger(pick) && (pick as number) >= 0 && (pick as number) <= 3) picks[id] = pick as number;
  return { sets, marks, picks };
}

export function readBank(chapterKey: string): PracticeBank {
  return parseBank(readJson(bankKey(chapterKey)));
}

function updateBank(chapterKey: string, change: (bank: PracticeBank) => PracticeBank): void {
  writeJson(bankKey(chapterKey), change(readBank(chapterKey)));
}

/** Records how the student did on a question; `undefined` clears it, to try the question again. */
export function markPractice(chapterKey: string, id: string, mark: SelfMark | undefined, pick?: number): void {
  updateBank(chapterKey, (bank) => {
    const marks = { ...bank.marks };
    const picks = { ...bank.picks };
    if (mark) marks[id] = mark;
    else delete marks[id];
    if (pick !== undefined) picks[id] = pick;
    else if (!mark) delete picks[id];
    return { ...bank, marks, picks };
  });
}

// Shared by every view of the chapter, so a set is never asked for twice at once.
const requests = new Map<string, Promise<void>>();

function loadSet(chapterKey: string, ref: ChapterRef, kind: QuestionKind, topics: string[], more: boolean): Promise<void> {
  const requestKey = `${chapterKey}/${kind}`;
  const pending = requests.get(requestKey);
  if (pending) return pending;
  const have = readBank(chapterKey).sets[kind] ?? [];
  if (have.length && !more) return Promise.resolve();
  // Not cancelled when the student leaves: the questions are kept for their next visit.
  const request = requestQuestions(ref, kind, (more ? MORE_SET : FIRST_SET)[kind], topics, have.map((q) => q.question)).then(
    (questions) =>
      updateBank(chapterKey, (bank) => {
        const existing = bank.sets[kind] ?? [];
        const ids = new Set(existing.map((q) => q.id));
        return { ...bank, sets: { ...bank.sets, [kind]: [...existing, ...questions.filter((q) => !ids.has(q.id))] } };
      }),
  );
  requests.set(requestKey, request);
  void request.finally(() => requests.delete(requestKey)).catch(() => {});
  return request;
}

export type SetStatus = "loading" | "ready" | "more" | "failed" | "more-failed";

/**
 * The chapter's question bank. Each kind is written as soon as `enabled` (once
 * the chapter's parts are known, to tag questions with them), and appears as
 * it arrives.
 */
export function usePractice(chapterKey: string, ref: ChapterRef, topics: string[], enabled: boolean) {
  const bank = useStored(bankKey(chapterKey), parseBank) ?? EMPTY;
  const [problems, setProblems] = useState<Partial<Record<QuestionKind, "failed" | "more-failed" | "more">>>({});
  const set = (kind: QuestionKind, value: "failed" | "more-failed" | "more" | undefined) =>
    setProblems((p) => {
      const next = { ...p };
      if (value) next[kind] = value;
      else delete next[kind];
      return next;
    });

  const topicsKey = topics.join("\n");
  // Only says how it went when it is done, so it can be started from an effect.
  const start = useCallback(
    (kind: QuestionKind, more: boolean) => {
      loadSet(chapterKey, ref, kind, topicsKey ? topicsKey.split("\n") : [], more)
        .then(() => set(kind, undefined))
        .catch((err: unknown) => {
          console.warn(`Practice questions (${kind}) failed:`, err);
          set(kind, more ? "more-failed" : "failed");
        });
    },
    // `ref` is rebuilt each render; the chapter key identifies it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chapterKey, topicsKey],
  );

  const load = (kind: QuestionKind, more: boolean) => {
    set(kind, more ? "more" : undefined);
    start(kind, more);
  };

  useEffect(() => {
    if (!enabled) return;
    for (const { kind } of QUESTION_KINDS) start(kind, false);
  }, [enabled, start]);

  const status = (kind: QuestionKind): SetStatus => {
    const problem = problems[kind];
    if (problem === "failed") return "failed";
    if (!bank.sets[kind]?.length) return "loading";
    return problem ?? "ready";
  };

  return { bank, status, more: (kind: QuestionKind) => load(kind, true), retry: (kind: QuestionKind) => load(kind, false) };
}
