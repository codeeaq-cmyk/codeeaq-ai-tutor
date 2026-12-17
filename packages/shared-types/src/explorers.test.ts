import { describe, expect, it } from 'vitest';
import { applyBoardUpdate, EMPTY_BOARD, validateBoardUpdate, WHITEBOARD_TOOL, type BoardBlock } from './board.js';
import { compileExpr, formulaText, numberText, splitFormula } from './expr.js';

const run = (src: string, names: string[], values: Record<string, number>) => {
  const read = compileExpr(src, names);
  if ('error' in read) throw new Error(read.error);
  return read.fn(values);
};

describe('formulas the tutor writes', () => {
  it('works them out as a school formula reads', () => {
    expect(run('P*R*T/100', ['P', 'R', 'T'], { P: 1000, R: 5, T: 2 })).toBe(100);
    expect(run('2 + 3*4^2', [], {})).toBe(50);
    expect(run('-x^2', ['x'], { x: 3 })).toBe(-9);
    expect(run('2x + 3(x + 1)', ['x'], { x: 2 })).toBe(13);
    expect(run('pi*r²', ['r'], { r: 1 })).toBeCloseTo(Math.PI);
    expect(run('sin(30)', [], {})).toBeCloseTo(0.5);
    expect(run('√(a)', ['a'], { a: 16 })).toBe(4);
    expect(run('P × (1 + R/100)^T', ['P', 'R', 'T'], { P: 1000, R: 10, T: 2 })).toBeCloseTo(1210);
  });

  it('turns away what it cannot read, saying why', () => {
    expect(compileExpr('P*Q', ['P'])).toEqual({ error: '"Q" is not one of the sliders (P).' });
    expect(compileExpr('alert(1)', [])).toEqual({ error: '"alert" is not a function a formula here can use.' });
    expect(compileExpr('x; y', ['x'])).toEqual({ error: 'It has ";", which a formula here cannot use.' });
    expect(compileExpr('(x + 1', ['x'])).toEqual({ error: 'A bracket is not closed.' });
  });

  it('writes them out for the student, with the numbers put in', () => {
    expect(splitFormula('SI = P*R*T/100')).toEqual({ name: 'SI', rhs: 'P*R*T/100' });
    expect(formulaText('P*R*T/100')).toBe('P × R × T ÷ 100');
    expect(formulaText('P*R*T/100', { P: 1000, R: 5, T: 2 })).toBe('1000 × 5 × 2 ÷ 100');
    expect(formulaText('a*x^2 + 2*x - c')).toBe('a × x² + 2x − c');
    expect(formulaText('m*x + c', { m: -2, c: 1 })).toBe('(−2)x + 1');
    expect(formulaText('a*x^2 + b*x + c', { a: 1, b: -3, c: 2 })).toBe('x² − 3x + 2');
    expect(numberText(1102.5)).toBe('1102.5');
    expect(numberText(150000)).toBe('1,50,000');
    expect(numberText(-0.333333)).toBe('−0.3333');
  });
});

const interest = {
  kind: 'formula_explorer',
  id: 'si',
  title: 'Simple interest',
  formula: 'SI = P*R*T/100',
  unit: '₹',
  vars: [
    { key: 'P', label: 'Money lent', unit: '₹', min: 0, max: 10000, step: 500, value: 1000 },
    { key: 'R', label: 'Rate', unit: '%', min: 1, max: 20, step: 1, value: 5 },
    { key: 'T', label: 'Time', unit: 'years', min: 1, max: 10, step: 1, value: 2 },
  ],
};

