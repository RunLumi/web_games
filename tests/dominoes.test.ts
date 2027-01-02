import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseMove } from '../src/apps/dominoes/computer.ts';
import { layOut, sidesOf, type Box } from '../src/apps/dominoes/layout.ts';
import { challengeFragment, readChallenge, type Challenge } from '../src/apps/dominoes/link.ts';
import {
  dealRound,
  DRAW,
  emptyTable,
  endTotal,
  gameWinner,
  isPlay,
  legalMoves,
  openEnds,
  PASS,
  pipsIn,
  place,
  play,
  playMove,
  rules,
  tileOf,
  tiles,
  viewOf,
  type Round,
  type Rule,
  type Table,
} from '../src/apps/dominoes/rules.ts';
import { levels, type Level } from '../src/lib/game/turns.ts';

const id = (a: number, b: number) =>
  tiles.findIndex(([low, high]) => low === Math.min(a, b) && high === Math.max(a, b));

const laid = (moves: [number, number, 'left' | 'right' | 'up' | 'down'][], rule: Rule): Table =>
  moves.reduce((table, [a, b, end]) => place(table, id(a, b), end, rule), emptyTable);

/** Every tile lies in exactly one place, and neighbours on the table show the same number. */
function assertSound({ hands, boneyard, table }: Round) {
  const onTable = [...table.main, ...table.up, ...table.down].map(({ tile }) => tile);
  const all = [...hands.flat(), ...boneyard, ...onTable].sort((a, b) => a - b);
  assert.deepEqual(
    all,
    tiles.map((_, tile) => tile),
  );
  for (const { tile, a, b } of [...table.main, ...table.up, ...table.down]) {
    assert.deepEqual([a, b].sort(), [...tiles[tile]].sort());
  }
  const chains = [table.main];
  if (table.spinner >= 0) {
    const spinner = table.main[table.spinner];
    chains.push([spinner, ...table.up], [spinner, ...table.down]);
  }
  for (const chain of chains) {
    chain.slice(1).forEach((next, index) => {
      // From the spinner outwards it does not matter which of its halves is named.
      const before = chain[index];
      if (chain !== table.main && index === 0) assert.equal(next.a, before.a);
      else assert.equal(next.a, before.b);
    });
  }
}

const finish = (round: Round, level: Level | ((seat: number) => Level) = 'easy') => {
  let now = round;
  for (let step = 0; !now.result; step++) {
    assert.ok(step < 200, 'a round ends');
    const skill = typeof level === 'function' ? level(now.turn) : level;
    now = play(now, chooseMove(viewOf(now), skill, round.seed));
    assertSound(now);
  }
  return now;
};

test('a deal gives seven tiles to each player and is the same for the same seed', () => {
  assert.equal(tiles.length, 28);
  for (const players of [2, 3, 4]) {
    const round = dealRound('draw', players, 99, 1);
    const size = players > 2 ? 5 : 7;
    assert.deepEqual(
      round.hands.map((hand) => hand.length),
      Array(players).fill(size),
    );
    assert.equal(round.boneyard.length, 28 - size * players);
    // Block has no drawing, so everyone takes seven.
    assert.ok(dealRound('block', players, 99).hands.every((hand) => hand.length === 7));
    assert.equal(round.turn, 1);
    assertSound(round);
    assert.deepEqual(dealRound('draw', players, 99, 1), round);
    assert.notDeepEqual(dealRound('draw', players, 100, 1).hands, round.hands);
  }
  assert.throws(() => dealRound('draw', 5, 1), RangeError);
  assert.throws(() => dealRound('draw', 2, 1, 2), RangeError);
});

