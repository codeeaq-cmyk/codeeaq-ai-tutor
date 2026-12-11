import { useSyncExternalStore } from "react";
import {
  examBlueprint,
  EXAM_BLUEPRINTS,
  isQuestionKind,
  parseMarking,
  parseQuestions,
  type ChapterRef,
  type ExamSize,
  type Question,
} from "@codeeaq/shared-types";
import { autoMarks, paperQuestions, typedToMark, type ExamAttempt, type ExamResponse, type QuestionMark } from "./examScore";
import { fetchMarks } from "./firebase";
import { readBank } from "./practice";
import { requestQuestions } from "./questions";
import { readJson, studentKey, useStored, writeJson } from "./storage";

// A chapter's mock exams: the one in progress, kept as the student answers so
// nothing is lost if the page closes, and the ones handed in, with their marks.
// Kept on the device under the student's id.

export interface ChapterExams {
  current?: ExamAttempt;
  /** Newest first. */
  history: ExamAttempt[];
}

const MAX_HISTORY = 12;
const MAX_ANSWER = 8000;
const examKey = (chapterKey: string) => studentKey(`exam:v1:${chapterKey}`);

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined);

function parseResponse(value: unknown): ExamResponse | undefined {
  const v = value as ExamResponse | null;
  const out: ExamResponse = {};
  if (Number.isInteger(v?.choice) && v!.choice! >= 0 && v!.choice! <= 3) out.choice = v!.choice;
  if (typeof v?.text === "string" && v.text) out.text = v.text.slice(0, MAX_ANSWER);
  if (v?.onPaper === true) out.onPaper = true;
  return Object.keys(out).length ? out : undefined;
}

function parseMark(value: unknown, q: Question): QuestionMark | undefined {
  const v = value as Partial<QuestionMark> | null;
  const marking = parseMarking({ ...v, feedback: v?.feedback ?? "" }, q);
  if (!marking || !["auto", "examiner", "self"].includes(v?.by as string)) return undefined;
  return { awarded: marking.awarded, met: marking.met, ...(marking.feedback ? { feedback: marking.feedback } : {}), by: v!.by! };
}

function parseAttempt(value: unknown): ExamAttempt | undefined {
  const v = value as Partial<ExamAttempt> | null;
  if (typeof v?.id !== "string" || !EXAM_BLUEPRINTS.some((b) => b.size === v.size) || !Array.isArray(v.sections)) return undefined;
  const sections = v.sections.flatMap((s) =>
    isQuestionKind(s?.kind) ? [{ kind: s.kind, questions: parseQuestions({ questions: s.questions }, s.kind) }].filter((x) => x.questions.length) : [],
  );
  if (!sections.length) return undefined;
  const questions = paperQuestions({ sections }).map((p) => p.q);
  const byId = new Map(questions.map((q) => [q.id, q]));
  const responses: ExamAttempt["responses"] = {};
  for (const [id, r] of Object.entries(v.responses ?? {})) {
    const parsed = byId.has(id) ? parseResponse(r) : undefined;
    if (parsed) responses[id] = parsed;
  }
  const marks: ExamAttempt["marks"] = {};
  for (const [id, m] of Object.entries(v.marks ?? {})) {
    const q = byId.get(id);
    const parsed = q ? parseMark(m, q) : undefined;
    if (parsed) marks[id] = parsed;
  }
  const at = Number.isInteger(v.at) ? Math.min(Math.max(v.at!, 0), questions.length - 1) : 0;
  const startedAt = num(v.startedAt);
  const submittedAt = num(v.submittedAt);
  return {
    id: v.id,
    size: v.size!,
    minutes: num(v.minutes) ?? examBlueprint(v.size!).minutes,
    sections,
    createdAt: num(v.createdAt) ?? 0,
    ...(startedAt ? { startedAt } : {}),
    elapsedMs: num(v.elapsedMs) ?? 0,
    responses,
    flagged: Array.isArray(v.flagged) ? v.flagged.filter((id) => byId.has(id)) : [],
    at,
    ...(submittedAt ? { submittedAt } : {}),
    marks,
    ...(v.marking === "pending" || v.marking === "failed" ? { marking: v.marking } : {}),
  };
}