describe('explorers for any subject', () => {
  it('takes a formula explorer, and a change of one slider sent alone', () => {
    const first = validateBoardUpdate({ add: [interest] });
    expect(first.errors).toEqual([]);
    const board = applyBoardUpdate(EMPTY_BOARD, first.update);
    // Only the slider that changed, as the tutor sends it, or as values.
    for (const change of [{ vars: [{ key: 'P', value: 2000 }] }, { values: { P: 2000 } }]) {
      const { update, errors } = validateBoardUpdate({ add: [{ kind: 'formula_explorer', id: 'si', ...change }] }, board.blocks);
      expect(errors).toEqual([]);
      const after = applyBoardUpdate(board, update).blocks[0] as Extract<BoardBlock, { kind: 'formula_explorer' }>;
      expect(after.vars.map((v) => [v.key, v.value])).toEqual([
        ['P', 2000],
        ['R', 5],
        ['T', 2],
      ]);
      expect(after.formula).toBe('SI = P*R*T/100');
    }
  });

  it('tells the tutor what is wrong with an explorer it cannot show', () => {
    const { errors } = validateBoardUpdate({ add: [{ ...interest, formula: 'SI = P*R*N/100' }] });
    expect(errors[0]).toContain('"N" is not one of the sliders (P, R, T)');
    expect(validateBoardUpdate({ add: [{ kind: 'formula_explorer', id: 'x', formula: 'A = l*b' }] }).errors[0]).toContain('needs vars');
  });

  it('keeps a slider in its range and on its steps', () => {
    const { update } = validateBoardUpdate({ add: [{ ...interest, vars: [{ key: 'P', label: 'P', min: 0, max: 10000, step: 500, value: 12345 }, ...interest.vars.slice(1)] }] });
    const block = update.add![0] as Extract<BoardBlock, { kind: 'formula_explorer' }>;
    expect(block.vars[0].value).toBe(10000);
  });

  it('takes a graph explorer with x and its sliders', () => {
    const { update, errors } = validateBoardUpdate({
      add: [{ kind: 'graph_explorer', id: 'g', formulas: ['y = m*x + c'], vars: [{ key: 'm', min: -5, max: 5, step: 1, value: 2 }, { key: 'c', min: -5, max: 5, value: 1 }], xMin: -5, xMax: 5, yMin: -10, yMax: 10 }],
    });
    expect(errors).toEqual([]);
    expect(update.add![0]).toMatchObject({ kind: 'graph_explorer', formulas: ['y = m*x + c'], xMin: -5 });
    expect(validateBoardUpdate({ add: [{ kind: 'graph_explorer', id: 'g', formulas: ['y = k*x'], vars: [] }] }).errors[0]).toContain('"k" is not one of the sliders');
  });

  it('moves a process on a stage, and a sentence to another form, when only that is sent', () => {
    let board = applyBoardUpdate(EMPTY_BOARD, validateBoardUpdate({ add: [{ kind: 'process', id: 'p', stages: [{ label: 'Mouth', text: 'Teeth break food.' }, 'Stomach', 'Small intestine'] }] }).update);
    board = applyBoardUpdate(board, validateBoardUpdate({ add: [{ kind: 'process', id: 'p', stage: 2 }] }, board.blocks).update);
    expect(board.blocks).toEqual([{ kind: 'process', id: 'p', stages: [{ label: 'Mouth', text: 'Teeth break food.' }, { label: 'Stomach' }, { label: 'Small intestine' }], stage: 2 }]);
    // What happens at a stage is kept whatever the tutor calls it.
    const said = validateBoardUpdate({ add: [{ kind: 'process', id: 'q', stages: [{ label: 'Mouth', detail: 'Teeth break food.' }, { label: 'Stomach', description: 'Acid churns it.' }] }] }).update.add?.[0];
    expect(said).toMatchObject({ stages: [{ label: 'Mouth', text: 'Teeth break food.' }, { label: 'Stomach', text: 'Acid churns it.' }] });

    const words = (s: string) => s.split(' ').map((text) => ({ text, role: 'word' }));
    board = applyBoardUpdate(board, validateBoardUpdate({ add: [{ kind: 'sentence', id: 's', forms: [{ label: 'Active', words: words('She wrote it') }, { label: 'Passive', words: words('It was written by her') }] }] }).update);
    board = applyBoardUpdate(board, validateBoardUpdate({ add: [{ kind: 'sentence', id: 's', form: 2 }] }, board.blocks).update);
    expect(board.blocks[1]).toMatchObject({ kind: 'sentence', form: 2 });
    expect((board.blocks[1] as Extract<BoardBlock, { kind: 'sentence' }>).forms).toHaveLength(2);
  });

  it('takes sort and order activities, and keeps them at the bottom like a question', () => {
    const { update, errors } = validateBoardUpdate({
      add: [
        { kind: 'sort', id: 'q1', text: 'Sort these', groups: [{ name: 'Living', items: ['Dog', 'Tree', 'Car'] }, { name: 'Non-living', items: ['Rock', 'Car'] }] },
        { kind: 'order', id: 'q2', items: ['Seed', 'Seedling', 'Plant', 'Seed'] },
      ],
    });
    expect(errors).toEqual([]);
    // An item put in both groups cannot be sorted, so it is left out; an item twice in an order once.
    expect(update.add![0]).toEqual({ kind: 'sort', id: 'q1', text: 'Sort these', groups: [{ name: 'Living', items: ['Dog', 'Tree'] }, { name: 'Non-living', items: ['Rock'] }] });
    expect(update.add![1]).toEqual({ kind: 'order', id: 'q2', items: ['Seed', 'Seedling', 'Plant'] });
    let board = applyBoardUpdate(EMPTY_BOARD, update);
    board = applyBoardUpdate(board, { add: [{ kind: 'notes', id: 'n', points: ['A line'] }] });
    expect(board.blocks.map((b) => b.id)).toEqual(['n', 'q1', 'q2']);
    expect(validateBoardUpdate({ add: [{ kind: 'order', id: 'o', items: ['A', 'B'] }] }).errors[0]).toContain('needs 3 to 7 items');
  });

  it('knows the names the model gives them, and that "process" is no longer a flow', () => {
    const { update } = validateBoardUpdate({
      add: [
        { kind: 'calculator', id: 'a', formula: 'A = l*b', vars: [{ key: 'l', min: 1, max: 10 }, { key: 'b', min: 1, max: 10 }] },
        { kind: 'sequence', id: 'b', items: ['One', 'Two'] },
        { kind: 'classify', id: 'c', groups: [{ name: 'Odd', items: ['1', '3'] }, { name: 'Even', items: ['2'] }] },
      ],
    });
    expect(update.add!.map((b) => b.kind)).toEqual(['formula_explorer', 'flow', 'sort']);
  });

  it('tells the tutor how to make each one', () => {
    const text = JSON.stringify(WHITEBOARD_TOOL);
    for (const kind of ['formula_explorer', 'graph_explorer', 'process', 'sentence', 'sort', 'order']) expect(text).toContain(`"${kind}"`);
    expect(text).toContain('SI = P*R*T/100');
  });
});

