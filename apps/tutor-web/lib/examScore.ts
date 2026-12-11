import type { ExamSize, Question, QuestionKind } from "@codeeaq/shared-types";

// A mock exam as the student sits it, and how it is scored. Multiple choice is
// marked the moment the paper is handed in; written answers are marked by the
// examiner (typed ones) or by the student against the marking scheme (ones
// written on paper).

export interface ExamResponse {
  /** Multiple choice: the option picked. */
  choice?: number;
  /** A written answer, typed. */
  text?: string;
  /** The student writes this answer on paper, and marks it themselves afterwards. */
  onPaper?: boolean;
}

export interface QuestionMark {
  awarded: number;
  /** Indexes of the scheme points earned. */
  met: number[];
  feedback?: string;
  by: "auto" | "examiner" | "self";
}

export interface ExamSection {
  kind: QuestionKind;
  questions: Question[];
}

export interface ExamAttempt {
  id: string;
  size: ExamSize;
  minutes: number;
  sections: ExamSection[];
  createdAt: number;
  /** When the student began. Until then the paper is ready but unseen. */
  startedAt?: number;
  /** Time spent with the paper open. */
  elapsedMs: number;
  /** By question id. */
  responses: Record<string, ExamResponse>;
  flagged: string[];
  /** The question on screen, counted through the whole paper. */
  at: number;
  submittedAt?: number;
  /** By question id. A written answer has none until it is marked. */
  marks: Record<string, QuestionMark>;
  /** Typed answers waiting for the examiner, or that could not be marked. */
  marking?: "pending" | "failed";
}

export interface PaperQuestion {
  q: Question;
  /** Index of its section. */
  section: number;
  /** Its number in the paper, from 1. */
  number: number;
}

export function paperQuestions(attempt: Pick<ExamAttempt, "sections">): PaperQuestion[] {
  let number = 0;
  return attempt.sections.flatMap((s, section) => s.questions.map((q) => ({ q, section, number: ++number })));
}

export const paperMarks = (attempt: Pick<ExamAttempt, "sections">) =>
  attempt.sections.reduce((sum, s) => sum + s.questions.reduce((t, q) => t + q.marks, 0), 0);

export function isAnswered(q: Question, r: ExamResponse | undefined): boolean {
  if (q.kind === "mcq") return r?.choice !== undefined;
  return !!r?.onPaper || !!r?.text?.trim();
}

/** Typed answers the examiner has yet to mark. */
export function typedToMark(attempt: ExamAttempt): Question[] {
  return paperQuestions(attempt)
    .map((p) => p.q)
    .filter((q) => q.kind !== "mcq" && !attempt.marks[q.id] && !attempt.responses[q.id]?.onPaper && !!attempt.responses[q.id]?.text?.trim());
}

/** Answers written on paper that the student has yet to mark. */
export function paperToMark(attempt: ExamAttempt): Question[] {
  return paperQuestions(attempt)
    .map((p) => p.q)
    .filter((q) => q.kind !== "mcq" && !attempt.marks[q.id] && !!attempt.responses[q.id]?.onPaper);
}

/** The marks known as soon as the paper is handed in: multiple choice, and questions left blank. */
export function autoMarks(attempt: ExamAttempt): Record<string, QuestionMark> {
  const marks: Record<string, QuestionMark> = {};
  for (const { q } of paperQuestions(attempt)) {
    const r = attempt.responses[q.id];
    if (q.kind === "mcq") {
      const right = r?.choice !== undefined && r.choice === q.correct;
      marks[q.id] = { awarded: right ? q.marks : 0, met: right ? q.scheme.map((_, i) => i) : [], by: "auto" };
    } else if (!isAnswered(q, r)) {
      marks[q.id] = { awarded: 0, met: [], feedback: "Not answered.", by: "auto" };
    }
  }
  return marks;
}

/** Marks for the scheme points the student ticks. */
export function selfMarks(q: Question, met: number[]): number {
  return met.reduce((sum, i) => sum + (q.scheme[i]?.marks ?? 0), 0);
}

export interface Tally {
  awarded: number;
  /** Marks of the questions marked so far. */
  marked: number;
  total: number;
}

export interface Score extends Tally {
  /** Questions still waiting for marks. */
  pending: number;
  bySection: (Tally & { kind: QuestionKind })[];
  /** Topics in the order they first come in the paper. */
  byTopic: (Tally & { topic: string })[];
}

export function scoreAttempt(attempt: ExamAttempt): Score {
  const score: Score = { awarded: 0, marked: 0, total: 0, pending: 0, bySection: [], byTopic: [] };
  score.bySection = attempt.sections.map((s) => ({ kind: s.kind, awarded: 0, marked: 0, total: 0 }));
  const topics = new Map<string, Tally & { topic: string }>();
  for (const { q, section } of paperQuestions(attempt)) {
    const mark = attempt.marks[q.id];
    const tallies: Tally[] = [score, score.bySection[section]];
    if (q.topic) {
      if (!topics.has(q.topic)) topics.set(q.topic, { topic: q.topic, awarded: 0, marked: 0, total: 0 });
      tallies.push(topics.get(q.topic)!);
    }
    for (const t of tallies) {
      t.total += q.marks;
      if (mark) {
        t.awarded += mark.awarded;
        t.marked += q.marks;
      }
    }
    if (!mark) score.pending++;
  }
  score.byTopic = [...topics.values()];
  return score;
}

export const share = (t: Pick<Tally, "awarded" | "marked">) => (t.marked ? t.awarded / t.marked : 0);

/** What a score means, in a few words. */
export function verdict(fraction: number): { title: string; note: string } {
  if (fraction >= 0.9) return { title: "Outstanding!", note: "You know this chapter inside out." };
  if (fraction >= 0.75) return { title: "Great work!", note: "A strong paper. Look over the marks you lost to make it perfect." };
  if (fraction >= 0.6) return { title: "Good effort", note: "You have the basics. The model answers below show what earns the rest." };
  if (fraction >= 0.4) return { title: "Getting there", note: "Go through each answer below, then revise the topics marked." };
  return { title: "Keep going", note: "Every expert started here. Revisit the lessons on the topics below, then try again." };
}

/** "12:05", or "1:02:05" past an hour. */
export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function wordCount(text: string | undefined): number {
  return text?.trim() ? text.trim().split(/\s+/).length : 0;
}

/** "4", "4.5": marks as they are written on a paper. */
export const marksText = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
