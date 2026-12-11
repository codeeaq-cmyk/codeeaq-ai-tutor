import { describe, expect, it } from 'vitest';
import {
  blueprintMarks,
  EXAM_BLUEPRINTS,
  fitScheme,
  paragraphs,
  parseMarking,
  parseQuestions,
  QUESTION_KINDS,
} from './questions.js';

const mcq = (n: number, extra: object = {}) => ({
  question: `Q${n}?`,
  options: ['right', 'wrong a', 'wrong b', 'wrong c'],
  correct: 0,
  answer: 'because',
  scheme: [{ point: 'The right option', marks: 1 }],
  ...extra,
});

describe('questions', () => {
  it('shuffles multiple-choice options and keeps the answer on the right one', () => {
    const questions = parseQuestions({ questions: [1, 2, 3].map((n) => mcq(n)) }, 'mcq', () => 0);
    for (const q of questions) expect(q.options![q.correct!]).toBe('right');
    expect(questions[0].correct).not.toBe(0);
  });

  it('keeps the options of an assertion-reason question in their order', () => {
    const [q] = parseQuestions({ questions: [mcq(1, { question: 'Assertion (A): x.\nReason (R): y.' })] }, 'mcq', () => 0);
    expect(q.options![0]).toBe('right');
    expect(q.correct).toBe(0);
  });

  it('drops multiple choice without four distinct options or a valid answer', () => {
    const questions = parseQuestions(
      {
        questions: [
          mcq(1, { options: ['a', 'b', 'c'] }),
          mcq(2, { options: ['a', 'a', 'b', 'c'] }),
          mcq(3, { correct: 4 }),
          mcq(4),
        ],
      },
      'mcq',
    );
    expect(questions.map((q) => q.question)).toEqual(['Q4?']);
  });

  it('keeps the lines of a case study and gives the marks of its kind', () => {
    const [q] = parseQuestions(
      { questions: [{ question: 'A wire  is cut.\r\n\r\n\r\n(i) Why? [1]\n(ii)   How? [3]', answer: '(i) x\n(ii) y', scheme: [] }] },
      'case',
    );
    expect(q.question).toBe('A wire is cut.\n\n(i) Why? [1]\n(ii) How? [3]');
    expect(q.marks).toBe(4);
    expect(q.options).toBeUndefined();
  });

  it('gives the same question the same id, and drops repeats', () => {
    const reply = { questions: [{ question: 'Define current.', answer: 'Flow of charge.' }, { question: 'Define  current', answer: 'Again.' }] };
    const first = parseQuestions(reply, 'two');
    expect(first).toHaveLength(1);
    expect(parseQuestions(reply, 'two')[0].id).toBe(first[0].id);
    expect(parseQuestions(reply, 'three')[0].id).not.toBe(first[0].id);
  });

  it('needs a model answer for a written question', () => {
    expect(parseQuestions({ questions: [{ question: 'Explain.' }] }, 'long')).toEqual([]);
  });

  it('keeps a topic when there is one', () => {
    const [q] = parseQuestions({ questions: [{ question: 'Q?', answer: 'A.', topic: "Ohm's law" }] }, 'one');
    expect(q.topic).toBe("Ohm's law");
  });
});

describe('marking scheme', () => {
  it('keeps a scheme that adds up', () => {
    expect(fitScheme([{ point: 'Formula', marks: 1 }, { text: 'Answer with unit', marks: 2 }], 3)).toEqual([
      { text: 'Formula', marks: 1 },
      { text: 'Answer with unit', marks: 2 },
    ]);
  });

  it('shares the marks out again in half marks when the scheme does not add up', () => {
    const scheme = fitScheme([{ point: 'a', marks: 2 }, { point: 'b', marks: 2 }, { point: 'c', marks: 2 }], 5);
    expect(scheme.map((p) => p.marks)).toEqual([2, 1.5, 1.5]);
    expect(scheme.reduce((s, p) => s + p.marks, 0)).toBe(5);
  });

  it('never has more points than half marks', () => {
    const scheme = fitScheme(['a', 'b', 'c', 'd'].map((point) => ({ point, marks: 1 })), 1);
    expect(scheme).toEqual([{ text: 'a', marks: 0.5 }, { text: 'b', marks: 0.5 }]);
  });

  it('falls back to one point for the whole answer', () => {
    expect(fitScheme(undefined, 2)).toEqual([{ text: 'A correct, complete answer', marks: 2 }]);
  });
});

describe('marking', () => {
  const item = { marks: 3, scheme: [{ text: 'a', marks: 1 }, { text: 'b', marks: 2 }] };

  it('rounds to half marks and keeps within the marks of the question', () => {
    expect(parseMarking({ awarded: 1.3, met: [0], feedback: 'ok' }, item)).toEqual({ awarded: 1.5, met: [0], feedback: 'ok' });
    expect(parseMarking({ awarded: 7, met: [] }, item)?.awarded).toBe(3);
    expect(parseMarking({ awarded: -1, met: [] }, item)?.awarded).toBe(0);
  });

  it('keeps only points of the scheme', () => {
    expect(parseMarking({ awarded: 2, met: [1, 1, 5, -1, 0.5] }, item)?.met).toEqual([1]);
  });

  it('rejects a marking without marks', () => {
    expect(parseMarking({ met: [0] }, item)).toBeNull();
  });
});

describe('papers', () => {
  it('add up to round totals', () => {
    expect(EXAM_BLUEPRINTS.map(blueprintMarks)).toEqual([15, 30, 60]);
  });

  it('ask for no more of a kind than one request can write', () => {
    for (const b of EXAM_BLUEPRINTS) for (const s of b.sections) expect(s.count).toBeLessThanOrEqual(12);
  });

  it('put sections in the order of the kinds', () => {
    const order = QUESTION_KINDS.map((k) => k.kind);
    for (const b of EXAM_BLUEPRINTS) {
      const kinds = b.sections.map((s) => order.indexOf(s.kind));
      expect(kinds).toEqual([...kinds].sort((x, y) => x - y));
    }
  });
});

describe('paragraphs', () => {
  it('rejects what is not text', () => {
    expect(paragraphs(42, 10)).toBe('');
  });
});
