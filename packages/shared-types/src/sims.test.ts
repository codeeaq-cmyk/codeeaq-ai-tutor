import { describe, expect, it } from 'vitest';
import { applyBoardUpdate, EMPTY_BOARD, validateBoardUpdate, WHITEBOARD_TOOL } from './board.js';
import { cleanSimValues, SIMS, simFromValues, simName, simsForGoals, simValues, simValueText } from './sims.js';

describe('explorers', () => {
  it('knows an explorer by its name or by what the tutor may call it', () => {
    expect(simName('force')).toBe('force');
    expect(simName("Newton's second law".replace("'", ''))).toBe('force');
    expect(simName('Ohms law')).toBe('ohm');
    expect(simName('dispersion')).toBe('prism');
    expect(simName('convex-lens')).toBe('lens');
    expect(simName('volcano')).toBeUndefined();
    expect(simName(7)).toBeUndefined();
  });

  it('keeps values on a step and in range, takes an option by name, and drops what it does not have', () => {
    expect(cleanSimValues('force', { force: 23, mass: 500, speed: 3 })).toEqual({ force: 25, mass: 50 });
    expect(cleanSimValues('ohm', { voltage: 5 })).toEqual({ voltage: 4.5 });
    expect(cleanSimValues('refraction', { material: 'diamond', angle: '30' })).toEqual({ material: 2, angle: 30 });
    expect(cleanSimValues('prism', { light: 'red' })).toEqual({ light: 1 });
    expect(cleanSimValues('prism', { light: 'white' })).toEqual({ light: 0 });
    expect(cleanSimValues('lens', { colour: 'red' })).toBeUndefined();
    expect(cleanSimValues('lens', null)).toBeUndefined();
  });

  it('fills the values not given with where each starts, and writes a value as the student reads it', () => {
    expect(simValues('force', { mass: 20 })).toEqual({ force: 20, mass: 20 });
    const [angle, material] = SIMS.refraction.vars;
    expect(simValueText(angle, 40)).toBe('40°');
    expect(simValueText(material, 2)).toBe('Diamond');
    expect(simValueText(SIMS.ohm.vars[0], 4.5)).toBe('4.5 V');
  });

  it('puts an explorer on the board from what the tutor sends, with its values beside the rest or in their own object', () => {
    const { update, errors } = validateBoardUpdate({
      add: [
        { kind: 'sim', id: 'push', sim: 'trolley', force: 40 },
        { kind: 'simulation', id: 'bulb', name: 'ohm', values: { resistance: 6 }, caption: 'Change one thing at a time' },
        { kind: 'sim', id: 'bad', sim: 'volcano' },
      ],
    });
    expect(update.add).toEqual([
      { kind: 'sim', id: 'push', sim: 'force', values: { force: 40 } },
      { kind: 'sim', id: 'bulb', sim: 'ohm', values: { resistance: 6 }, caption: 'Change one thing at a time' },
    ]);
    expect(errors).toHaveLength(1);
  });

  it('moves the same explorer to new values, keeping those it was not sent, even under a new id', () => {
    let board = applyBoardUpdate(EMPTY_BOARD, { add: [{ kind: 'sim', id: 'push', sim: 'force', values: { force: 20, mass: 10 } }] });
    board = applyBoardUpdate(board, { add: [{ kind: 'sim', id: 'push', sim: 'force', values: { mass: 20 } }] });
    expect(board.blocks).toEqual([{ kind: 'sim', id: 'push', sim: 'force', values: { force: 20, mass: 20 } }]);
    board = applyBoardUpdate(board, { add: [{ kind: 'sim', id: 'push2', sim: 'force', values: { force: 40 } }] });
    expect(board.blocks).toEqual([{ kind: 'sim', id: 'push', sim: 'force', values: { force: 40, mass: 20 } }]);
    expect(board.born).toEqual({ push: 3 });
  });

  it('takes a change sent without the explorer name as the explorer it is meant for', () => {
    expect(simFromValues({ voltage: 9 })).toBe('ohm');
    expect(simFromValues({ angle: 40, material: 2 })).toBe('refraction');
    expect(simFromValues({ angle: 40 })).toBeUndefined();
    expect(simFromValues({ xLabel: 'v9' })).toBeUndefined();
    // As the tutor sent it in a live lesson: the same id, only the value that changed.
    const onBoard = [{ kind: 'sim' as const, id: 'sim1', sim: 'prism' as const, values: { angle: 50 } }];
    const { update, errors } = validateBoardUpdate({ add: [{ kind: 'sim', id: 'sim1', values: { angle: 65 }, xLabel: 'v9' }, { kind: 'sim', id: 'sim2', values: { voltage: 9 } }] }, onBoard);
    expect(errors).toEqual([]);
    expect(update.add).toEqual([
      { kind: 'sim', id: 'sim1', sim: 'prism', values: { angle: 65 } },
      { kind: 'sim', id: 'sim2', sim: 'ohm', values: { voltage: 9 } },
    ]);
    // With nothing to go on, it is still skipped and the tutor is told.
    expect(validateBoardUpdate({ add: [{ kind: 'sim', id: 'sim9', values: { angle: 30 } }] }).errors).toHaveLength(1);
  });

  it('finds the explorer a goal is about, once, and none for ideas it does not show', () => {
    expect(simsForGoals(['State Newton\'s second law', 'Use F = ma in problems'])).toEqual([{ goal: 1, sim: 'force' }]);
    expect(simsForGoals(['How current depends on the potential difference'])).toEqual([{ goal: 1, sim: 'ohm' }]);
    expect(simsForGoals(['Dispersion of white light by a glass prism'])).toEqual([{ goal: 1, sim: 'prism' }]);
    expect(simsForGoals(['Laws of refraction', 'Image formed by a convex lens'])).toEqual([{ goal: 1, sim: 'refraction' }, { goal: 2, sim: 'lens' }]);
    expect(simsForGoals(['Images formed by a convex mirror', 'Resistors in series', 'Photosynthesis'])).toEqual([]);
  });

  it('puts an explorer above a question already at the bottom of the page', () => {
    let board = applyBoardUpdate(EMPTY_BOARD, { add: [{ kind: 'choice', id: 'q', text: 'Which goes faster?', options: ['A', 'B'] }] });
    board = applyBoardUpdate(board, { add: [{ kind: 'sim', id: 'push', sim: 'force' }] });
    expect(board.blocks.map((b) => b.id)).toEqual(['push', 'q']);
  });

  it('tells the tutor every explorer, what it shows and what it can be set to', () => {
    const text = JSON.stringify(WHITEBOARD_TOOL);
    for (const name of Object.keys(SIMS)) expect(text).toContain(`\\"${name}\\"`);
    expect(text).toContain('material 0 Water, 1 Glass, 2 Diamond');
    expect(text).toContain('force 0 to 50 N');
  });
});
