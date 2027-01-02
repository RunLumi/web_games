import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import {
  boardFragment,
  BoardError,
  canHoldNote,
  createOwn,
  jumpsText,
  LINK_PREFIX,
  loosenNotes,
  notesText,
  numberNotes,
  readBoard,
  readJumps,
  readNotes,
} from '../src/apps/snakes-and-ladders/board-link.ts';
import {
  answer,
  averageThrows,
  createBoard,
  createGame,
  createJumps,
  MAX_NOTES,
  MOST_THROWS,
  moveFrom,
  placeOf,
  play,
  problemWith,
  sizes,
  type Board,
  type Jump,
} from '../src/apps/snakes-and-ladders/rules.ts';
import { packTable, unpackTable, type Table } from '../src/apps/snakes-and-ladders/saves.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import { createRandom } from '../src/lib/game/random.ts';

const plain = { exact: true, again: false };
const small: Board = {
  size: 6,
  jumps: [
    [3, 15],
    [22, 8],
  ],
  title: 'Ours',
  notes: [{ square: 5, text: '2 × 3 = ?', answer: '6' }],
};
const reasonOf = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    if (error instanceof BoardError) return [error.reason, error.at];
    throw error;
  }
  return null;
};

test('squares run from the bottom left and turn at each end', () => {
  assert.deepEqual(placeOf(10, 1), { column: 0, row: 9 });
  assert.deepEqual(placeOf(10, 10), { column: 9, row: 9 });
  assert.deepEqual(placeOf(10, 11), { column: 9, row: 8 });
  assert.deepEqual(placeOf(10, 100), { column: 0, row: 0 });
  assert.deepEqual(placeOf(6, 36), { column: 0, row: 0 });
});

test('a throw walks, climbs, slides, bounces and finishes', () => {
  assert.deepEqual(moveFrom(small, 0, 3, true), { steps: [1, 2, 3], landed: 3, to: 15, jump: 'ladder' });
  assert.deepEqual(moveFrom(small, 20, 2, true), { steps: [21, 22], landed: 22, to: 8, jump: 'snake' });
  assert.deepEqual(moveFrom(small, 34, 2, true).to, 36);
  assert.deepEqual(moveFrom(small, 34, 5, true).steps, [35, 36, 35, 34, 33]);
  assert.deepEqual(moveFrom(small, 34, 5, false).steps, [35, 36]);
  for (const [from, roll] of [
    [0, 0],
    [0, 7],
    [0, 1.5],
    [36, 1],
    [-1, 1],
  ]) {
    assert.throws(() => moveFrom(small, from, roll, true), RangeError);
  }
});

test('the turn passes, a six can throw again, and the last square ends the game', () => {
  let game = play(small, plain, createGame(3), 6);
  assert.deepEqual([game.places, game.turn], [[6, 0, 0], 1]);
  game = play(small, { ...plain, again: true }, game, 6);
  assert.deepEqual([game.places, game.turn, game.throws], [[6, 6, 0], 1, [1, 1, 0]]);
  const near = { ...createGame(2), places: [33, 30] };
  const won = play(small, plain, near, 3);
  assert.deepEqual([won.winner, won.places], [0, [36, 30]]);
  assert.throws(() => play(small, plain, won, 1), RangeError);
});

test('a question keeps the turn until it is answered, and a wrong answer goes back', () => {
  const asked = play(small, { ...plain, again: true }, { ...createGame(2), places: [1, 0] }, 4);
  assert.deepEqual([asked.asked?.text, asked.turn, asked.places[0]], ['2 × 3 = ?', 0, 5]);
  assert.throws(() => play(small, plain, asked, 1), RangeError);
  assert.deepEqual([answer(plain, asked, true).places[0], answer(plain, asked, true).turn], [5, 1]);
  assert.deepEqual([answer(plain, asked, false).places[0], answer(plain, asked, false).turn], [1, 1]);
  // The throw before the question was a six.
  const six = play(
    { ...small, notes: [{ square: 7, text: 'Sing', answer: '' }] },
    plain,
    { ...createGame(2), places: [1, 0] },
    6,
  );
  assert.equal(answer({ ...plain, again: true }, six, true).turn, 0);
  // The computer reads no questions.
  assert.equal(play(small, plain, { ...createGame(2), places: [1, 0] }, 4, false).asked, null);
  assert.throws(() => answer(plain, createGame(2), true), RangeError);
});