function parseExams(value: unknown): ChapterExams {
  const v = value as { current?: unknown; history?: unknown } | null;
  const current = parseAttempt(v?.current);
  const history = Array.isArray(v?.history)
    ? v.history.map(parseAttempt).filter((a): a is ExamAttempt => !!a?.submittedAt).slice(0, MAX_HISTORY)
    : [];
  return { ...(current && !current.submittedAt ? { current } : {}), history };
}

const NONE: ChapterExams = { history: [] };

export function useExams(chapterKey: string): ChapterExams {
  return useStored(examKey(chapterKey), parseExams) ?? NONE;
}

export function readExams(chapterKey: string): ChapterExams {
  return parseExams(readJson(examKey(chapterKey)));
}

function writeExams(chapterKey: string, exams: ChapterExams): void {
  writeJson(examKey(chapterKey), exams);
}

/** Keeps the exam in progress; `undefined` discards it. */
export function saveCurrent(chapterKey: string, attempt: ExamAttempt | undefined): void {
  const { history } = readExams(chapterKey);
  writeExams(chapterKey, attempt ? { current: attempt, history } : { history });
}

function updateHanded(chapterKey: string, id: string, change: (a: ExamAttempt) => ExamAttempt): void {
  const exams = readExams(chapterKey);
  writeExams(chapterKey, { ...exams, history: exams.history.map((a) => (a.id === id ? change(a) : a)) });
}

/** Hands the paper in: what can be marked at once is, and typed answers wait for the examiner. */
export function handIn(chapterKey: string, attempt: ExamAttempt): ExamAttempt {
  const marked = { ...attempt, submittedAt: Date.now(), marks: { ...autoMarks(attempt), ...attempt.marks } };
  const done: ExamAttempt = typedToMark(marked).length ? { ...marked, marking: "pending" } : marked;
  const { history } = readExams(chapterKey);
  writeExams(chapterKey, { history: [done, ...history.filter((a) => a.id !== done.id)].slice(0, MAX_HISTORY) });
  return done;
}

/** The student's own marks for an answer, from the scheme points they ticked. */
export function markOwnAnswer(chapterKey: string, attemptId: string, questionId: string, mark: QuestionMark): void {
  updateHanded(chapterKey, attemptId, (a) => ({ ...a, marks: { ...a.marks, [questionId]: mark } }));
}

const marking = new Set<string>();

/** The paper with nothing left waiting on the examiner. */
function settled(attempt: ExamAttempt): ExamAttempt {
  const rest = { ...attempt };
  delete rest.marking;
  return rest;
}

/** Has the examiner mark a handed-in paper's typed answers. Safe to call again: it marks each paper once at a time. */
export function markTyped(chapterKey: string, ref: ChapterRef, attemptId: string): void {
  const attempt = readExams(chapterKey).history.find((a) => a.id === attemptId);
  if (!attempt || marking.has(attemptId)) return;
  const todo = typedToMark(attempt);
  if (!todo.length) {
    if (attempt.marking) updateHanded(chapterKey, attemptId, settled);
    return;
  }
  marking.add(attemptId);
  updateHanded(chapterKey, attemptId, (a) => ({ ...a, marking: "pending" }));
  fetchMarks({
    ...ref,
    items: todo.map((q) => ({
      question: q.question,
      marks: q.marks,
      scheme: q.scheme,
      answer: q.answer,
      response: (attempt.responses[q.id]?.text ?? "").slice(0, MAX_ANSWER),
    })),
  })
    .then(({ results }) => {
      if (!Array.isArray(results) || results.length !== todo.length) throw new Error("The marks did not match the answers");
      updateHanded(chapterKey, attemptId, (handed) => {
        const a = settled(handed);
        const marks = { ...a.marks };
        todo.forEach((q, i) => {
          const m = parseMarking(results[i], q);
          // A mark the student has given themselves in the meantime stands.
          if (m && !marks[q.id]) marks[q.id] = { ...m, by: "examiner" };
        });
        return { ...a, marks };
      });
    })
    .catch((err: unknown) => {
      console.warn("Marking failed:", err);
      updateHanded(chapterKey, attemptId, (a) => ({ ...a, marking: "failed" }));
    })
    .finally(() => marking.delete(attemptId));
}