test('a tile has to match an end, and drawing or passing is only for a hand without a match', () => {
  const table = laid([[3, 5, 'right']], 'draw');
  assert.deepEqual(
    openEnds(table).map(({ value }) => value),
    [3, 5],
  );
  assert.deepEqual(legalMoves([id(5, 6), id(1, 2)], table, 4, 'draw'), [playMove(id(5, 6), 'right')]);
  assert.deepEqual(legalMoves([id(1, 2)], table, 4, 'draw'), [DRAW]);
  assert.deepEqual(legalMoves([id(1, 2)], table, 0, 'draw'), [PASS]);
  assert.deepEqual(legalMoves([id(1, 2)], table, 4, 'block'), [PASS]);
  const round = dealRound('draw', 2, 5);
  assert.throws(() => play(round, DRAW), RangeError);
  assert.throws(() => play(round, PASS), RangeError);
  assert.throws(() => play(round, 4_000), RangeError);
});

test('a draw keeps the turn; a pass shows what the player does not hold', () => {
  let round: Round = {
    ...dealRound('draw', 2, 5),
    hands: [[id(1, 2)], [id(0, 0)]],
    boneyard: [id(5, 5)],
    table: laid([[3, 5, 'right']], 'draw'),
  };
  round = play(round, DRAW);
  assert.equal(round.turn, 0);
  assert.deepEqual(round.hands[0], [id(1, 2), id(5, 5)]);
  assert.equal(round.boneyard.length, 0);
  round = play(round, playMove(id(5, 5), 'right'));
  assert.equal(round.turn, 1);
  round = play(round, PASS);
  assert.deepEqual([...round.voids[1]].sort(), [3, 5]);
  assert.equal(round.turn, 0);
});

test('going out scores the pips left in the other hands, in fives to the nearest five', () => {
  for (const [rule, points] of [
    ['draw', 13],
    ['fives', 15],
  ] as const) {
    const round: Round = {
      ...dealRound(rule, 2, 1),
      hands: [[id(5, 6)], [id(6, 6), id(0, 1)]],
      table: laid([[5, 5, 'right']], rule),
    };
    const done = play(round, playMove(id(5, 6), 'right'));
    assert.deepEqual(done.result, { winner: 0, isBlocked: false, points });
    assert.ok(done.scored[0] >= points);
    assert.throws(() => play(done, PASS), RangeError);
  }
});

test('a blocked round goes to the lightest hand, and to nobody when two are equally light', () => {
  const base = (first: number[], second: number[]): Round => ({
    ...dealRound('block', 2, 1),
    hands: [first, second],
    boneyard: [],
    table: laid([[0, 0, 'right']], 'block'),
  });
  const done = play(play(base([id(1, 1)], [id(3, 4)]), PASS), PASS);
  assert.deepEqual(done.result, { winner: 0, isBlocked: true, points: 5 });
  assert.deepEqual(done.scored, [5, 0]);
  const tied = play(play(base([id(1, 4)], [id(2, 3)]), PASS), PASS);
  assert.deepEqual(tied.result, { winner: null, isBlocked: true, points: 0 });
});

test('All Fives scores the ends, and the spinner opens after both of its long sides', () => {
  let table = laid([[5, 5, 'right']], 'fives');
  assert.equal(endTotal(table), 10);
  assert.equal(table.spinner, 0);
  table = place(table, id(5, 0), 'right', 'fives');
  // The open long side of the spinner still counts double.
  assert.equal(endTotal(table), 10);
  assert.equal(openEnds(table).length, 2);
  table = place(table, id(5, 2), 'left', 'fives');
  assert.equal(table.spinner, 1);
  assert.equal(endTotal(table), 2);
  assert.deepEqual(
    openEnds(table).map(({ end, value }) => [end, value]),
    [
      ['left', 2],
      ['right', 0],
      ['up', 5],
      ['down', 5],
    ],
  );
  table = place(table, id(5, 3), 'up', 'fives');
  assert.equal(endTotal(table), 5);
  table = place(table, id(3, 3), 'up', 'fives');
  assert.equal(endTotal(table), 8);

  const round: Round = {
    ...dealRound('fives', 2, 1),
    hands: [
      [id(5, 5), id(1, 2)],
      [id(0, 0), id(3, 4)],
    ],
  };
  const opened = play(round, playMove(id(5, 5), 'right'));
  assert.equal(opened.scored[0], 10);
  assert.equal(opened.last?.points, 10);
  // Draw and Block score nothing for the ends.
  assert.equal(play({ ...round, rule: 'draw' }, playMove(id(5, 5), 'right')).scored[0], 0);
});

