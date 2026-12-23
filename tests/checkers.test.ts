import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { chooseMove } from '../src/apps/checkers/computer.ts';
import { usualRule } from '../src/apps/checkers/defaults.ts';
import { MAX_LINK_MOVES, moveFragment, readMoves } from '../src/apps/checkers/link.ts';
import {
  applyPath,
  pathsFor,
  startingBoard,
  takeBack,
  type Square,
} from '../src/apps/checkers/position.ts';
import {
  createGame,
  isDark,
  legalMoves,
  mustCapture,
  playMove,
  readStep,
  replay,
  rules,
  ruleSets,
  scoreOf,
  stepOf,
  winnerOf,
  type GameState,
  type Rule,
} from '../src/apps/checkers/rules.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import { locales } from '../src/lib/i18n/locales.ts';
import { otherSide, turnCountOf, type Level, type Side } from '../src/lib/game/turns.ts';

/** Side 1 is `a` with kings `A`, side 2 is `b` with kings `B`. The rest of the board is empty. */
function position(rule: Rule, pieces: Record<string, string>, turn: Side = 1): GameState {
  const { size } = ruleSets[rule];
  const board = Array<Square>(size * size).fill(0);
  for (const [at, piece] of Object.entries(pieces)) {
    board[cellAt(rule, at)] = ('abAB'.indexOf(piece) + 1) as Square;
  }
  return { ...createGame(rule), board, turn, paths: pathsFor(rule, [...board], turn), seen: [] };
}

/** Squares are written as "row column", from 0 at the top left. */
function cellAt(rule: Rule, at: string): number {
  const [row, column] = at.split(' ').map(Number);
  return row * ruleSets[rule].size + column;
}
function nameOf(rule: Rule, cell: number): string {
  const { size } = ruleSets[rule];
  return `${Math.floor(cell / size)} ${cell % size}`;
}
const open = (game: GameState): string[] =>
  legalMoves(game)
    .map((step) => readStep(game.rule, step))
    .map(({ from, to }) => `${nameOf(game.rule, from)} > ${nameOf(game.rule, to)}`)
    .sort();
const play = (game: GameState, ...stops: string[]): GameState =>
  stops
    .slice(1)
    .reduce(
      (state, to, index) =>
        playMove(state, stepOf(state.rule, cellAt(state.rule, stops[index]), cellAt(state.rule, to))),
      game,
    );
const at = (game: GameState, square: string) => game.board[cellAt(game.rule, square)];

function countMoves(rule: Rule, board: Square[], side: Side, depth: number): number {
  // Two routes that take the same pieces and end on the same square are one move.
  const moves = new Map(
    pathsFor(rule, board, side).map((path) => [
      [path.from, path.stops.at(-1), ...path.taken.toSorted((a, b) => a - b)].join(),
      path,
    ]),
  );
  if (depth === 1) return moves.size;
  let total = 0;
  for (const path of moves.values()) {
    const moved = board[path.from];
    const removed = applyPath(board, path);
    total += countMoves(rule, board, otherSide(side), depth - 1);
    takeBack(board, path, moved, removed);
  }
  return total;
}

test('the number of possible games matches the usual counts', () => {
  // The American counts are published; the others guard against changes.
  const expected: Record<Rule, number[]> = {
    american: [7, 49, 302, 1469, 7361, 36768],
    international: [9, 81, 658, 4265, 27117],
    brazilian: [7, 49, 302, 1469, 7473, 37628],
    russian: [7, 49, 302, 1469, 7482, 37986],
    spanish: [7, 49, 302, 1469, 7361, 36473],
    turkish: [8, 64, 708, 7538],
  };
  for (const rule of rules) {
    const board = startingBoard(rule);
    const counts = expected[rule].map((_, index) => countMoves(rule, board, 1, index + 1));
    assert.deepEqual(counts, expected[rule], rule);
    assert.deepEqual(board, startingBoard(rule), 'counting leaves the board as it was');
  }
});

