import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  bestRun,
  defaultSetup,
  emptySaved,
  parseSaved,
  saveRun,
} from '../src/apps/schulte-table/best.ts';
import { challengeFragment, readChallenge } from '../src/apps/schulte-table/link.ts';
import {
  createRound,
  createTable,
  foundBy,
  isFinished,
  isRun,
  labelOf,
  MAX_TIME,
  orders,
  sizes,
  tapSquare,
  type Order,
  type Size,
} from '../src/apps/schulte-table/rules.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';

const setups = sizes.flatMap((size) => orders.map((order) => ({ size, order })));
const evenRun = (size: Size, gap = 50) =>
  Array.from({ length: size * size }, (_, step) => (step + 1) * gap);

test('one seed always gives the same table, and another seed another one', () => {
  const setup = { size: 5, order: 'up' } as const;
  assert.deepEqual(createTable(setup, 7), createTable(setup, 7));
  assert.notDeepEqual(createTable(setup, 7).steps, createTable(setup, 8).steps);
  // Links hold only the seed, so a change here would break every link already sent.
  assert.deepEqual(createTable({ size: 3, order: 'up' }, 7).steps, [5, 7, 3, 1, 2, 4, 6, 8, 0]);
});

test('every table holds each number once', () => {
  for (const setup of setups) {
    const { steps } = createTable(setup, 12345);
    const labels = steps.map((step) => labelOf(setup, step));
    assert.equal(new Set(labels.map(({ value, red }) => `${red}${value}`)).size, setup.size ** 2);
  }
});

test('numbers are spread evenly over the squares', () => {
  const counts = Array.from({ length: 9 }, () => 0);
  for (let seed = 0; seed < 9000; seed++) {
    counts[createTable({ size: 3, order: 'up' }, seed).steps.indexOf(0)]++;
  }
  for (const count of counts) assert.ok(count > 850 && count < 1150, String(counts));
});

test('the three orders count up, count down, and alternate black up with red down', () => {
  const read = (size: Size, order: Order) =>
    Array.from({ length: size * size }, (_, step) => {
      const { value, red } = labelOf({ size, order }, step);
      return (red ? 'r' : '') + value;
    }).join(' ');
  assert.equal(read(3, 'up'), '1 2 3 4 5 6 7 8 9');
  assert.equal(read(3, 'down'), '9 8 7 6 5 4 3 2 1');
  assert.equal(read(3, 'redBlack'), '1 r4 2 r3 3 r2 4 r1 5');
  assert.equal(read(4, 'redBlack'), '1 r8 2 r7 3 r6 4 r5 5 r4 6 r3 7 r2 8 r1');
  assert.throws(() => labelOf({ size: 3, order: 'up' }, 9), RangeError);
});

test('a round counts misses, ignores found squares and ends with the last number', () => {
  for (const setup of setups) {
    const table = createTable(setup, 99);
    let round = createRound(table);
    const wrong = tapSquare(round, table.steps.indexOf(1), 10);
    assert.equal(wrong.tap, 'miss');
    round = wrong.round;
    for (let step = 0; step < table.steps.length; step++) {
      assert.equal(isFinished(round), false);
      const square = table.steps.indexOf(step);
      const found = tapSquare(round, square, (step + 1) * 100);
      assert.equal(found.tap, 'found');
      round = found.round;
      assert.deepEqual(tapSquare(round, square, 1e6), { round, tap: 'ignored' });
    }
    assert.equal(isFinished(round), true);
    assert.equal(round.misses, 1);
    assert.equal(round.splits.at(-1), setup.size ** 2 * 100);
    assert.ok(isRun(round.splits, setup.size));
  }
});