// ---------- Preparing a paper ----------

/** A paper being written, one section at a time. Lives as long as the page, not on the device. */
export interface ExamBuild {
  id: string;
  size: ExamSize;
  sections: (Question[] | null)[];
  failed: boolean[];
}

const builds = new Map<string, ExamBuild>();
const buildListeners = new Set<() => void>();

function setBuild(chapterKey: string, build: ExamBuild | undefined) {
  if (build) builds.set(chapterKey, build);
  else builds.delete(chapterKey);
  buildListeners.forEach((l) => l());
}

function subscribeBuilds(listener: () => void) {
  buildListeners.add(listener);
  return () => {
    buildListeners.delete(listener);
  };
}

export function useExamBuild(chapterKey: string): ExamBuild | undefined {
  return useSyncExternalStore(
    subscribeBuilds,
    () => builds.get(chapterKey),
    () => undefined,
  );
}

/** Questions the student has already met, so a new paper asks different ones. */
function seen(chapterKey: string, kind: Question["kind"]): string[] {
  const practice = readBank(chapterKey).sets[kind] ?? [];
  const papers = readExams(chapterKey).history.flatMap((a) => a.sections.filter((s) => s.kind === kind).flatMap((s) => s.questions));
  return [...practice, ...papers].map((q) => q.question);
}

function fill(chapterKey: string, ref: ChapterRef, topics: string[]): void {
  const build = builds.get(chapterKey);
  if (!build) return;
  const blueprint = examBlueprint(build.size);
  blueprint.sections.forEach((section, i) => {
    if (build.sections[i]) return;
    requestQuestions(ref, section.kind, section.count, topics, seen(chapterKey, section.kind))
      .then((questions) => {
        const now = builds.get(chapterKey);
        if (now?.id !== build.id) return;
        const sections = now.sections.map((s, n) => (n === i ? questions.slice(0, section.count) : s));
        if (sections.every(Boolean)) {
          const attempt: ExamAttempt = {
            id: build.id,
            size: build.size,
            minutes: blueprint.minutes,
            sections: blueprint.sections.map((s, n) => ({ kind: s.kind, questions: sections[n]! })),
            createdAt: Date.now(),
            elapsedMs: 0,
            responses: {},
            flagged: [],
            at: 0,
            marks: {},
          };
          saveCurrent(chapterKey, attempt);
          setBuild(chapterKey, undefined);
        } else {
          setBuild(chapterKey, { ...now, sections });
        }
      })
      .catch((err: unknown) => {
        console.warn(`Exam section (${section.kind}) failed:`, err);
        const now = builds.get(chapterKey);
        if (now?.id === build.id) setBuild(chapterKey, { ...now, failed: now.failed.map((f, n) => f || n === i) });
      });
  });
}

/** Starts writing a new paper. When every section is written, it becomes the exam in progress, not yet begun. */
export function prepareExam(chapterKey: string, ref: ChapterRef, size: ExamSize, topics: string[]): void {
  const { sections } = examBlueprint(size);
  setBuild(chapterKey, { id: Date.now().toString(36), size, sections: sections.map(() => null), failed: sections.map(() => false) });
  fill(chapterKey, ref, topics);
}

/** Tries the sections that could not be written again. */
export function retryExam(chapterKey: string, ref: ChapterRef, topics: string[]): void {
  const build = builds.get(chapterKey);
  if (!build) return;
  setBuild(chapterKey, { ...build, failed: build.failed.map(() => false) });
  fill(chapterKey, ref, topics);
}

export function cancelExam(chapterKey: string): void {
  setBuild(chapterKey, undefined);
}
