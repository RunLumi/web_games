import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseMove } from '../src/apps/backgammon/computer.ts';
import { challengeFragment, readChallenge } from '../src/apps/backgammon/link.ts';
import {
  BAR,
  checkersPerSide,
  countAt,
  createGame,
  legalSteps,
  moveChecker,
  OFF,
  openingRoll,
  pinnedOn,
  playMove,
  replay,
  rollOf,
  routesFrom,
  rules,
  stepsLeft,
  stepsOf,
  turnEnds,
  type Board,
  type GameState,
  type Rule,
} from '../src/apps/backgammon/rules.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import { levels, turnCountOf, type Level, type Side } from '../src/lib/game/turns.ts';

/** Rolls of seed 42. */
const PINNED_ROLLS = ['21', '54', '33', '42', '13'];

type Places = Record<number, number>;

/** Each side gives its own places, 24 being the furthest. Pins are given as numbered points. */
function boardOf(first: Places, second: Places, pins: Places = {}): Board {
  const row = (places: Places) => Array.from({ length: 26 }, (_, place) => places[place] ?? 0);
  return [...row(first), ...row(second), ...row(pins)];
}

const stepsWith = (rule: Rule, board: Board, left: number[], head = 1, side: Side = 1) =>
  legalSteps({ rule, board, side, left, head }).map(({ from, die }) => [from, die]);

function playOut(rule: Rule, first: Level, second: Level, seed: number): GameState {
  let game = createGame(rule, seed);
  while (game.status === 'playing') {
    game = playMove(game, chooseMove(game, game.turn === 1 ? first : second, seed));
  }
  return game;
}

test('a seed fixes every roll, and shared challenges keep theirs', () => {
  // Links already sent depend on these.
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((turn) => rollOf('long', 42, turn).join('')),
    PINNED_ROLLS,
  );
  const counts = Array<number>(7).fill(0);
  let doubles = 0;
  for (let turn = 0; turn < 12_000; turn++) {
    const [a, b] = rollOf('long', 7, turn);
    counts[a]++;
    counts[b]++;
    if (a === b) doubles++;
  }
  for (let die = 1; die <= 6; die++) assert.ok(Math.abs(counts[die] / 24_000 - 1 / 6) < 0.012);
  assert.ok(Math.abs(doubles / 12_000 - 1 / 6) < 0.015);
  let starts = 0;
  for (let seed = 0; seed < 2_000; seed++) {
    const [mine, theirs] = openingRoll(seed);
    assert.notEqual(mine, theirs);
    const game = createGame('classic', seed);
    assert.equal(game.turn, mine > theirs ? 1 : 2);
    assert.deepEqual(game.dice, [mine, theirs]);
    if (game.turn === 1) starts++;
  }
  assert.ok(Math.abs(starts / 2_000 - 0.5) < 0.05);
});

test('classic: the start, hitting, the bar and closed points', () => {
  const start = createGame('classic', 1).board;
  assert.deepEqual([stepsLeft(start, 1), stepsLeft(start, 2)], [167, 167]);
  // The opponent's five checkers on its 6-point close our 19-point.
  assert.equal(moveChecker('classic', start, 1, 24, 5), null);
  assert.ok(moveChecker('classic', start, 1, 24, 6));

  const loose = boardOf({ 10: 1, 6: 2 }, { 18: 1, 1: 2 });
  const hit = moveChecker('classic', loose, 1, 10, 3)!;
  assert.deepEqual([countAt(hit, 2, BAR), countAt(hit, 2, 18), countAt(hit, 1, 7)], [1, 0, 1]);
  // With a checker on the bar nothing else moves, and a closed home keeps it there.
  const entering = boardOf({ 25: 1, 6: 2 }, { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 13: 5 });
  assert.deepEqual(stepsWith('classic', entering, [6, 3]), [[25, 6]]);
  assert.deepEqual(stepsWith('classic', entering, [5, 3]), []);
});

test('as much of the roll as possible is used, else the higher die', () => {
  // Either die can be used first, never both: only the 6 is offered.
  const either = boardOf({ 20: 1 }, { 14: 2 });
  assert.ok(moveChecker('classic', either, 1, 20, 6));
  assert.ok(moveChecker('classic', either, 1, 20, 3));
  assert.deepEqual(stepsWith('classic', either, [6, 3]).length, 1);
  assert.deepEqual(stepsWith('classic', either, [6, 3]), [[20, 6]]);
  // Playing the 1 with the front checker would waste the 6, so it is not offered.
  const both = boardOf({ 13: 1, 8: 1 }, { 18: 2, 24: 2, 23: 2 });
  for (const { after } of legalSteps({ rule: 'classic', board: both, side: 1, left: [6, 1], head: 1 })) {
    assert.ok(legalSteps(after).length > 0);
  }
});