test('each rule set starts with its own number of pieces and first side', () => {
  const pieces = {
    american: 12,
    international: 20,
    brazilian: 12,
    russian: 12,
    spanish: 12,
    turkish: 16,
  };
  for (const rule of rules) {
    assert.deepEqual(scoreOf(createGame(rule)), [pieces[rule], pieces[rule]], rule);
    assert.equal(isDark(1, rule), rule === 'american', rule);
  }
  // The corner at the player's left is used, except on the mirrored Spanish board.
  assert.equal(at(createGame('international'), '9 0'), 1);
  assert.equal(at(createGame('spanish'), '7 0'), 0);
  assert.equal(at(createGame('spanish'), '7 7'), 1);
  assert.equal(at(createGame('turkish'), '7 0'), 0);
});

test('a capture must be made, and a long one goes step by step', () => {
  const start = position('american', { '6 1': 'a', '7 6': 'a', '5 2': 'b', '3 4': 'b', '0 1': 'b' });
  assert.equal(mustCapture(start), true);
  assert.deepEqual(open(start), ['6 1 > 4 3']);
  assert.throws(() => play(start, '7 6', '6 5'), /capture must be made/);
  const halfway = play(start, '6 1', '4 3');
  assert.equal(halfway.turn, 1);
  assert.equal(halfway.chain, cellAt('american', '4 3'));
  assert.deepEqual(scoreOf(halfway), [2, 2]);
  assert.equal(at(halfway, '5 2'), 2, 'a taken piece leaves when the move is over');
  const done = play(halfway, '4 3', '2 5');
  assert.equal(done.turn, 2);
  assert.equal(done.chain, null);
  assert.equal(turnCountOf(done, 1), 1, 'two jumps are one move to a player');
  assert.deepEqual(done.movers, [1, 1]);
  assert.equal(at(done, '5 2'), 0);
  assert.deepEqual(scoreOf(done), [2, 1]);
});

test('plain pieces take backward only where the rules say so', () => {
  for (const rule of ['american', 'brazilian', 'russian'] as const) {
    const game = position(rule, { '3 2': 'a', '4 3': 'b', '0 7': 'b' });
    assert.equal(mustCapture(game), rule !== 'american', rule);
  }
  assert.equal(mustCapture(position('spanish', { '3 3': 'a', '4 4': 'b' })), false);
  assert.equal(mustCapture(position('turkish', { '3 3': 'a', '4 3': 'b' })), false);
});

test('kings fly except in the American game', () => {
  assert.equal(open(position('american', { '4 3': 'A', '0 1': 'b' })).length, 4);
  assert.equal(open(position('russian', { '4 3': 'A', '0 1': 'b' })).length, 13);
  assert.equal(open(position('turkish', { '4 3': 'A', '0 1': 'b' })).length, 14);
  const far = position('brazilian', { '7 0': 'A', '4 3': 'b' });
  assert.deepEqual(open(far), ['7 0 > 0 7', '7 0 > 1 6', '7 0 > 2 5', '7 0 > 3 4']);
});

test('where the rules ask for the most pieces, shorter captures are refused', () => {
  const pieces = { '6 1': 'a', '6 5': 'a', '5 2': 'b', '5 6': 'b', '3 4': 'b' };
  assert.deepEqual(open(position('american', pieces)), ['6 1 > 4 3', '6 5 > 4 7']);
  assert.deepEqual(open(position('russian', pieces)), ['6 1 > 4 3', '6 5 > 4 7']);
  assert.deepEqual(open(position('brazilian', pieces)), ['6 1 > 4 3']);
});

test('Spanish rules prefer a king among equally long captures', () => {
  const pieces = { '6 2': 'a', '6 6': 'a', '5 3': 'B', '5 5': 'b' };
  assert.deepEqual(open(position('spanish', pieces)), ['6 2 > 4 4']);
});

test('a piece crowned in the middle of a capture carries on as a king only in Russian rules', () => {
  // It lands on the far row at 0 3. Only a flying king could then reach the piece at 3 6.
  const pieces = { '2 1': 'a', '1 2': 'b', '3 6': 'b', '7 0': 'b' };
  const russian = play(position('russian', pieces), '2 1', '0 3');
  assert.equal(russian.turn, 1);
  assert.equal(at(russian, '0 3'), 3);
  assert.deepEqual(open(russian), ['0 3 > 4 7']);
  const brazilian = play(position('brazilian', pieces), '2 1', '0 3');
  assert.equal(brazilian.turn, 2);
  assert.equal(at(brazilian, '0 3'), 3);
});

