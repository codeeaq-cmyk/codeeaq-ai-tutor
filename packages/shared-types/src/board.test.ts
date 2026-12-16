import { describe, expect, it } from 'vitest';
import { applyBoardUpdate, EMPTY_BOARD, startTopic, validateBoardUpdate, type DiagramShape } from './board.js';
import {
  bestAttempt,
  chapterMastery,
  emptyModuleProgress,
  moduleState,
  parseAnswer,
  parseProgressUpdate,
  type ChapterProgress,
} from './lesson.js';
import { parseProfile } from './profile.js';
import { DEFAULT_TUTOR, TUTORS, tutorFor } from './tutors.js';

describe('validateBoardUpdate', () => {
  it('keeps valid blocks and reports invalid ones', () => {
    const { update, errors } = validateBoardUpdate({
      clear: true,
      add: [
        { kind: 'heading', id: 'h1', text: 'Ohm’s law' },
        { kind: 'math', id: 'm1', latex: 'V = IR' },
        { kind: 'script', id: 'x', code: 'alert(1)' },
        { kind: 'text', id: 't1' },
      ],
    });
    expect(update.clear).toBe(true);
    expect(update.add?.map((b) => b.id)).toEqual(['h1', 'm1']);
    expect(errors).toHaveLength(2);
  });

  it('takes a choice of two to four different answers, under the names models use for it', () => {
    const { update, errors } = validateBoardUpdate({
      add: [
        { kind: 'choice', id: 'q1', text: 'Where does the carbon come from?', options: ['Carbon dioxide', 'The soil', 'Carbon dioxide', 'Water'] },
        { kind: 'mcq', id: 'q2', question: 'Which is a conductor?', choices: ['Copper', 'Rubber'] },
        { kind: 'choice', id: 'q3', options: ['Only one'] },
      ],
    });
    expect(update.add).toEqual([
      { kind: 'choice', id: 'q1', text: 'Where does the carbon come from?', options: ['Carbon dioxide', 'The soil', 'Water'] },
      { kind: 'choice', id: 'q2', text: 'Which is a conductor?', options: ['Copper', 'Rubber'] },
    ]);
    expect(errors).toHaveLength(1);
  });

  it('keeps the title of a list, and writes a quote the model escaped as a plain quote', () => {
    const { update } = validateBoardUpdate({
      add: [
        { kind: 'list', id: 'ex', title: 'Example problem', items: ['$Q = 10$ C', '$t = 5$ s'], ordered: true },
        { kind: 'notes', id: 'n', points: ["V equals I R for Ohm\\'s law.", 'He said \\"stop\\".'] },
      ],
    });
    expect(update.add).toEqual([
      { kind: 'list', id: 'ex', title: 'Example problem', items: ['$Q = 10$ C', '$t = 5$ s'], ordered: true },
      { kind: 'notes', id: 'n', title: undefined, points: ["V equals I R for Ohm's law.", 'He said "stop".'] },
    ]);
  });

  it('clamps diagram shapes to the canvas and drops unknown colours', () => {
    const { update } = validateBoardUpdate({
      add: [
        {
          kind: 'diagram',
          id: 'd1',
          shapes: [
            { type: 'circle', x: 9999, y: -5, r: 40, color: 'javascript:alert(1)' },
            { type: 'pie', x: 100, y: 100, r: 50, parts: 4, shaded: 9 },
            { type: 'image', href: 'http://evil' },
          ],
        },
      ],
    });
    const diagram = update.add?.[0];
    expect(diagram).toEqual({
      kind: 'diagram',
      id: 'd1',
      shapes: [
        { type: 'circle', x: 400, y: 0, r: 40 },
        { type: 'pie', x: 100, y: 100, r: 50, parts: 4, shaded: 4 },
      ],
    });
  });

  it('draws a polygon sent with a place and no corners as a triangle, or an even shape with its sides', () => {
    const { update } = validateBoardUpdate({
      add: [
        {
          kind: 'diagram',
          id: 'prism',
          shapes: [
            { type: 'polygon', x: 80, y: 20, color: 'indigo' },
            { type: 'polygon', x: 200, y: 40, w: 60, h: 60, sides: 4 },
            { type: 'polygon', color: 'red' },
          ],
        },
      ],
    });
    const shapes = update.add?.[0]?.kind === 'diagram' ? update.add[0].shapes : [];
    expect(shapes[0]).toEqual({ type: 'polygon', points: [{ x: 130, y: 20 }, { x: 80, y: 120 }, { x: 180, y: 120 }], color: 'indigo' });
    expect(shapes[1]).toMatchObject({ type: 'polygon', points: [{ x: 230, y: 40 }, { x: 260, y: 70 }, { x: 230, y: 100 }, { x: 200, y: 70 }] });
    expect(shapes).toHaveLength(2);
  });

  it('has a pen for each colour of the spectrum, and knows purple as violet', () => {
    const rays = ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'Purple'].map((color, i) => ({
      type: 'line',
      x1: 200,
      y1: 100,
      x2: 380,
      y2: 40 + i * 20,
      arrow: true,
      color,
    }));
    const { update } = validateBoardUpdate({ add: [{ kind: 'diagram', id: 'prism', shapes: rays }] });
    const shapes = update.add?.[0]?.kind === 'diagram' ? update.add[0].shapes : [];
    expect(shapes.map((s) => s.color)).toEqual(['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet']);
  });

  it('replaces unsafe ids and pads table rows to the header width', () => {
    const { update } = validateBoardUpdate({
      add: [{ kind: 'table', id: '<img onerror>', headers: ['a', 'b'], rows: [['1'], ['2', '3', '4']] }],
    });
    const table = update.add?.[0];
    expect(table?.id).toMatch(/^b\d+$/);
    expect(table).toMatchObject({ rows: [['1', ''], ['2', '3']] });
  });

  it('keeps a "why" callout and falls back to a tip for unknown tones', () => {
    const { update } = validateBoardUpdate({
      add: [
        { kind: 'callout', id: 'w', tone: 'why', text: 'Current is what charges your phone.' },
        { kind: 'callout', id: 'x', tone: 'shouting', text: 'Hello' },
      ],
    });
    expect(update.add).toEqual([
      { kind: 'callout', id: 'w', tone: 'why', text: 'Current is what charges your phone.' },
      { kind: 'callout', id: 'x', tone: 'tip', text: 'Hello' },
    ]);
  });

  it('accepts common near-miss block names and fields', () => {
    const { update, errors } = validateBoardUpdate({
      add: [
        { kind: 'formula', id: 'f', text: 'E = mc^2' },
        { kind: 'steps', id: 's', items: ['one', 'two'] },
        { kind: 'definition', id: 'd', text: 'A fraction is part of a whole.' },
      ],
    });
    expect(errors).toEqual([]);
    expect(update.add).toEqual([
      { kind: 'math', id: 'f', latex: 'E = mc^2' },
      { kind: 'list', id: 's', items: ['one', 'two'], ordered: true },
      { kind: 'callout', id: 'd', text: 'A fraction is part of a whole.', tone: 'remember' },
    ]);
  });

  it('no longer takes pictures searched for on the web', () => {
    const { update, errors } = validateBoardUpdate({ add: [{ kind: 'image', id: 'i1', query: 'insect anatomy diagram' }, { kind: 'photo', id: 'i2', query: 'honey bee' }] });
    expect(update.add).toBeUndefined();
    expect(errors).toHaveLength(2);
  });

  it('sets kinds side by side in panels, each in its own box, with no pictures', () => {
    const { update, errors } = validateBoardUpdate({
      add: [
        {
          kind: 'panels',
          id: 'heat',
          panels: [
            { title: 'Conduction', picture: '🔥', text: 'Heat passes along a solid.', color: 'red' },
            { title: 'Convection', picture: 'pot', text: 'Hot water rises, cool water sinks.' },
            { title: 'Radiation', picture: '☀️ the sun', color: 'pink' },
            { picture: '🧊' },
          ],
        },
        { kind: 'panels', id: 'one', panels: [{ title: 'Charging a phone', picture: '🔋' }] },
        { kind: 'panels', id: 'none', panels: [{ picture: '🔋' }] },
      ],
    });
    expect(update.add).toEqual([
      {
        kind: 'panels',
        id: 'heat',
        panels: [
          // Pictures are left out, and so is an unknown colour.
          { title: 'Conduction', text: 'Heat passes along a solid.', color: 'red' },
          { title: 'Convection', text: 'Hot water rises, cool water sinks.' },
          { title: 'Radiation' },
        ],
      },
      // One panel compares nothing, but is still a box with its name.
      { kind: 'panels', id: 'one', panels: [{ title: 'Charging a phone' }] },
    ]);
    // A panel with no title is left out, and a block left with no panel at all is refused.
    expect(errors).toHaveLength(1);
  });

  it('joins the steps of a process with arrows, and closes a cycle', () => {
    const { update } = validateBoardUpdate({
      add: [
        { kind: 'flow', id: 'grow', steps: ['Seed', { label: 'Seedling', picture: '🌱', then: 'weeks' }, { label: 'Tree', picture: '🌳', then: 'nothing follows' }], caption: 'How a plant grows' },
        { kind: 'cycle', id: 'water', steps: [{ label: 'Sea', picture: '🌊', then: 'evaporation' }, { label: 'Cloud', picture: '☁️', then: 'rain' }] },
        { kind: 'flow', id: 'short', steps: [{ label: 'Only one' }] },
      ],
    });
    expect(update.add).toEqual([
      // Nothing happens after the last step of a process that does not go round.
      { kind: 'flow', id: 'grow', steps: [{ label: 'Seed' }, { label: 'Seedling', then: 'weeks' }, { label: 'Tree' }], caption: 'How a plant grows' },
      { kind: 'flow', id: 'water', loop: true, steps: [{ label: 'Sea', then: 'evaporation' }, { label: 'Cloud', then: 'rain' }] },
    ]);
  });

  it('keeps the textbook words in a side note of their own, one term to a line', () => {
    const { update, errors } = validateBoardUpdate({
      add: [
        { kind: 'textbook', id: 'tb1', points: ['Electric current: the rate of flow of electric charge.'] },
        { kind: 'glossary', id: 'tb2', terms: [{ term: 'Ampere', meaning: 'the SI unit of electric current.' }, 'Coulomb: the SI unit of charge.'] },
        { kind: 'problem', id: 'p1', text: 'Your phone is at 20% by evening. How fast is its charge flowing out?' },
        { kind: 'callout', id: 'a1', tone: 'apply', text: 'A charger rated 2 A pushes 2 coulombs every second.' },
      ],
    });
    expect(errors).toEqual([]);
    expect(update.add).toEqual([
      { kind: 'textbook', id: 'tb1', points: ['Electric current: the rate of flow of electric charge.'] },
      { kind: 'textbook', id: 'tb2', points: ['Ampere: the SI unit of electric current.', 'Coulomb: the SI unit of charge.'] },
      { kind: 'callout', id: 'p1', tone: 'problem', text: 'Your phone is at 20% by evening. How fast is its charge flowing out?' },
      { kind: 'callout', id: 'a1', tone: 'apply', text: 'A charger rated 2 A pushes 2 coulombs every second.' },
    ]);
  });

  it('draws a flowchart from its boxes and the arrows between them', () => {
    const { update } = validateBoardUpdate({
      add: [
        {
          kind: 'flowchart',
          id: 'even',
          title: 'Is it even?',
          direction: 'across',
          boxes: [
            { id: 'start', text: 'Take a number', shape: 'round' },
            { id: 'ask', text: 'Divisible by 2?', shape: 'diamond' },
            { id: 'yes', text: 'Even', color: 'green' },
            'Odd',
            { id: 'ask', text: 'A second box with the same id' },
          ],
          edges: [
            { from: 'start', to: 'ask' },
            { source: 'ask', target: 'yes', label: 'yes' },
            { from: 'ask', to: 'n4', text: 'no' },
            { from: 'ask', to: 'yes' },
            { from: 'ask', to: 'ask' },
            { from: 'ask', to: 'nowhere' },
          ],
        },
        { kind: 'tree', id: 'lonely', nodes: ['Only one box'] },
      ],
    });
    expect(update.add).toEqual([
      {
        kind: 'chart',
        id: 'even',
        title: 'Is it even?',
        direction: 'right',
        nodes: [
          { id: 'start', text: 'Take a number', shape: 'round' },
          { id: 'ask', text: 'Divisible by 2?', shape: 'diamond' },
          { id: 'yes', text: 'Even', color: 'green' },
          { id: 'n4', text: 'Odd' },
          // A box whose id is taken gets its own.
          { id: 'n5', text: 'A second box with the same id' },
        ],
        // An arrow twice, to its own box, or to a box that is not there is dropped.
        links: [
          { from: 'start', to: 'ask' },
          { from: 'ask', to: 'yes', label: 'yes' },
          { from: 'ask', to: 'n4', label: 'no' },
        ],
      },
    ]);
  });

  it('puts what goes into a thing and what comes out of it on either side', () => {
    const { update, errors } = validateBoardUpdate({
      add: [
        {
          kind: 'labelled',
          id: 'photo',
          picture: '🌿',
          title: 'Leaf',
          labels: [{ text: 'Sunlight', picture: '☀️', side: 'left', arrow: 'in' }, { text: 'Oxygen', side: 'right', arrow: 'out' }, 'Water', { text: 'Glucose', arrow: 'sideways' }],
        },
        { kind: 'labelled', id: 'named', title: 'Parliament', labels: ['Lok Sabha', 'Rajya Sabha'] },
        { kind: 'labelled', id: 'alone', picture: '📜', title: 'The Rowlatt Act' },
        { kind: 'labelled', id: 'dam', picture: '🧱', labels: [{ text: 'River', arrow: 'in' }, { text: 'Power', arrow: 'out' }] },
        { kind: 'labelled', id: 'pond', picture: 'pond', labels: [{ text: 'Rain', arrow: 'in' }] },
        { kind: 'labelled', id: 'empty', labels: ['Nothing in the middle'] },
      ],
    });
    expect(update.add).toEqual([
      {
        kind: 'labelled',
        id: 'photo',
        title: 'Leaf',
        labels: [
          { text: 'Sunlight', side: 'left', arrow: 'in' },
          { text: 'Oxygen', side: 'right', arrow: 'out' },
          // Sides are taken by turns, and a plain line drawn, when nothing is said.
          { text: 'Water', side: 'left', arrow: 'none' },
          { text: 'Glucose', side: 'right', arrow: 'none' },
        ],
      },
      { kind: 'labelled', id: 'named', title: 'Parliament', labels: [{ text: 'Lok Sabha', side: 'left', arrow: 'none' }, { text: 'Rajya Sabha', side: 'right', arrow: 'none' }] },
      // A name makes a drawing by itself.
      { kind: 'labelled', id: 'alone', title: 'The Rowlatt Act', labels: [] },
      // A picture given as a word names the thing in the middle; unless told, what goes in stands on the left.
      { kind: 'labelled', id: 'pond', title: 'pond', labels: [{ text: 'Rain', side: 'left', arrow: 'in' }] },
    ]);
    // An emoji names nothing, so the dam has nothing in its middle; nor has the last.
    expect(errors).toHaveLength(2);
  });

  it('draws a picture of something as a box with its name, and drops one with no name', () => {
    const { update } = validateBoardUpdate({
      add: [
        {
          kind: 'diagram',
          id: 'rust',
          shapes: [
            { type: 'picture', x: 200, y: 20, picture: '⛓️', text: 'Metal Rust', label: 'none' },
            { type: 'picture', x: 100, y: 100, picture: 'battery', label: 'below' },
            { type: 'picture', x: 300, y: 100, text: '🔥' },
            { type: 'picture', x: 200, y: 100, picture: 'https://evil.example/x.png' },
            { type: 'picture', x: 200, y: 100, picture: 'a drawing of heat' },
          ],
        },
      ],
    });
    expect(update.add).toEqual([
      {
        kind: 'diagram',
        id: 'rust',
        shapes: [
          // Centred where the picture would have been, as wide as its name needs; never named "none" or "below".
          { type: 'rect', x: 148, y: 3, w: 104, h: 34, label: 'Metal Rust' },
          { type: 'rect', x: 60, y: 83, w: 80, h: 34, label: 'battery' },
        ],
      },
    ]);
  });

  it('draws a circle or box sent without its size at a middling size, and reads a kind given as "type"', () => {
    const { update, errors } = validateBoardUpdate({
      add: [
        {
          kind: 'diagram',
          id: 'd',
          shapes: [
            { type: 'circle', x: 200, y: 120, color: 'amber' },
            { type: 'rect', x: 50, y: 100, w: 100 },
            { type: 'rect', x: 250, y: 100 },
          ],
        },
        { type: 'choice', id: 'q', text: 'Which is shiny?', options: ['Sodium', 'Coal'] },
        // A question with answers to choose from, sent without its kind.
        { id: 'q2', tone: 'question', text: 'Which is a metal?', options: ['Iron', 'Sulphur'] },
      ],
    });
    expect(errors).toEqual([]);
    expect(update.add).toEqual([
      {
        kind: 'diagram',
        id: 'd',
        shapes: [
          { type: 'circle', x: 200, y: 120, r: 30, color: 'amber' },
          { type: 'rect', x: 50, y: 100, w: 100, h: 50 },
          { type: 'rect', x: 250, y: 100, w: 100, h: 50 },
        ],
      },
      { kind: 'choice', id: 'q', text: 'Which is shiny?', options: ['Sodium', 'Coal'] },
      { kind: 'choice', id: 'q2', text: 'Which is a metal?', options: ['Iron', 'Sulphur'] },
    ]);
  });

  it('takes emoji out of everything written on the board, but keeps symbols written as text', () => {
    const { update } = validateBoardUpdate({
      add: [
        { kind: 'heading', id: 'h', text: '🔋 Electric current ⚡' },
        { kind: 'notes', id: 'n', points: ['Charge flows 🌊 like water.', 'Heat → light ✅', '👩🏽‍🔬 Scientists measure it (in amperes 🇮🇳).'] },
        { kind: 'flow', id: 'f', steps: [{ label: '☀️ Sun' }, { label: 'Plant 🌱', then: 'grows ↔ shrinks' }] },
        { kind: 'text', id: 'only', text: '🔥🔥' },
      ],
    });
    expect(update.add).toEqual([
      { kind: 'heading', id: 'h', text: 'Electric current' },
      { kind: 'notes', id: 'n', points: ['Charge flows like water.', 'Heat → light', 'Scientists measure it (in amperes).'] },
      { kind: 'flow', id: 'f', steps: [{ label: 'Sun' }, { label: 'Plant' }] },
    ]);
  });

  it('takes the notes of a goal, under the names models reach for', () => {
    const { update } = validateBoardUpdate({
      add: [
        { kind: 'notes', id: 'n1', points: ['Current is the rate of flow of charge.', '', 'Its unit is the ampere.'], title: 'Electric current' },
        { kind: 'summary', id: 'n2', items: ['One point.'] },
        { kind: 'notes', id: 'n3', text: 'First line.\nSecond line.' },
        { kind: 'notes', id: 'n4' },
      ],
    });
    expect(update.add).toEqual([
      { kind: 'notes', id: 'n1', points: ['Current is the rate of flow of charge.', 'Its unit is the ampere.'], title: 'Electric current' },
      { kind: 'notes', id: 'n2', points: ['One point.'] },
      { kind: 'notes', id: 'n3', points: ['First line.', 'Second line.'] },
    ]);
  });

  it('fits the axes of a graph to its points when no range is given', () => {
    const { update } = validateBoardUpdate({
      add: [
        { kind: 'graph', id: 'g', series: [{ points: [{ x: 1, y: 100 }, { x: 4, y: 10 }] }] },
        { kind: 'graph', id: 'flat', xMin: 5, xMax: 5, yMin: 0, yMax: 0, series: [{ points: [{ x: 3, y: 2 }] }] },
        { kind: 'graph', id: 'none' },
      ],
    });
    expect(update.add).toMatchObject([
      { kind: 'graph', id: 'g', xMin: 0, xMax: 4, yMin: 0, yMax: 100 },
      { kind: 'graph', id: 'flat', xMin: 2, xMax: 4, yMin: 1, yMax: 3 },
    ]);
  });

  it('rejects impossible ranges', () => {
    expect(validateBoardUpdate({ add: [{ kind: 'number_line', id: 'n', min: 5, max: 1 }] }).update.add).toBeUndefined();
    expect(
      validateBoardUpdate({ add: [{ kind: 'graph', id: 'g', xMin: 0, xMax: 0, yMin: 0, yMax: 1, series: [] }] }).update.add,
    ).toBeUndefined();
  });
});