test('checkers are taken off only from home, a high die takes the furthest', () => {
  assert.equal(moveChecker('classic', boardOf({ 7: 1, 3: 1 }, { 1: 1 }), 1, 3, 3), null);
  const home = boardOf({ 4: 1, 2: 1 }, { 1: 1 });
  assert.equal(moveChecker('classic', home, 1, 2, 6), null);
  assert.equal(countAt(moveChecker('classic', home, 1, 4, 6)!, 1, OFF), 1);
  assert.equal(countAt(moveChecker('classic', home, 1, 2, 2)!, 1, OFF), 1);
});

test('long nardy: one checker blocks, one leaves the start, no wall without a checker past it', () => {
  // Both sides go the same way round: the other start is our 12.
  const start = createGame('long', 1).board;
  assert.equal(moveChecker('long', start, 1, 24, 12), null);
  assert.deepEqual(stepsWith('long', start, [5, 2]), [
    [24, 5],
    [24, 2],
  ]);
  const ends = turnEnds({ rule: 'long', board: start, side: 1, left: [6, 6, 6, 6], head: 2 });
  assert.equal(countAt(ends[0].board, 1, 18), 2);
  assert.equal(countAt(ends[0].board, 1, 24), 13);
  const once = turnEnds({ rule: 'long', board: start, side: 1, left: [5, 2], head: 1 });
  assert.ok(once.every(({ board }) => countAt(board, 1, 24) === 14));

  // Our 10 to 5 are the other side's 22 to 17.
  const five = { 12: 1, 9: 1, 8: 1, 7: 1, 6: 1, 5: 1 };
  assert.equal(moveChecker('long', boardOf(five, { 24: 15 }), 1, 12, 2), null);
  assert.ok(moveChecker('long', boardOf(five, { 24: 14, 3: 1 }), 1, 12, 2));
  assert.ok(moveChecker('long', boardOf(five, { 24: 14, 0: 1 }), 1, 12, 2));
  // A checker inside the wall's reach but behind it does not count as past.
  assert.equal(moveChecker('long', boardOf(five, { 24: 14, 23: 1 }), 1, 12, 2), null);
});

test('plakoto: a lone checker is pinned and free again when the other side leaves', () => {
  const pinned = moveChecker('pin', boardOf({ 10: 2 }, { 18: 1, 24: 1 }), 1, 10, 3)!;
  assert.equal(pinnedOn(pinned, 7), 2);
  assert.equal(moveChecker('pin', pinned, 2, 18, 1), null);
  // The point is closed to the side of the pinned checker and open to the other.
  assert.equal(moveChecker('pin', pinned, 2, 24, 6), null);
  const two = moveChecker('pin', pinned, 1, 10, 3)!;
  const one = moveChecker('pin', two, 1, 7, 2)!;
  assert.equal(pinnedOn(one, 7), 2);
  const none = moveChecker('pin', one, 1, 7, 2)!;
  assert.equal(pinnedOn(none, 7), 0);
  assert.ok(moveChecker('pin', none, 2, 18, 1));
});

test('plakoto: a checker pinned on its start decides the game', () => {
  const at = (first: Places, second: Places, pins: Places = {}): GameState => ({
    ...createGame('pin', 1),
    turn: 1,
    dice: [2, 1],
    left: [2, 1],
    board: boardOf(first, second, pins),
  });
  const won = playMove(at({ 3: 1, 9: 14 }, { 24: 1, 10: 14 }), 32);
  assert.deepEqual([won.status, won.winner], ['won', 1]);
  // While our own start is still held it can be pinned too, so the game goes on.
  const open = playMove(at({ 3: 1, 24: 2, 9: 12 }, { 24: 1, 10: 14 }), 32);
  assert.equal(open.status, 'playing');
  const both = playMove(at({ 3: 1, 24: 1, 9: 13 }, { 24: 1, 1: 1, 10: 13 }, { 24: 1 }), 32);
  assert.deepEqual([both.status, both.winner], ['draw', null]);
});