test('a game is won by one player alone at or past the target', () => {
  assert.equal(gameWinner([99, 40], 'draw'), null);
  assert.equal(gameWinner([104, 40], 'draw'), 0);
  assert.equal(gameWinner([104, 104], 'draw'), null);
  assert.equal(gameWinner([104, 151], 'fives'), 1);
  assert.equal(gameWinner([120, 140], 'fives'), null);
});

test('the computer plays legal rounds to the end under every rule and player count', () => {
  for (const rule of rules) {
    for (const players of [2, 3, 4]) {
      for (const level of levels) {
        const done = finish(dealRound(rule, players, 31 + players, players - 1), level);
        const { winner, points } = done.result!;
        if (winner !== null) assert.ok(points >= 0 && done.scored[winner] >= points);
        else assert.equal(points, 0);
      }
    }
  }
});

test('many random rounds never lose or repeat a tile', () => {
  for (let seed = 0; seed < 150; seed++) {
    const rule = rules[seed % 3];
    finish(dealRound(rule, 2 + (seed % 3), seed), 'easy');
  }
});

test('the computer answers from its own hand and the table only', () => {
  let round = dealRound('draw', 2, 12);
  for (let step = 0; step < 4; step++) {
    round = play(round, chooseMove(viewOf(round), 'medium', 12));
  }
  // The same view of two different hidden layouts: only the view is passed, so the answer holds.
  const swapped: Round = {
    ...round,
    hands: round.hands.map((hand, seat) =>
      seat === round.turn ? hand : round.boneyard.slice(0, hand.length),
    ),
    boneyard: [
      ...round.hands.filter((_, seat) => seat !== round.turn).flat(),
      ...round.boneyard.slice(round.hands[1 - round.turn].length),
    ],
  };
  for (const level of levels) {
    assert.equal(chooseMove(viewOf(swapped), level, 12), chooseMove(viewOf(round), level, 12), level);
  }
});

test('the harder computer scores more than the easier one over many deals', () => {
  const margin = (strong: Level, weak: Level) => {
    let total = 0;
    for (let seed = 0; seed < 40; seed++) {
      // Each takes each seat once, so that a lucky deal counts for both.
      for (const strongSeat of [0, 1]) {
        const done = finish(dealRound('draw', 2, seed), (seat) => (seat === strongSeat ? strong : weak));
        total += done.scored[strongSeat] - done.scored[1 - strongSeat];
      }
    }
    return total;
  };
  assert.ok(margin('medium', 'easy') > 0, 'medium beats easy');
  assert.ok(margin('hard', 'easy') > 0, 'hard beats easy');
  assert.ok(margin('hard', 'medium') > 0, 'hard beats medium');
});

test('a dare link deals the same tiles, and anything else is ignored', () => {
  const challenge: Challenge = {
    rule: 'fives',
    players: 3,
    starter: 2,
    level: 'hard',
    seed: 4_294_967_295,
    points: 45,
  };
  assert.deepEqual(readChallenge(challengeFragment(challenge)), challenge);
  for (const wrong of [
    { ...challenge, players: 5 },
    { ...challenge, starter: 3 },
    { ...challenge, seed: -1 },
    { ...challenge, points: -1 },
    { ...challenge, points: 501 },
  ]) {
    assert.equal(challengeFragment(wrong), '');
  }
  for (const text of ['', '#c=', '#c=v1.x', '#main-content', '#c=' + 'A'.repeat(20_000)]) {
    assert.equal(readChallenge(text), null);
  }
});

test('pips add up', () => {
  assert.equal(pipsIn(tiles.map((_, tile) => tile)), 168);
  assert.ok(isPlay(playMove(0, 'left')) && !isPlay(DRAW) && !isPlay(PASS));
  assert.equal(tileOf(playMove(17, 'down')), 17);
});