describe('applyBoardUpdate', () => {
  const two = applyBoardUpdate(EMPTY_BOARD, {
    add: [
      { kind: 'text', id: 'a', text: 'one' },
      { kind: 'text', id: 'b', text: 'two' },
    ],
    highlight: 'a',
  });

  it('removes, replaces by id and highlights', () => {
    const board = applyBoardUpdate(two, { add: [{ kind: 'text', id: 'b', text: 'TWO' }], remove: ['a'] });
    expect(board).toMatchObject({ blocks: [{ kind: 'text', id: 'b', text: 'TWO' }], highlight: null });
  });

  it('puts blocks sent together in reading order: heading, problem, drawing, what explains it, question', () => {
    const board = applyBoardUpdate(EMPTY_BOARD, {
      add: [
        { kind: 'notes', id: 'notes', points: ['Charge flows round a loop.'] },
        { kind: 'choice', id: 'q', text: 'Which way?', options: ['Round', 'Back'] },
        { kind: 'flow', id: 'loop', steps: [{ label: 'Cell' }, { label: 'Bulb' }] },
        { kind: 'callout', id: 'apply', tone: 'apply', text: 'A torch.' },
        { kind: 'callout', id: 'puzzle', tone: 'problem', text: 'Why does the bulb light?' },
        { kind: 'heading', id: 'h', text: 'A circuit' },
        { kind: 'math', id: 'm', latex: 'I = Q/t' },
      ],
    });
    expect(board.blocks.map((b) => b.id)).toEqual(['h', 'puzzle', 'loop', 'notes', 'apply', 'm', 'q']);
    // What is on the board already keeps its place, and something new goes under
    // it, but above the question at the bottom, which stays last.
    const next = applyBoardUpdate(board, {
      add: [
        { kind: 'notes', id: 'notes', points: ['Charge flows round a loop.', 'A break stops it.'] },
        { kind: 'diagram', id: 'd', shapes: [{ type: 'line', x1: 0, y1: 0, x2: 10, y2: 10 }] },
        { kind: 'textbook', id: 'tb', points: ['Circuit: a closed path for current.'] },
      ],
    });
    expect(next.blocks.map((b) => b.id)).toEqual(['h', 'puzzle', 'loop', 'notes', 'apply', 'm', 'd', 'tb', 'q']);
    // A new question goes under the one before it.
    const asked = applyBoardUpdate(next, { add: [{ kind: 'callout', id: 'q2', tone: 'question', text: 'Why a loop?' }] });
    expect(asked.blocks.map((b) => b.id).slice(-2)).toEqual(['q', 'q2']);
  });

  it('grows a drawing sent again under a new id, instead of drawing a second copy of it', () => {
    const prism: DiagramShape = { type: 'polygon', points: [{ x: 150, y: 20 }, { x: 50, y: 180 }, { x: 250, y: 180 }] };
    const name: DiagramShape = { type: 'text', x: 110, y: 190, text: 'Glass prism' };
    const white: DiagramShape = { type: 'line', x1: 10, y1: 100, x2: 105, y2: 100, arrow: true };
    const red: DiagramShape = { type: 'line', x1: 105, y1: 100, x2: 190, y2: 85, color: 'red' };
    const one = applyBoardUpdate(EMPTY_BOARD, {
      add: [
        { kind: 'diagram', id: 'prism1', shapes: [prism, name] },
        { kind: 'notes', id: 'n', points: ['A prism splits light.'] },
      ],
    });
    const two = applyBoardUpdate(one, { add: [{ kind: 'diagram', id: 'prism1a', shapes: [prism, name, white, red] }], highlight: 'prism1a' });
    expect(two.blocks.map((b) => b.id)).toEqual(['prism1', 'n']);
    expect(two.blocks[0]).toEqual({ kind: 'diagram', id: 'prism1', shapes: [prism, name, white, red] });
    expect(two.highlight).toBe('prism1');
    expect(two.born?.prism1).toBe(2);
    // The new id still names it; a drawing of something else is a drawing of its own.
    const three = applyBoardUpdate(two, { add: [{ kind: 'diagram', id: 'eye', shapes: [{ type: 'circle', x: 200, y: 120, r: 50 }] }], remove: ['prism1a'] });
    expect(three.blocks.map((b) => b.id)).toEqual(['n', 'eye']);
    expect(three.alias).toBeUndefined();
  });

  it('grows notes sent again under a new id with a line more, instead of writing them twice', () => {
    const one = applyBoardUpdate(EMPTY_BOARD, { add: [{ kind: 'notes', id: 'notes1', points: ['A prism has two slanted faces.'] }] });
    const two = applyBoardUpdate(one, { add: [{ kind: 'notes', id: 'notes1a', points: ['A prism has two slanted faces.', 'Light bends at each face.'] }] });
    expect(two.blocks).toEqual([{ kind: 'notes', id: 'notes1', points: ['A prism has two slanted faces.', 'Light bends at each face.'] }]);
    expect(two.kept?.notes1).toBe(1);
    // Notes about something else are notes of their own.
    const three = applyBoardUpdate(two, { add: [{ kind: 'notes', id: 'notes2', points: ['Deviation is how far the ray turns.'] }] });
    expect(three.blocks.map((b) => b.id)).toEqual(['notes1', 'notes2']);
  });

  it('grows the textbook side note a line at a time, as it does notes', () => {
    const one = applyBoardUpdate(EMPTY_BOARD, { add: [{ kind: 'textbook', id: 'tb', points: ['Current: the rate of flow of charge.'] }] });
    // Sent again with only its new line, the side note keeps the line it had.
    const two = applyBoardUpdate(one, { add: [{ kind: 'textbook', id: 'tb', points: ['Ampere: the SI unit of current.'] }] });
    expect(two.blocks).toEqual([{ kind: 'textbook', id: 'tb', points: ['Current: the rate of flow of charge.', 'Ampere: the SI unit of current.'] }]);
    expect(two.kept?.tb).toBe(1);
  });

  it('counts the wipes, so the board knows when to turn to a clean page', () => {
    expect(two.wipes ?? 0).toBe(0);
    const wiped = applyBoardUpdate(two, { clear: true, add: [{ kind: 'heading', id: 'h', text: 'Next' }] });
    expect(wiped.wipes).toBe(1);
    // Asking to wipe with nothing to show waits, and the wipe counts once it happens.
    const waiting = applyBoardUpdate(wiped, { clear: true });
    expect(waiting.wipes).toBe(1);
    expect(applyBoardUpdate(waiting, { add: [{ kind: 'text', id: 't', text: 'new' }] }).wipes).toBe(2);
    // Wiping a board with nothing on it is no wipe at all.
    expect(applyBoardUpdate(EMPTY_BOARD, { clear: true, add: [{ kind: 'text', id: 't', text: 'x' }] }).wipes).toBe(0);
    expect(startTopic(wiped, 0).wipes).toBe(1);
  });

  it('clears and writes the new content in one call', () => {
    const board = applyBoardUpdate(two, { clear: true, add: [{ kind: 'heading', id: 'h', text: 'Recap' }] });
    expect(board).toMatchObject({ blocks: [{ kind: 'heading', id: 'h', text: 'Recap' }], highlight: null });
    expect(board.clearPending).toBeUndefined();
  });

  it('remembers which update put each block there, so blocks that came together are drawn in turn', () => {
    expect(two.born).toEqual({ a: 1, b: 1 });
    // Pointing at a block draws nothing new.
    const pointed = applyBoardUpdate(two, { highlight: 'b' });
    expect(pointed.born).toEqual({ a: 1, b: 1 });
    // A block that is replaced is drawn afresh; one that is removed is forgotten.
    const next = applyBoardUpdate(pointed, { add: [{ kind: 'text', id: 'b', text: 'TWO' }, { kind: 'text', id: 'c', text: 'three' }], remove: ['a'] });
    expect(next.born).toEqual({ b: 2, c: 2 });
    // A cleared board goes on counting, so a block with an old id is still new.
    const wiped = applyBoardUpdate(next, { clear: true, add: [{ kind: 'text', id: 'b', text: 'again' }] });
    expect(wiped.born).toEqual({ b: 3 });
  });

  it('never leaves the board blank: a clear with nothing to show waits for the next content', () => {
    const held = applyBoardUpdate(two, { clear: true });
    expect(held.blocks.map((b) => b.id)).toEqual(['a', 'b']);
    expect(held.clearPending).toBe(true);
    // Pointing at something does not use up the pending clear.
    expect(applyBoardUpdate(held, { highlight: 'b' }).clearPending).toBe(true);
    const next = applyBoardUpdate(held, { add: [{ kind: 'heading', id: 'h', text: 'Next idea' }] });
    expect(next).toMatchObject({ blocks: [{ kind: 'heading', id: 'h', text: 'Next idea' }], highlight: null });
    expect(next.clearPending).toBeUndefined();
  });

  it('adds to the notes line by line, and knows which lines were there already', () => {
    const one = applyBoardUpdate(EMPTY_BOARD, { add: [{ kind: 'notes', id: 'n', points: ['First.'] }] });
    expect(one.kept).toEqual({ n: 0 });
    // Sent again with everything so far and one more line.
    const twoLines = applyBoardUpdate(one, { add: [{ kind: 'notes', id: 'n', points: ['First.', 'Second.'] }] });
    expect(twoLines.blocks).toEqual([{ kind: 'notes', id: 'n', points: ['First.', 'Second.'] }]);
    expect(twoLines.kept).toEqual({ n: 1 });
    // Sent again with only the new line: the earlier ones are not lost.
    const three = applyBoardUpdate(twoLines, { add: [{ kind: 'notes', id: 'n', points: ['Third.'] }] });
    expect(three.blocks).toEqual([{ kind: 'notes', id: 'n', points: ['First.', 'Second.', 'Third.'] }]);
    expect(three.kept).toEqual({ n: 2 });
    // A list that is sent again with more items is written from where it stopped; one that changed is written afresh.
    const list = applyBoardUpdate(EMPTY_BOARD, { add: [{ kind: 'list', id: 'l', items: ['a', 'b'] }] });
    expect(applyBoardUpdate(list, { add: [{ kind: 'list', id: 'l', items: ['a', 'b', 'c'] }] }).kept).toEqual({ l: 2 });
    expect(applyBoardUpdate(list, { add: [{ kind: 'list', id: 'l', items: ['x', 'b'] }] }).kept).toEqual({ l: 0 });
  });

  it('wipes the board for a new topic, keeping what was already put up for it', () => {
    const old = applyBoardUpdate(EMPTY_BOARD, { add: [{ kind: 'heading', id: 'h1', text: 'Goal one' }, { kind: 'notes', id: 'n1', points: ['A note.'] }], highlight: 'h1' });
    // The new topic is announced before anything is drawn for it: the wipe waits for the first block.
    const waiting = startTopic(old, old.updates ?? 0);
    expect(waiting.blocks).toHaveLength(2);
    expect(waiting.clearPending).toBe(true);
    const next = applyBoardUpdate(waiting, { add: [{ kind: 'heading', id: 'h2', text: 'Goal two' }] });
    expect(next.blocks.map((b) => b.id)).toEqual(['h2']);
    // …or after its first blocks have gone up in the same turn: those stay, and the rest goes.
    const drawn = applyBoardUpdate(old, { add: [{ kind: 'heading', id: 'h2', text: 'Goal two' }] });
    const wiped = startTopic(drawn, old.updates ?? 0);
    expect(wiped.blocks.map((b) => b.id)).toEqual(['h2']);
    expect(wiped.highlight).toBeNull();
    expect(wiped.clearPending).toBeUndefined();
    // With nothing older on it, the board is left alone.
    expect(startTopic(wiped, old.updates ?? 0)).toBe(wiped);
  });

  it('has nothing to hold back when the board is already empty', () => {
    const board = applyBoardUpdate(EMPTY_BOARD, { clear: true });
    expect(board).toMatchObject(EMPTY_BOARD);
    expect(board.clearPending).toBeUndefined();
  });
});