describe('a graph explorer sent without everything', () => {
  it('finds its curve in its caption, drops sliders nothing uses, and sizes its axes', () => {
    // As a tutor sent it in a lesson: the curve only in the caption, one slider, one end of one axis.
    const { update, errors } = validateBoardUpdate({
      add: [{ kind: 'graph_explorer', id: 'g', caption: 'Graph of y = x² - x - 2', yMin: -5, vars: [{ key: 'a', label: 'Value', min: -2, max: 2, step: 0.1, value: 1 }] }],
    });
    expect(errors).toEqual([]);
    const g = update.add?.[0];
    expect(g).toMatchObject({ kind: 'graph_explorer', formulas: ['y = x² - x - 2'], vars: [], xMin: -5, xMax: 5, yMin: -5 });
    // At x = -5 the curve is at 28: the top is above it.
    expect(g && 'yMax' in g ? g.yMax : 0).toBeGreaterThanOrEqual(28);
  });

  it('says plainly what is missing when there is no curve anywhere', () => {
    const { errors } = validateBoardUpdate({ add: [{ kind: 'graph_explorer', id: 'g', caption: 'The zeroes of a polynomial' }] });
    expect(errors.join(' ')).toContain('Send it again with formulas.');
  });

  it('takes the curve from the words before what follows it', () => {
    const { update } = validateBoardUpdate({ add: [{ kind: 'graph_explorer', id: 'g', title: 'Cost: y = 20x + 50 for each hour' }] });
    expect(update.add?.[0]).toMatchObject({ formulas: ['y = 20x + 50'] });
  });
});
