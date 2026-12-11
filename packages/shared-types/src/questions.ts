import type { ChapterRef } from './lesson.js';

// Practice questions and mock exams for a chapter: every kind of question a
// board paper asks, from one-mark multiple choice to essays. Each comes with a
// model answer and the marking scheme an examiner would use, so a written
// answer can be marked point by point, by the examiner or by the student.

export type QuestionKind = 'mcq' | 'one' | 'two' | 'three' | 'case' | 'long' | 'essay';

export interface KindInfo {
  kind: QuestionKind;
  /** Marks for one question of this kind. */
  marks: number;
  /** What the kind is called, e.g. "Short answer". */
  name: string;
  /** How long an answer should be, in words, where boards say. */
  words?: [number, number];
}

/** Every kind, shortest answer first: the order of a question bank and of a paper's sections. */
export const QUESTION_KINDS: readonly KindInfo[] = [
  { kind: 'mcq', marks: 1, name: 'Multiple choice' },
  { kind: 'one', marks: 1, name: 'Very short answer' },
  { kind: 'two', marks: 2, name: 'Short answer', words: [30, 50] },
  { kind: 'three', marks: 3, name: 'Short answer', words: [50, 80] },
  { kind: 'case', marks: 4, name: 'Case study' },
  { kind: 'long', marks: 5, name: 'Long answer', words: [80, 120] },
  { kind: 'essay', marks: 8, name: 'Essay', words: [200, 300] },
];

export function isQuestionKind(value: unknown): value is QuestionKind {
  return QUESTION_KINDS.some((k) => k.kind === value);
}

export function kindInfo(kind: QuestionKind): KindInfo {
  return QUESTION_KINDS.find((k) => k.kind === kind)!;
}

/** One value point of a marking scheme: what an answer must say, and what it earns. */
export interface MarkPoint {
  text: string;
  marks: number;
}

export interface Question {
  /** Stable for the same question, so answers and marks can be kept against it. */
  id: string;
  kind: QuestionKind;
  marks: number;
  /** May run over several lines: a case study's passage and parts, or an assertion and its reason. */
  question: string;
  /** Multiple choice only: exactly four options. */
  options?: string[];
  /** Multiple choice only: index of the right option. */
  correct?: number;
  /** The model answer; for multiple choice, why the right option is right. */
  answer: string;
  /** The marking scheme. Its marks add up to the question's. */
  scheme: MarkPoint[];
  /** The part of the chapter the question is from. */
  topic?: string;
}

export interface GetQuestionsRequest extends ChapterRef {
  kind: QuestionKind;
  count: number;
  /** The parts of the chapter, in order (its module titles), to spread questions over and tag them with. */
  topics?: string[];
  /** Questions the student already has, so new ones differ. */
  avoid?: string[];
}

export interface QuestionSet {
  questions: Question[];
}

export const MAX_QUESTIONS_PER_REQUEST = 12;

// ---------- Validation ----------

const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Text that keeps its lines: spaces are tidied within each line, and blank lines kept to one. */
export function paragraphs(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  return v
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[^\S\n]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);
}

/** A short, stable id for a question, from its kind and wording. */
function questionId(kind: QuestionKind, text: string): string {
  let hash = 5381;
  const key = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  for (let i = 0; i < key.length; i++) hash = ((hash * 33) ^ key.charCodeAt(i)) >>> 0;
  return `${kind}-${hash.toString(36)}`;
}

const half = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 2) / 2 : 0);

/**
 * The marking scheme, made to add up to the question's marks. A scheme that
 * doesn't is shared out again evenly, in half marks, keeping its points.
 */
export function fitScheme(raw: unknown, marks: number): MarkPoint[] {
  const points = (Array.isArray(raw) ? raw : [])
    .map((p: { text?: unknown; point?: unknown; marks?: unknown } | null) => ({ text: line(p?.text ?? p?.point, 300), marks: half(p?.marks) }))
    .filter((p) => p.text)
    .slice(0, 10);
  if (!points.length) return [{ text: 'A correct, complete answer', marks }];
  const sum = points.reduce((s, p) => s + p.marks, 0);
  if (points.every((p) => p.marks > 0) && sum === marks) return points;
  // Never more points than there are half marks to share.
  const kept = points.slice(0, marks * 2);
  const halves = marks * 2;
  const base = Math.floor(halves / kept.length);
  const extra = halves % kept.length;
  return kept.map((p, i) => ({ text: p.text, marks: (base + (i < extra ? 1 : 0)) / 2 }));
}

/**
 * Validates untrusted questions of one kind (model output or device storage).
 * With a `random` source, multiple-choice options are shuffled, because models
 * tend to put the right answer first. Repeated questions are dropped.
 */