test('a piece that only passes the far row is not crowned in Brazilian and international rules', () => {
  const pieces = { '2 1': 'a', '1 2': 'b', '1 4': 'b', '7 0': 'b' };
  const done = play(position('brazilian', pieces), '2 1', '0 3', '2 5');
  assert.equal(at(done, '2 5'), 1);
  assert.equal(at(play(position('russian', pieces), '2 1', '0 3', '2 5'), '2 5'), 3);
});

test('an American piece stops when it is crowned', () => {
  const pieces = { '2 1': 'a', '1 2': 'b', '1 4': 'b', '7 0': 'b' };
  const done = play(position('american', pieces), '2 1', '0 3');
  assert.equal(done.turn, 2);
  assert.equal(at(done, '0 3'), 3);
});

test('a Russian king must land where it can take another piece', () => {
  const game = position('russian', { '7 0': 'A', '6 1': 'b', '3 2': 'b' });
  assert.deepEqual(open(game), ['7 0 > 4 3']);
});

test('a taken piece blocks the way until the move ends, but not in Turkish rules', () => {
  // The king could only go on by crossing the piece it has just taken.
  const diagonal = position('international', { '9 0': 'A', '7 2': 'b', '4 5': 'b', '3 6': 'b' });
  assert.deepEqual(new Set(open(diagonal)), new Set(['9 0 > 6 3', '9 0 > 5 4']));
  const turkish = position('turkish', { '4 0': 'A', '4 2': 'b', '2 3': 'b', '1 1': 'b' });
  const first = play(turkish, '4 0', '4 3');
  assert.equal(at(first, '4 2'), 0, 'a Turkish piece leaves the board at once');
});

test('Turkish pieces move forward and sideways and cannot turn back in a capture', () => {
  assert.deepEqual(open(position('turkish', { '4 3': 'a', '0 0': 'b' })), [
    '4 3 > 3 3',
    '4 3 > 4 2',
    '4 3 > 4 4',
  ]);
  const game = position('turkish', { '4 3': 'A', '4 5': 'b', '4 1': 'b' });
  const [first] = legalMoves(game);
  assert.equal(playMove(game, first).turn, 2, 'the piece behind is not taken in the same move');
});

test('a side without a move loses, and repeats, quiet play or bare Turkish pieces end in a tie', () => {
  const blocked = play(position('american', { '6 1': 'a', '4 1': 'a', '3 0': 'b' }), '6 1', '5 2');
  assert.equal(blocked.status, 'won');
  assert.equal(winnerOf(blocked), 1);
  assert.deepEqual(legalMoves(blocked), []);
  assert.throws(() => playMove(blocked, 0), /finished/);

  let shuffling = position('american', { '7 0': 'A', '0 7': 'B' });
  for (let round = 0; round < 3 && shuffling.status === 'playing'; round++) {
    for (const [from, to] of [
      ['7 0', '6 1'],
      ['0 7', '1 6'],
      ['6 1', '7 0'],
      ['1 6', '0 7'],
    ]) {
      if (shuffling.status === 'playing') shuffling = play(shuffling, from, to);
    }
  }
  assert.equal(shuffling.status, 'draw');

  const quiet = position('american', { '7 0': 'A', '0 7': 'B' });
  const waiting = { ...quiet, seen: Array.from({ length: 80 }, (_, index) => `other ${index}`) };
  assert.equal(play(waiting, '7 0', '6 1').status, 'draw');

  const bare = play(position('turkish', { '7 0': 'A', '1 5': 'B', '1 0': 'b' }), '7 0', '0 0');
  assert.equal(bare.status, 'draw');
});

test('bad moves are refused', () => {
  const start = createGame('american');
  for (const step of [-1, 1.5, Number.NaN, 4096, stepOf('american', 0, 1), stepOf('american', 40, 40)]) {
    assert.throws(() => playMove(start, step), String(step));
  }
  assert.throws(() => createGame('house' as Rule), RangeError);
});