test('plakoto: every level takes a win that is there', () => {
  /** The win may come with a later step of the same turn. */
  const endOfTurn = (start: GameState, level: Level, seed: number) => {
    let game = start;
    while (game.status === 'playing' && game.turn === start.turn) {
      game = playMove(game, chooseMove(game, level, seed));
    }
    return game;
  };
  let offered = 0;
  for (let seed = 1; seed <= 40; seed++) {
    let game = createGame('pin', seed);
    while (game.status === 'playing') {
      const now = game;
      if (stepsOf(now).some(({ code }) => playMove(now, code).winner === now.turn)) {
        offered++;
        for (const level of levels) assert.equal(endOfTurn(now, level, seed).winner, now.turn, level);
      }
      game = playMove(now, chooseMove(now, 'medium', seed));
    }
  }
  assert.ok(offered >= 20, `${offered} chances`);
});

test('whole games keep every checker and come to an end', () => {
  for (const rule of rules) {
    for (let seed = 1; seed <= 12; seed++) {
      let game = createGame(rule, seed);
      while (game.status === 'playing') {
        game = playMove(game, chooseMove(game, seed % 2 ? 'medium' : 'easy', seed));
        for (const side of [1, 2] as const) {
          let sum = 0;
          for (let place = OFF; place <= BAR; place++) sum += countAt(game.board, side, place);
          assert.equal(sum, checkersPerSide(rule));
        }
        assert.ok(game.moves.length < 3_000);
      }
      assert.deepEqual(replay(rule, seed, game.moves).board, game.board);
      assert.ok(turnCountOf(game, 1) + turnCountOf(game, 2) === game.turnNumber + 1);
    }
  }
});

test('routes join the dice, and every one of them can be played', () => {
  let joined = 0;
  for (let seed = 0; seed < 40; seed++) {
    const game = createGame('classic', seed);
    for (const from of new Set(stepsOf(game).map((step) => step.from))) {
      for (const { to, codes } of routesFrom(game, from)) {
        const after = codes.reduce(playMove, game);
        assert.ok(countAt(after.board, game.turn, to) > 0);
        if (codes.length > 1) joined++;
      }
    }
  }
  assert.ok(joined > 0);
});

test('wrong steps, early ends, seeds and rules are refused', () => {
  const game = createGame('classic', 5);
  for (const code of [0, 7, 999, -1, 1.5, NaN]) assert.throws(() => playMove(game, code));
  assert.throws(() => createGame('classic', -1), RangeError);
  assert.throws(() => createGame('classic', 2 ** 32), RangeError);
  assert.throws(() => createGame('other' as Rule, 1), RangeError);
  assert.throws(() => playMove(playOut('quick', 'easy', 'easy', 3), 0));
});

test('the computer keeps to legal steps, repeats itself, and higher levels win more', () => {
  const game = createGame('classic', 9);
  assert.equal(chooseMove(game, 'hard', 4), chooseMove(game, 'hard', 4));
  for (const rule of ['classic', 'long', 'pin'] as const) {
    let wins = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const mine: Side = seed % 2 ? 1 : 2;
      const played = playOut(rule, mine === 1 ? 'medium' : 'easy', mine === 1 ? 'easy' : 'medium', seed);
      if (played.winner === mine) wins++;
    }
    assert.ok(wins >= 58, `${rule}: medium won ${wins} of 100`);
  }
});

test('a challenge link comes back whole, and damaged ones are ignored', () => {
  const challenge = { rule: 'pin', level: 'hard', seed: 0xffff_ffff, turns: 41 } as const;
  assert.deepEqual(readChallenge(challengeFragment(challenge)), challenge);
  assert.equal(challengeFragment({ ...challenge, turns: 0 }), '');
  const link = (value: unknown) => '#c=' + encodeLinkState(value);
  for (const bad of [
    '',
    '#c=',
    '#c=v1.zzzz',
    '#m=' + encodeLinkState({ r: 0, l: 0, s: 1, n: 1 }),
    link(null),
    link([]),
    link({ r: 4, l: 0, s: 1, n: 20 }),
    link({ r: 0, l: 3, s: 1, n: 20 }),
    link({ r: 0, l: 0, s: -1, n: 20 }),
    link({ r: 0, l: 0, s: 1.5, n: 20 }),
    link({ r: 0, l: 0, s: 1, n: 1000 }),
    link({ r: '0', l: 0, s: 1, n: 20 }),
  ]) {
    assert.equal(readChallenge(bad), null, bad);
  }
});