test('the average number of throws agrees with many games played', () => {
  for (const exact of [true, false]) {
    const random = createRandom(5);
    let throws = 0;
    for (let round = 0; round < 20_000; round++) {
      for (let at = 0; at !== 36; throws++) {
        at = moveFrom(small, at, 1 + Math.floor(random() * 6), exact).to;
      }
    }
    const average = averageThrows(small, exact)!;
    assert.ok(Math.abs(throws / 20_000 / average - 1) < 0.02, `${throws / 20_000} ${average}`);
  }
});

test('ready boards are fixed by their seed, fair in length, and drawn apart', () => {
  // The first visit shows the board of seed 1.
  const fixed = JSON.parse(
    readFileSync(new URL('./fixtures/snakes-and-ladders.json', import.meta.url), 'utf8'),
  );
  for (const size of sizes) assert.equal(jumpsText(createJumps(size, 1)), fixed[size]);
  for (const size of sizes) {
    for (let seed = 0; seed < 150; seed++) {
      const { jumps } = createBoard(size, seed);
      assert.equal(problemWith(size, jumps), null);
      assert.ok(averageThrows({ size, jumps }, true)! <= MOST_THROWS[size]);
      assert.equal(jumps.filter(([from, to]) => to > from).length * 2, jumps.length);
      assert.equal(new Set(jumps.flat()).size, jumps.length * 2);
    }
  }
});

test('ladders and snakes that make no board are named', () => {
  const problem = (...jumps: Jump[]) => problemWith(6, jumps)?.reason;
  assert.equal(problem(), undefined);
  for (const jump of [
    [4, 4],
    [36, 2],
    [0, 5],
    [5, 37],
    [2.5, 9],
  ] as Jump[]) {
    assert.equal(problem(jump), 'jumps', String(jump));
  }
  assert.equal(problem([4, 9], [9, 12]), 'jumps');
  // Six heads in a row stop every throw.
  assert.equal(problem(...[20, 21, 22, 23, 24, 25].map((head, at): Jump => [head, at + 2])), 'stuck');
  assert.equal(problem(...[20, 21, 22, 23, 24].map((head, at): Jump => [head, at + 2])), undefined);
  // Six ladders in a row stop nobody.
  assert.equal(problem(...[1, 2, 3, 4, 5, 6].map((foot, at): Jump => [foot, at + 20])), undefined);
});

test('ladders and snakes can be typed, in any digits', () => {
  assert.deepEqual(readJumps(6, ' 4-25, 27 – 5\n9→14;'), [
    [4, 25],
    [27, 5],
    [9, 14],
  ]);
  assert.deepEqual(readJumps(6, '٤-٢٥، २७-५'), [
    [4, 25],
    [27, 5],
  ]);
  assert.deepEqual(readJumps(6, ''), []);
  assert.deepEqual(
    reasonOf(() => readJumps(6, '4-25, 7')),
    ['jumps', '7'],
  );
  assert.deepEqual(
    reasonOf(() => readJumps(6, '4-99')),
    ['jumps', '4-99'],
  );
});