describe('lesson tool arguments', () => {
  it('parses progress and answers defensively', () => {
    expect(parseProgressUpdate({ goal: 2, status: 'understood' }, 3)).toEqual({ index: 1, status: 'understood' });
    expect(parseProgressUpdate({ goal: 4, status: 'understood' }, 3)).toBeNull();
    expect(parseProgressUpdate({ goal: 1, status: 'done' }, 3)).toBeNull();
    expect(parseAnswer({ correct: false, mistake: 'mixed up I and R' }, 3)).toEqual({ correct: false, mistake: 'mixed up I and R' });
    expect(parseAnswer({ correct: 'yes' }, 3)).toBeNull();
    // The goal an answer was about is kept only when it exists in the module.
    expect(parseAnswer({ goal: 2, correct: true, mistake: 'ignored when right' }, 3)).toEqual({ correct: true, index: 1 });
    expect(parseAnswer({ goal: 9, correct: false }, 3)).toEqual({ correct: false });
  });
});

describe('module progress', () => {
  it('moves from new to learning to quiz-ready to passed, keeping the best attempt', () => {
    const m = emptyModuleProgress(2);
    expect(moduleState(undefined)).toBe('new');
    expect(moduleState(m)).toBe('new');
    expect(moduleState({ ...m, goals: ['learning', 'todo'] })).toBe('learning');
    expect(moduleState({ ...m, learned: true })).toBe('quiz-ready');
    const failed = { ...m, attempts: [{ score: 2, total: 5, at: 1 }] };
    expect(moduleState(failed)).toBe('quiz-ready');
    const passed = { ...failed, attempts: [...failed.attempts, { score: 4, total: 5, at: 2 }, { score: 3, total: 5, at: 3 }] };
    expect(moduleState(passed)).toBe('passed');
    expect(bestAttempt(passed)).toEqual({ score: 4, total: 5, at: 2 });
  });

  it('measures chapter mastery as the share of modules passed', () => {
    const plan = { modules: [{ id: 'a', title: 'A', goals: ['x'] }, { id: 'b', title: 'B', goals: ['y'] }] };
    const progress: ChapterProgress = {
      plan,
      modules: { a: { ...emptyModuleProgress(1), attempts: [{ score: 5, total: 5, at: 1 }] } },
      updatedAt: 1,
    };
    expect(chapterMastery(progress)).toBe(0.5);
    expect(chapterMastery(undefined)).toBe(0);
  });
});