export function parseQuestions(value: unknown, kind: QuestionKind, random?: () => number): Question[] {
  const raw = (value as { questions?: unknown } | null)?.questions;
  if (!Array.isArray(raw)) return [];
  const { marks } = kindInfo(kind);
  const seen = new Set<string>();
  const out: Question[] = [];
  for (const q of raw as Record<string, unknown>[]) {
    const question = paragraphs(q?.question, 2500);
    const answer = paragraphs(q?.answer ?? q?.explanation, 5000);
    if (!question || (!answer && kind !== 'mcq')) continue;
    const id = questionId(kind, question);
    if (seen.has(id)) continue;
    const topic = line(q.topic, 80);
    const base = { id, kind, marks, question, answer, scheme: fitScheme(q.scheme, marks), ...(topic ? { topic } : {}) };

    if (kind === 'mcq') {
      const options = Array.isArray(q.options) ? q.options.map((o) => line(o, 300)) : [];
      const correct = typeof q.correct === 'number' ? Math.round(q.correct) : typeof q.answerIndex === 'number' ? Math.round(q.answerIndex) : -1;
      if (options.length !== 4 || options.some((o) => !o) || new Set(options).size !== 4 || correct < 0 || correct > 3) continue;
      const order = [0, 1, 2, 3];
      // Assertion-reason options come in an order of their own, kept as written.
      const assertion = /assertion/i.test(question) && /reason/i.test(question);
      for (let i = 3; random && !assertion && i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      out.push({ ...base, options: order.map((i) => options[i]), correct: order.indexOf(correct) });
    } else {
      out.push(base);
    }
    seen.add(id);
    if (out.length === 100) break;
  }
  return out;
}

// ---------- Marking written answers ----------

export interface MarkItem {
  question: string;
  marks: number;
  scheme: MarkPoint[];
  /** The model answer. */
  answer: string;
  /** What the student wrote. */
  response: string;
}

export interface MarkAnswersRequest extends ChapterRef {
  items: MarkItem[];
}

export interface Marking {
  /** Marks given, in half marks, from 0 to the question's marks. */
  awarded: number;
  /** Indexes of the scheme points the answer earned marks for. */
  met: number[];
  /** A sentence or two to the student: what was good, and what would have earned the marks missed. */
  feedback: string;
}

export interface MarkAnswersResponse {
  results: Marking[];
}

export const MAX_MARK_ITEMS = 30;

/** Validates an untrusted marking of one item. */
export function parseMarking(value: unknown, item: Pick<MarkItem, 'marks' | 'scheme'>): Marking | null {
  const v = value as { awarded?: unknown; met?: unknown; feedback?: unknown } | null;
  if (typeof v?.awarded !== 'number' || !Number.isFinite(v.awarded)) return null;
  const awarded = Math.min(item.marks, Math.max(0, half(v.awarded)));
  const met = Array.isArray(v.met)
    ? [...new Set(v.met.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < item.scheme.length))].sort((a, b) => a - b)
    : [];
  return { awarded, met, feedback: line(v.feedback, 400) };
}

// ---------- Mock exams ----------

export type ExamSize = 'quick' | 'chapter' | 'full';

export interface ExamBlueprint {
  size: ExamSize;
  name: string;
  minutes: number;
  /** What the paper asks, in a few words. */
  about: string;
  /** One section per kind, in paper order. */
  sections: { kind: QuestionKind; count: number }[];
}

export const EXAM_BLUEPRINTS: readonly ExamBlueprint[] = [
  {
    size: 'quick',
    name: 'Quick test',
    minutes: 20,
    about: 'Multiple choice and short answers',
    sections: [
      { kind: 'mcq', count: 5 },
      { kind: 'two', count: 2 },
      { kind: 'three', count: 2 },
    ],
  },
  {
    size: 'chapter',
    name: 'Chapter test',
    minutes: 45,
    about: 'Every kind of question up to long answers',
    sections: [
      { kind: 'mcq', count: 7 },
      { kind: 'one', count: 2 },
      { kind: 'two', count: 3 },
      { kind: 'three', count: 2 },
      { kind: 'case', count: 1 },
      { kind: 'long', count: 1 },
    ],
  },
  {
    size: 'full',
    name: 'Full exam',
    minutes: 90,
    about: 'A board-style paper, up to an essay',
    sections: [
      { kind: 'mcq', count: 8 },
      { kind: 'one', count: 4 },
      { kind: 'two', count: 5 },
      { kind: 'three', count: 4 },
      { kind: 'case', count: 2 },
      { kind: 'long', count: 2 },
      { kind: 'essay', count: 1 },
    ],
  },
];

export function examBlueprint(size: ExamSize): ExamBlueprint {
  return EXAM_BLUEPRINTS.find((b) => b.size === size)!;
}

export function blueprintMarks(blueprint: ExamBlueprint): number {
  return blueprint.sections.reduce((sum, s) => sum + s.count * kindInfo(s.kind).marks, 0);
}

/** "A", "B", … for a paper's sections. */
export const sectionLetter = (index: number) => String.fromCharCode(65 + index);