test('questions take their square, or are spread over the free ones', () => {
  const notes = readNotes(6, small.jumps, '12: 7 × 8 = ? | 56\n\n Sing \n१३: Hop', 3);
  assert.equal(notes.length, 3);
  assert.deepEqual(
    notes.filter(({ text }) => text !== 'Sing'),
    [
      { square: 12, text: '7 × 8 = ?', answer: '56' },
      { square: 13, text: 'Hop', answer: '' },
    ],
  );
  assert.deepEqual(readNotes(6, small.jumps, notesText(notes), 99), notes);
  const many = readNotes(6, [], Array.from({ length: 34 }, (_, at) => `q${at}`).join('\n'), 1);
  assert.equal(new Set(many.map(({ square }) => square)).size, 34);
  assert.ok(many.every(({ square }) => square > 1 && square < 36));
  assert.equal(reasonOf(() => readNotes(6, [], 'x\n'.repeat(35), 1))?.[0], 'notes');
  assert.equal(reasonOf(() => readNotes(10, [], 'x\n'.repeat(MAX_NOTES + 1), 1))?.[0], 'notes');
  for (const line of ['3: on a ladder', '36: the end', '0: none', '12: a\n12: b']) {
    assert.equal(reasonOf(() => readNotes(6, small.jumps, line, 1))?.[0], 'square', line);
  }
  for (const line of ['| 5', 'x'.repeat(101), `x | ${'y'.repeat(61)}`]) {
    assert.equal(reasonOf(() => readNotes(6, [], line, 1))?.[0], 'length', line);
  }
});

test('a time of day is no square, and questions make room for other ladders and snakes', () => {
  assert.equal(readNotes(6, [], '12:30 - what comes next?', 1)[0].text, '12:30 - what comes next?');
  assert.deepEqual(readNotes(6, [], '12:7 × 8', 1), [{ square: 12, text: '7 × 8', answer: '' }]);
  for (let seed = 0; seed < 60; seed++) {
    const size = sizes[seed % 3];
    const jumps = createJumps(size, seed);
    const notes = notesText(readNotes(10, [], numberNotes('times', 7, seed), seed));
    const moved = readNotes(size, jumps, loosenNotes(size, jumps, notes), seed);
    assert.equal(moved.length, 7);
  }
  assert.equal(loosenNotes(6, small.jumps, '3: a | b\n5: c\nd'), 'a | b\n5: c\nd');
});

test('number questions are right and differ', () => {
  for (const kind of ['times', 'sums'] as const) {
    const lines = numberNotes(kind, 20, 4).split('\n');
    assert.equal(new Set(lines).size, 20);
    for (const line of lines) {
      const [, a, sign, b, result] = /^(\d+) ([×+]) (\d+) = \? \| (\d+)$/.exec(line)!;
      assert.equal(sign === '×' ? Number(a) * Number(b) : Number(a) + Number(b), Number(result));
    }
  }
});

test('a link opens the same board, and nothing else gets through', () => {
  assert.deepEqual(readBoard(boardFragment(small)), small);
  const made = createOwn({ title: ' Us ', size: 6, jumps: '3-15, 22-8', notes: '5: 2 × 3 = ? | 6' }, 1);
  assert.deepEqual(made, { ...small, title: 'Us' });
  const long = Array.from({ length: 40 }, () => '語'.repeat(100)).join('\n');
  assert.equal(
    reasonOf(() => createOwn({ title: '', size: 10, jumps: '', notes: long }, 1))?.[0],
    'long',
  );
  const sent = (value: unknown) => readBoard(LINK_PREFIX + encodeLinkState(value));
  assert.ok(sent([6, [3, 15], '', []]));
  for (const bad of [
    null,
    [6, [3, 15], ''],
    [7, [], '', []],
    ['6', [], '', []],
    [6, [3], '', []],
    [6, [3, '15'], '', []],
    [6, [3, 3], '', []],
    [6, [], 5, []],
    [6, [], 'x'.repeat(61), []],
    [6, [], '', {}],
    [6, [], '', [[5, '']]],
    [6, [], '', [[5, 'x', 7]]],
    [6, [], '', [[5, 'x', 'a', 'extra']]],
    [6, [], '', [[36, 'x']]],
    [6, [], '', [[5, 'a\nb']]],
    [6, [], '', [[5, 'a|b', 'c']]],
    [6, [], '', [[5, 'a', 'b\nc']]],
    [6, [], '', [['5', 'x']]],
    [6, [3, 15], '', [[3, 'x']]],
    [
      6,
      [],
      '',
      [
        [5, 'x'],
        [5, 'y'],
      ],
    ],
    [6, [], '', Array.from({ length: 41 }, (_, at) => [at + 1, 'x'])],
  ]) {
    assert.equal(sent(bad), null, JSON.stringify(bad));
  }
  assert.equal(readBoard('#b=v1.broken'), null);
  // Letters that are no UTF-8 grow when they are read, so this board could not be sent on.
  const torn = JSON.stringify([
    10,
    [],
    '',
    Array.from({ length: 40 }, (_, at) => [at + 1, 'x'.repeat(100)]),
  ]);
  const bytes = gzipSync(Buffer.from(torn.replaceAll('x', '\xff'), 'latin1'));
  assert.equal(readBoard(`${LINK_PREFIX}v1.${bytes.toString('base64url')}`), null);
  assert.equal(readBoard('#x=1'), null);
  assert.equal(canHoldNote(6, small.jumps, 22), false);
});