test('the tiles never cover one another, follow on, and stay where they were put', () => {
  const touch = (a: Box, b: Box) => {
    const across = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const down = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return { across, down };
  };
  const widths: number[] = [];
  let apart = 0;
  for (let seed = 0; seed < 600; seed++) {
    const rule = rules[seed % 3];
    let round = dealRound(rule, 2 + (seed % 3), seed);
    let before = layOut(round.table);
    while (!round.result) {
      round = play(round, chooseMove(viewOf(round), seed % 2 ? 'easy' : 'medium', seed));
      const now = layOut(round.table);
      // Nothing that was on the table moves.
      for (const old of before.laid) {
        assert.deepEqual(
          now.laid.find(({ tile }) => tile === old.tile),
          old,
        );
      }
      before = now;
    }
    const { laid, bounds } = before;
    assert.equal(laid.length, round.table.main.length + round.table.up.length + round.table.down.length);
    laid.forEach((one, index) => {
      for (const other of laid.slice(index + 1)) {
        const { across, down } = touch(one.box, other.box);
        assert.ok(!(across > 0 && down > 0), `seed ${seed}: ${one.tile} covers ${other.tile}`);
      }
    });
    const at = (tile: number) => laid.find((one) => one.tile === tile)!.box;
    const { main, up, down, spinner } = round.table;
    const chains = [
      main,
      ...(spinner < 0
        ? []
        : [
            [main[spinner], ...up],
            [main[spinner], ...down],
          ]),
    ];
    for (const chain of chains) {
      chain.slice(1).forEach((next, index) => {
        const { across, down: high } = touch(at(chain[index].tile), at(next.tile));
        if (!((across === 0 && high > 0) || (high === 0 && across > 0))) apart++;
      });
    }
    widths.push(Math.max(bounds.w, bounds.h));
  }
  // A line hemmed in on all sides goes on a little further off. It must stay a rarity.
  assert.ok(apart <= 12, `${apart} tiles stand apart from the one before`);
  widths.sort((a, b) => a - b);
  // A quarter tile stays at least 7 px on a 320 px phone in nineteen games out of twenty.
  assert.ok(widths[Math.floor(widths.length * 0.95)] <= 40, 'the table stays readable');
});

test('places offered together are named by where they are drawn, never two alike', () => {
  const across = { left: -1, right: 1, top: 0, bottom: 0 } as const;
  const down = { left: 0, right: 0, top: -1, bottom: 1 } as const;
  let checked = 0;
  for (let seed = 0; seed < 300; seed++) {
    let round = dealRound(rules[seed % 3], 2 + (seed % 3), seed);
    while (!round.result) {
      const { spots } = layOut(round.table);
      for (let i = 0; i < spots.length; i++) {
        for (let j = i + 1; j < spots.length; j++) {
          const pair = [spots[i], spots[j]];
          const sides = sidesOf(pair);
          const [one, two] = pair.map(({ end }) => sides[end]!);
          assert.notEqual(one, two);
          // The one called further left or higher up is not drawn the other way round.
          const dx = pair[0].box.x - pair[1].box.x;
          const dy = pair[0].box.y - pair[1].box.y;
          assert.ok((across[one] - across[two]) * dx + (down[one] - down[two]) * dy >= 0);
          checked++;
        }
      }
      round = play(round, chooseMove(viewOf(round), 'easy', seed));
    }
  }
  assert.ok(checked > 1_000);
});

test('on a level line the top arm of the spinner is drawn above the bottom one', () => {
  // A spinner laid on the left arm, then one more tile beyond it.
  const table = laid(
    [
      [1, 2, 'right'],
      [1, 1, 'left'],
      [1, 5, 'left'],
    ],
    'fives',
  );
  const { spots } = layOut(table);
  const at = (end: string) => spots.find((spot) => spot.end === end)!.box;
  assert.ok(at('up').y < at('down').y);
});
