import assert from 'node:assert/strict';
import test from 'node:test';
import { chances, chooseShot } from '../src/apps/sea-battle/computer.ts';
import { challengeFragment, readChallenge } from '../src/apps/sea-battle/link.ts';
import {
  createGame,
  fire,
  isLegalFleet,
  lastShot,
  moveShip,
  openSquares,
  randomFleet,
  rules,
  ruleSets,
  seaView,
  turnShip,
  viewFrom,
  type Fleet,
  type GameState,
  type Rule,
} from '../src/apps/sea-battle/rules.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import type { Level, Side } from '../src/lib/game/turns.ts';

/** One ship per row, from the left, with an empty row between them on the big sea. */
const ROWS: Fleet = [
  [0, 1, 2, 3, 4],
  [20, 21, 22, 23],
  [40, 41, 42],
  [60, 61, 62],
  [80, 81],
];

/** Links already sent depend on these. If this changes, old challenges show another fleet. */
const PINNED: Partial<Record<Rule, Fleet>> = {
  classic: [
    [12, 22, 32, 42, 52],
    [95, 96, 97, 98],
    [56, 66, 76],
    [30, 40, 50],
    [34, 35],
  ],
  again: [
    [14, 24, 34, 44],
    [0, 10, 20],
    [65, 75, 85],
    [41, 51],
    [47, 48],
    [7, 17],
    [68],
    [87],
    [92],
    [70],
  ],
};

function playOut(rule: Rule, first: Level, second: Level, seed: number): GameState {
  const fleets = [randomFleet(rule, seed * 7), randomFleet(rule, seed * 13 + 1)] as const;
  let game = createGame(rule, fleets, ((seed % 2) + 1) as Side);
  while (!game.winner) {
    const level = game.turn === 1 ? first : second;
    game = fire(game, chooseShot(seaView(game, game.turn), level, seed));
  }
  return game;
}

test('a seed always gives the same legal fleet', () => {
  assert.equal(JSON.stringify(randomFleet('classic', 42)), JSON.stringify(PINNED.classic));
  assert.equal(JSON.stringify(randomFleet('again', 42)), JSON.stringify(PINNED.again));
  for (const rule of rules) {
    for (let seed = 0; seed < 300; seed++) {
      const fleet = randomFleet(rule, seed);
      assert.ok(isLegalFleet(rule, fleet), `${rule} ${seed}`);
      if (ruleSets[rule].canTouch) continue;
      // The rule written a second time: squares of different ships are at least two apart.
      for (const [index, ship] of fleet.entries()) {
        for (const other of fleet.slice(index + 1).flat()) {
          for (const cell of ship) {
            const rows = Math.abs(Math.floor(cell / 10) - Math.floor(other / 10));
            assert.ok(Math.max(rows, Math.abs((cell % 10) - (other % 10))) > 1);
          }
        }
      }
    }
  }
});

test('a fleet that breaks the rules is refused', () => {
  assert.ok(isLegalFleet('classic', ROWS));
  for (const bad of [
    ROWS.slice(1),
    ROWS.with(4, [80, 82]),
    ROWS.with(4, [89, 90]),
    ROWS.with(4, [4, 14]),
    ROWS.with(4, [80, 81, 82]),
    ROWS.with(4, [99, 100]),
    ROWS.with(4, [-1, 0]),
    ROWS.with(4, []),
  ]) {
    assert.equal(isLegalFleet('classic', bad), false, JSON.stringify(bad));
    assert.throws(() => createGame('classic', [ROWS, bad]), RangeError);
  }
});

test('one shot per turn: the turn passes after a hit too, and the last ship ends the game', () => {
  let game = createGame('classic', [ROWS, ROWS]);
  const targets = ROWS.flat();
  for (const [index, cell] of targets.entries()) {
    assert.equal(game.turn, 1);
    game = fire(game, cell);
    if (index === 0) assert.deepEqual(lastShot(game, 1), { cell: 0, result: 'hit', length: null });
    if (index === 4) assert.deepEqual(lastShot(game, 1), { cell: 4, result: 'sunk', length: 5 });
    if (index === targets.length - 1) break;
    assert.equal(game.turn, 2);
    game = fire(game, 99 - index);
  }
  assert.equal(game.winner, 1);
  assert.deepEqual(seaView(game, 1).afloat, []);
  assert.throws(() => fire(game, 50), RangeError);
});

test('a square is shot at once and must be on the board', () => {
  const game = fire(fire(createGame('classic', [ROWS, ROWS]), 0), 99);
  for (const cell of [0, 100, -1, 1.5]) assert.throws(() => fire(game, cell), RangeError);
});

test('with ten ships a hit shoots again, and water around a sunk ship is known', () => {
  const fleet = randomFleet('again', 3);
  let game = createGame('again', [fleet, fleet]);
  const single = fleet.at(-1)!;
  game = fire(game, single[0]);
  assert.equal(game.turn, 1);
  assert.equal(lastShot(game, 1)?.result, 'sunk');
  const { marks } = seaView(game, 1);
  const water = marks.flatMap((mark, cell) => (mark === 'clear' ? [cell] : []));
  assert.ok(water.length >= 3);
  assert.ok(water.every((cell) => !fleet.flat().includes(cell)));
  assert.throws(() => fire(game, water[0]), RangeError);
  const miss = openSquares(seaView(game, 1)).find((cell) => !fleet.flat().includes(cell))!;
  assert.equal(fire(game, miss).turn, 2);
});

test('a salvo has one shot for each own ship afloat', () => {
  let game = createGame('salvo', [ROWS, ROWS]);
  assert.equal(game.left, 5);
  for (const cell of [80, 81, 99, 98, 97]) game = fire(game, cell);
  assert.equal(game.turn, 2);
  // The second side has lost one ship.
  assert.equal(game.left, 4);
  for (const cell of [96, 95, 94, 93]) game = fire(game, cell);
  assert.equal(game.turn, 1);
  assert.equal(game.left, 5);
});