test('a stored table comes back whole or not at all', () => {
  const asked = play(small, plain, { ...createGame(2), places: [1, 9] }, 4);
  const table: Table = {
    board: small,
    game: asked,
    computers: [false, true],
    options: plain,
    wins: [2, 1],
    first: 1,
  };
  const text = packTable(table);
  assert.deepEqual(unpackTable(text), table);
  const calm: Table = { ...table, game: { ...asked, asked: null, last: null } };
  assert.deepEqual(unpackTable(packTable(calm)), calm);
  const data = JSON.parse(text);
  for (const change of [
    { board: 'x' },
    { board: 123 },
    { places: [1] },
    { places: [1, 37] },
    { places: [1, 2.5] },
    { throws: [1, -1] },
    { turn: 2 },
    { first: -1 },
    { wins: null },
    { computers: [true] },
    { computers: [false, 'yes'] },
    { options: null },
    { options: [] },
    { options: { exact: 'yes', again: false } },
    { asked: 'bad' },
    { asked: [1, 9] },
    { asked: [1, 4, 99] },
    { asked: [0, 4] },
    { asked: ['1', 4] },
    { places: [36, 9] },
    { places: [6, 9] },
  ]) {
    assert.equal(unpackTable(JSON.stringify({ ...data, ...change })), null, JSON.stringify(change));
  }
  for (const text of [null, '', 'x', 'null', '[]']) assert.equal(unpackTable(text), null);
});

test('every language has the same buttons and quotes them as they are', () => {
  const folder = new URL('../src/apps/snakes-and-ladders/locales/', import.meta.url);
  const read = (file: string) => JSON.parse(readFileSync(new URL(file, folder), 'utf8'));
  const keys = Object.keys(read('en.json').ui);
  for (const file of readdirSync(folder)) {
    const { ui, steps, faqs, example } = read(file);
    assert.deepEqual(Object.keys(ui), keys, file);
    assert.ok(steps[1].includes(ui.throwDie), file);
    assert.ok(faqs[0].a.includes(ui.makeOwn), file);
    assert.ok(faqs[1].a.includes(ui.print), file);
    assert.ok(faqs[2].a.includes(ui.goBack), file);
    assert.ok(faqs[4].a.includes(ui.exact), file);
    for (const number of ['12', '5', '17', '38']) assert.ok(example.includes(number), file);
    assert.ok(ui.questionsHelp.includes('|'), file);
    // Other games call a new puzzle "new", and this one has boards.
    const puzzles = new URL(`../../word-search/locales/${file}`, folder);
    const puzzle = JSON.parse(readFileSync(puzzles, 'utf8')).ui.newGame;
    const sameWord = ['ca', 'es-es', 'gl', 'pt-br', 'pt-pt', 'ro'];
    if (!sameWord.includes(file.replace('.json', ''))) assert.notEqual(ui.newBoard, puzzle, file);
  }
});