test('times never run backwards or past the limit, and bad input is refused', () => {
  const table = createTable({ size: 3, order: 'up' }, 1);
  const first = tapSquare(createRound(table), table.steps.indexOf(0), 500).round;
  assert.deepEqual(tapSquare(first, table.steps.indexOf(1), 400).round.splits, [500, 500]);
  assert.deepEqual(tapSquare(first, table.steps.indexOf(1), 1e9).round.splits, [500, MAX_TIME]);
  for (const square of [-1, 9, 1.5, NaN]) {
    assert.throws(() => tapSquare(first, square, 600), RangeError);
  }
  assert.throws(() => tapSquare(first, 0, NaN), RangeError);
  assert.throws(() => createTable({ size: 8 as Size, order: 'up' }, 1), RangeError);
  assert.throws(() => createTable({ size: 3, order: 'side' as Order }, 1), RangeError);
  assert.throws(() => createTable({ size: 3, order: 'up' }, -1), RangeError);
});

test('a link carries the same table and the exact run', () => {
  for (const setup of setups) {
    const challenge = { ...setup, seed: 0xffff_ffff, run: evenRun(setup.size, 137) };
    const fragment = challengeFragment(challenge);
    assert.ok(fragment.length < 400, `${fragment.length}`);
    assert.deepEqual(readChallenge(fragment), challenge);
  }
  assert.equal(challengeFragment({ ...defaultSetup, seed: 1, run: [1, 2] }), '');
});

test('damaged links open a normal game', () => {
  const link = (value: unknown) => '#t=' + encodeLinkState(value);
  const gaps = Array.from({ length: 9 }, () => 50);
  assert.ok(readChallenge(link([3, 0, 1, ...gaps])));
  for (const fragment of [
    '',
    '#t=',
    '#t=v1.zzz',
    '#c=' + encodeLinkState([3, 0, 1, ...gaps]),
    link(null),
    link({ size: 3 }),
    link([3, 0, 1, ...gaps.slice(1)]),
    link([3, 0, 1, ...gaps, 50]),
    link([8, 0, 1, ...gaps]),
    link([3, 3, 1, ...gaps]),
    link([3, 'length', 1, ...gaps]),
    link([3, 0, -1, ...gaps]),
    link([3, 0, 1, -50, ...gaps.slice(1)]),
    link([3, 0, 1, 0.5, ...gaps.slice(1)]),
    link([3, 0, 1, '50', ...gaps.slice(1)]),
    link([3, 0, 1, MAX_TIME, ...gaps.slice(1)]),
    link([3, 0, 1, ...gaps.map(() => 0)]),
  ]) {
    assert.equal(readChallenge(fragment), null, fragment);
  }
});

test('the pace of a recorded run follows the clock', () => {
  const run = evenRun(3);
  assert.equal(foundBy(run, 0), 0);
  assert.equal(foundBy(run, 149), 2);
  assert.equal(foundBy(run, 150), 3);
  assert.equal(foundBy(run, 9999), 9);
});

test('only a faster run replaces the best one, for each size and order', () => {
  const up = { size: 3, order: 'up' } as const;
  const down = { size: 3, order: 'down' } as const;
  const first = saveRun(emptySaved, up, evenRun(3, 50));
  assert.equal(saveRun(first, up, evenRun(3, 50)), first);
  assert.equal(saveRun(first, up, evenRun(3, 60)), first);
  const faster = saveRun(first, up, evenRun(3, 40));
  assert.deepEqual(bestRun(faster, up), evenRun(3, 40));
  assert.equal(bestRun(faster, down), null);
  assert.deepEqual(parseSaved(JSON.stringify(faster)), faster);
});

test('damaged storage loses only the damaged parts', () => {
  for (const text of [null, '', '{', '4', '"x"', '[]', '{"best":7}']) {
    assert.deepEqual(parseSaved(text), emptySaved, String(text));
  }
  const saved = {
    setup: { size: 9, order: 'up' },
    best: { '3-up': evenRun(3), '4-up': evenRun(3), '3-down': 'fast', '9-up': evenRun(3) },
  };
  assert.deepEqual(parseSaved(JSON.stringify(saved)), {
    setup: defaultSetup,
    best: { '3-up': evenRun(3) },
  });
});