describe('parseProfile', () => {
  it('requires a stream only for classes 11 and 12', () => {
    expect(parseProfile({ board: 'cbse', classLevel: 10, language: 'en', stream: 'commerce' })).toEqual({
      board: 'cbse',
      classLevel: 10,
      language: 'en',
    });
    expect(parseProfile({ board: 'cbse', classLevel: 12, language: 'en' })).toBeNull();
    expect(parseProfile({ board: 'nope', classLevel: 10, language: 'en' })).toBeNull();
  });

  it('keeps the chosen tutor when it is one of the tutors', () => {
    expect(parseProfile({ board: 'cbse', classLevel: 12, stream: 'commerce', language: 'hi', tutor: 'kabir' })).toEqual({
      board: 'cbse',
      classLevel: 12,
      stream: 'commerce',
      language: 'hi',
      tutor: 'kabir',
    });
    expect(parseProfile({ board: 'cbse', classLevel: 10, language: 'en', tutor: 'someone' })).toEqual({ board: 'cbse', classLevel: 10, language: 'en' });
  });

  it('has a tutor for any id, and a different voice for each tutor', () => {
    expect(tutorFor('meera').name).toBe('Meera');
    expect(tutorFor(undefined).id).toBe(DEFAULT_TUTOR);
    expect(new Set(TUTORS.map((t) => t.voice)).size).toBe(TUTORS.length);
  });
});