/** A game of arbitrary legal moves. */
function wander(rule: Rule, salt: number): GameState {
  let game = createGame(rule);
  while (game.status === 'playing') {
    const moves = legalMoves(game);
    game = playMove(game, moves[(salt * 31 + game.moves.length * 17 + moves[0]) % moves.length]);
  }
  return game;
}

test('arbitrary games end, keep their pieces in order and survive a link', () => {
  for (const rule of rules) {
    for (let salt = 0; salt < 12; salt++) {
      const game = wander(rule, salt);
      assert.ok(game.status === 'won' || game.status === 'draw');
      const linked = readMoves(moveFragment(game));
      assert.deepEqual(linked, game, `${rule} ${salt}`);
    }
  }
});

test('damaged or illegal links are ignored', () => {
  const link = (value: unknown) => '#g=' + encodeLinkState(value);
  const legal = legalMoves(createGame('american'))[0];
  assert.ok(readMoves(link({ r: 0, m: [legal] })));
  for (const value of [
    { r: 6, m: [legal] },
    { r: 0, m: [] },
    { r: 0, m: [legal, legal] },
    { r: 0, m: ['1'] },
    { r: 0, m: Array(MAX_LINK_MOVES + 1).fill(1) },
    null,
  ]) {
    assert.equal(readMoves(link(value)), null, JSON.stringify(value)?.slice(0, 40));
  }
  assert.equal(readMoves('#g=v1.broken'), null);
  assert.equal(moveFragment(createGame('american')), '');
});

function playLevels(rule: Rule, first: Level, second: Level, seed: number): GameState {
  let game = createGame(rule);
  while (game.status === 'playing') {
    game = playMove(game, chooseMove(game, game.turn === 1 ? first : second, seed));
  }
  return game;
}

test('the computer plays legal moves, repeats itself for a seed, and gets stronger by level', () => {
  const start = createGame('russian');
  assert.equal(chooseMove(start, 'hard', 3), chooseMove(start, 'hard', 3));
  assert.ok(new Set([1, 2, 3, 4, 5, 6].map((seed) => chooseMove(start, 'medium', seed))).size > 1);
  for (const rule of rules) {
    let points = 0;
    for (const seed of [1, 2, 3, 4]) {
      const mediumIsFirst = seed % 2 === 0;
      const game = playLevels(
        rule,
        mediumIsFirst ? 'medium' : 'easy',
        mediumIsFirst ? 'easy' : 'medium',
        seed,
      );
      if (game.status === 'won') points += (winnerOf(game) === 1) === mediumIsFirst ? 1 : -1;
    }
    assert.ok(points >= 2, `${rule}: medium beats easy (${points})`);
  }
  assert.throws(() => chooseMove(wander('american', 1), 'easy', 1), /finished/);
});

test('every language starts with a rule set that exists, and the usual one where it is known', () => {
  for (const { id } of locales) assert.ok(rules.includes(usualRule(id)), id);
  assert.equal(usualRule('en'), 'american');
  assert.equal(usualRule('ru'), 'russian');
  assert.equal(usualRule('tr'), 'turkish');
  assert.equal(usualRule('pt-br'), 'brazilian');
  assert.equal(usualRule('fr'), 'international');
  const source = readFileSync('src/apps/checkers/defaults.ts', 'utf8');
  const ids = new Set(locales.map(({ id }) => id as string));
  for (const [, id] of source.matchAll(/'([a-z]{2,3}(?:-[a-z0-9]+)?)'/g)) {
    assert.ok(ids.has(id), `${id} is a registered locale`);
  }
});

test('every locale has a short title and names all six rule sets differently', () => {
  const folder = 'src/apps/checkers/locales';
  const files = readdirSync(folder);
  assert.equal(files.length, locales.length);
  for (const file of files) {
    const { title, ui } = JSON.parse(readFileSync(`${folder}/${file}`, 'utf8'));
    assert.ok(title.length <= 65, `${file}: ${title}`);
    assert.equal(new Set(rules.map((rule) => ui[rule])).size, rules.length, file);
  }
});