test('a view tells nothing about ships that were not hit', () => {
  const other = randomFleet('classic', 9);
  const shots = [0, 99, 5, 98, 7, 97];
  const viewAfter = (fleet: Fleet) =>
    seaView(shots.reduce(fire, createGame('classic', [ROWS, fleet])), 1);
  const first = viewAfter(other);
  const missed = randomFleet('classic', 9).map((ship) => [...ship]);
  assert.deepEqual(first, viewAfter(missed));
  // Two different fleets that these shots all miss look the same.
  const quiet = Array.from({ length: 400 }, (_, seed) => randomFleet('classic', seed)).filter(
    (fleet) => ![0, 5, 7].some((cell) => fleet.flat().includes(cell)),
  );
  assert.notDeepEqual(quiet[0], quiet[1]);
  assert.deepEqual(viewAfter(quiet[0]), viewAfter(quiet[1]));
});

test('ships move and turn only to legal places', () => {
  assert.deepEqual(moveShip('classic', ROWS, 4, 1, 3)?.[4], [93, 94]);
  assert.equal(moveShip('classic', ROWS, 4, -2, 0), null);
  assert.equal(moveShip('classic', ROWS, 4, 0, 9), null);
  assert.equal(moveShip('classic', ROWS, 4, 0, -1), null);
  assert.equal(moveShip('classic', ROWS, 0, -1, 0), null);
  // Around square 81, the ship can stand on 81 and 91.
  assert.deepEqual(turnShip('classic', ROWS, 4, 81)?.[4], [71, 81]);
  for (const rule of rules) {
    for (let seed = 0; seed < 40; seed++) {
      const fleet = randomFleet(rule, seed);
      for (const [index, ship] of fleet.entries()) {
        const turned = turnShip(rule, fleet, index, ship[0]);
        if (ship.length === 1) assert.equal(turned, null);
        if (!turned) continue;
        assert.ok(isLegalFleet(rule, turned));
        assert.notDeepEqual(turned[index], ship);
      }
    }
  }
});

test('the computer follows a hit and never shoots where no ship can be', () => {
  const view = viewFrom('classic', { misses: [34], hits: [44, 45], sunk: [] });
  assert.ok([43, 46].includes(chooseShot(view, 'hard', 1)));
  assert.ok([43, 46].includes(chooseShot(view, 'medium', 1)));
  // Only the ship of five is left, and it fits in one row only.
  const row = Array.from({ length: 5 }, (_, index) => 50 + index);
  const misses = Array.from({ length: 100 }, (_, cell) => cell).filter(
    (cell) => !row.includes(cell) && !ROWS.slice(1).flat().includes(cell),
  );
  const last = viewFrom('classic', { misses, hits: [], sunk: ROWS.slice(1) });
  assert.deepEqual(
    chances(last).flatMap((weight, cell) => (weight ? [cell] : [])),
    row,
  );
  assert.throws(
    () => chooseShot({ rule: 'small', marks: Array(64).fill('miss'), afloat: [2] }, 'easy', 1),
    RangeError,
  );
});

test('each level beats the one below it in every set of rules', () => {
  for (const rule of rules) {
    for (const [better, worse] of [
      ['hard', 'medium'],
      ['medium', 'easy'],
    ] as const) {
      const wins = Array.from({ length: 100 }, (_, seed) => playOut(rule, better, worse, seed + 1));
      const share = wins.filter(({ winner }) => winner === 1).length;
      assert.ok(share >= 54, `${rule}: ${better} won ${share} of 100 against ${worse}`);
    }
  }
});

test('a view from paper is checked', () => {
  const view = viewFrom('again', { misses: [], hits: [50], sunk: [[2, 1, 0]] });
  assert.deepEqual(view.afloat, [4, 3, 2, 2, 2, 1, 1, 1, 1]);
  assert.equal(view.marks[13], 'clear');
  for (const bad of [
    { misses: [100], hits: [], sunk: [] },
    { misses: [1, 1], hits: [], sunk: [] },
    { misses: [1], hits: [1], sunk: [] },
    { misses: [], hits: [], sunk: [[1, 3]] },
    { misses: [], hits: [], sunk: [[9, 10]] },
    {
      misses: [],
      hits: [],
      sunk: [
        [0, 1, 2, 3],
        [20, 21, 22, 23],
      ],
    },
    { misses: [], hits: [10], sunk: [[0]] },
  ]) {
    assert.throws(() => viewFrom('again', bad), RangeError, JSON.stringify(bad));
  }
});

test('a challenge link carries the rules, a seed and a number of shots, and nothing else', () => {
  for (const rule of rules) {
    const challenge = { rule, seed: 0xffff_ffff, shots: 40 };
    assert.deepEqual(readChallenge(challengeFragment(challenge)), challenge);
  }
  assert.equal(challengeFragment({ rule: 'classic', seed: 1, shots: 16 }), '');
  for (const bad of [
    null,
    {},
    { r: 9, s: 1, n: 40 },
    { r: 0, s: -1, n: 40 },
    { r: 0, s: 1.5, n: 40 },
    { r: 0, s: 1, n: 101 },
    { r: 3, s: 1, n: 65 },
    { r: '0', s: 1, n: 40 },
  ]) {
    assert.equal(readChallenge('#c=' + encodeLinkState(bad)), null, JSON.stringify(bad));
  }
  for (const fragment of ['', '#c=', '#c=v1.broken', '#g=v1.x']) {
    assert.equal(readChallenge(fragment), null);
  }
});
