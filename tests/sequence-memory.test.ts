import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  bestOf,
  defaultSaved,
  parseSaved,
  saveScore,
  type Saved,
} from '../src/apps/sequence-memory/best.ts';
import { challengeFragment, readChallenge } from '../src/apps/sequence-memory/link.ts';
import { frameAt, LEAD_MS, playbackMs, stepMs } from '../src/apps/sequence-memory/playback.ts';
import {
  boards,
  MAX_STEPS,
  orders,
  scoreOf,
  sequenceOf,
  startDuel,
  startRound,
  tapDuel,
  tapRound,
  type Duel,
  type Round,
} from '../src/apps/sequence-memory/rules.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import { localeIds } from '../src/lib/i18n/locales.ts';

const right = ({ setup, steps, entered }: Round) =>
  setup.order === 'forward' ? steps[entered] : steps[steps.length - 1 - entered];

function playTo(round: Round, score: number): Round {
  let current = round;
  while (scoreOf(current) < score) current = tapRound(current, right(current)).round;
  return current;
}

test('a seed fixes the sequence, and a longer one starts with the shorter one', () => {
  assert.deepEqual(sequenceOf(9, 1, 8), sequenceOf(9, 1, 8));
  for (const board of boards) {
    const long = sequenceOf(board, 77, MAX_STEPS);
    assert.equal(long.length, MAX_STEPS);
    assert.deepEqual(sequenceOf(board, 77, 12), long.slice(0, 12));
    assert.equal(new Set(long).size, board, 'every light is used');
    assert.ok(long.every((tile) => Number.isInteger(tile) && tile >= 0 && tile < board));
    assert.notDeepEqual(sequenceOf(board, 78, 12), long.slice(0, 12));
  }
});

test('links already sent keep their sequence', () => {
  assert.deepEqual(
    [sequenceOf(4, 7, 10), sequenceOf(9, 7, 10), sequenceOf(16, 7, 10)],
    JSON.parse(readFileSync('tests/fixtures/sequence-memory.json', 'utf8')),
  );
});

test('a light never repeats at once on large boards and at most twice in a row on four lights', () => {
  let doubles = 0;
  for (let seed = 0; seed < 200; seed++) {
    for (const board of [9, 16] as const) {
      const steps = sequenceOf(board, seed, 60);
      assert.ok(steps.every((tile, at) => tile !== steps[at - 1]));
    }
    const four = sequenceOf(4, seed, 60);
    assert.ok(four.every((tile, at) => at < 2 || tile !== four[at - 1] || tile !== four[at - 2]));
    doubles += four.filter((tile, at) => tile === four[at - 1]).length;
  }
  assert.ok(doubles > 0);
});

test('bad boards, seeds and lengths are refused', () => {
  assert.throws(() => sequenceOf(5 as 4, 1, 3), RangeError);
  assert.throws(() => sequenceOf(4, -1, 3), RangeError);
  assert.throws(() => sequenceOf(4, 1.5, 3), RangeError);
  assert.throws(() => sequenceOf(4, 1, MAX_STEPS + 1), RangeError);
  assert.throws(() => sequenceOf(4, 1, -1), RangeError);
});

test('a repeated sequence grows by one step, forwards and backwards', () => {
  for (const board of boards) {
    for (const order of orders) {
      const start = startRound({ board, order }, 5);
      assert.deepEqual([start.steps.length, scoreOf(start)], [1, 0]);
      const after = playTo(start, 6);
      assert.deepEqual([after.steps.length, after.entered, after.status], [7, 0, 'playing']);
      assert.deepEqual(after.steps, sequenceOf(board, 5, 7));
      const first = tapRound(after, right(after));
      assert.equal(first.tap, 'right');
      assert.equal(first.round.entered, 1);
    }
  }
});

test('one wrong light ends the round and names the right one', () => {
  const round = playTo(startRound({ board: 9, order: 'backward' }, 5), 3);
  const expected = round.steps.at(-1)!;
  const wrong = (expected + 1) % 9;
  const { round: lost, tap } = tapRound(round, wrong);
  assert.equal(tap, 'wrong');
  assert.deepEqual([lost.status, scoreOf(lost)], ['lost', 3]);
  assert.deepEqual(lost.miss, { tapped: wrong, right: expected });
  assert.equal(tapRound(lost, expected).round, lost, 'nothing changes after the end');
  assert.throws(() => tapRound(round, 9), RangeError);
});

test('the longest sequence ends the round as a win', () => {
  const won = playTo(startRound({ board: 4, order: 'forward' }, 3), MAX_STEPS);
  assert.deepEqual([won.status, scoreOf(won), won.steps.length], ['won', MAX_STEPS, MAX_STEPS]);
});

test('two players repeat and add one light in turns', () => {
  const add = (duel: Duel, tile: number) => {
    let current = duel;
    for (const step of duel.steps) current = tapDuel(current, step).duel;
    return tapDuel(current, tile);
  };
  const first = add(startDuel(4), 2);
  assert.equal(first.tap, 'added');
  assert.deepEqual([first.duel.turn, first.duel.steps, first.duel.entered], [1, [2], 0]);
  const second = add(first.duel, 2);
  assert.deepEqual([second.duel.turn, second.duel.steps], [0, [2, 2]]);
  const lost = tapDuel(second.duel, 1);
  assert.equal(lost.tap, 'wrong');
  assert.deepEqual([lost.duel.winner, lost.duel.miss], [1, { tapped: 1, right: 2 }]);
  assert.equal(tapDuel(lost.duel, 2).duel, lost.duel);
  assert.throws(() => tapDuel(second.duel, 4), RangeError);

  let full = startDuel(9);
  while (full.steps.length < MAX_STEPS) full = add(full, full.steps.length % 9).duel;
  const { turn } = full;
  for (const step of full.steps) full = tapDuel(full, step).duel;
  assert.equal(full.winner, turn, 'repeating the longest sequence wins');
});

test('playback shows every step once, with a dark gap, below three flashes a second', () => {
  for (const length of [1, 5, 20, MAX_STEPS]) {
    assert.ok(1000 / stepMs(length) < 3);
    assert.deepEqual(frameAt(length, 0), { step: null, done: false });
    const seen: (number | null)[] = [];
    for (let ms = 0; ms <= playbackMs(length); ms += 10) {
      const { step } = frameAt(length, ms);
      if (step !== seen.at(-1)) seen.push(step);
    }
    assert.deepEqual(
      seen,
      Array.from({ length }, (_, step) => [null, step])
        .flat()
        .concat(null),
    );
    assert.deepEqual(frameAt(length, playbackMs(length)), { step: null, done: true });
  }
  assert.equal(frameAt(3, LEAD_MS).step, 0);
  assert.ok(stepMs(20) <= stepMs(1));
});

test('the best score is kept for each board and order', () => {
  const setup = { board: 9, order: 'forward' } as const;
  const saved = saveScore(defaultSaved, setup, 7);
  assert.equal(bestOf(saved, setup), 7);
  assert.equal(saveScore(saved, setup, 7), saved);
  assert.equal(saveScore(saved, setup, 3), saved);
  assert.equal(saveScore(saved, setup, 0), saved);
  assert.equal(bestOf(saved, { board: 9, order: 'backward' }), 0);
  assert.deepEqual(parseSaved(JSON.stringify(saved)), saved);
});

test('damaged storage keeps what is sound', () => {
  assert.deepEqual(parseSaved(null), defaultSaved);
  assert.deepEqual(parseSaved('{'), defaultSaved);
  assert.deepEqual(parseSaved('[]'), defaultSaved);
  const mixed: Saved = parseSaved(
    JSON.stringify({
      setup: { board: 5, order: 'forward' },
      players: 3,
      sound: 'yes',
      best: { '4-forward': 9, '9-forward': 101, '16-backward': -1, '7-forward': 5, '9-backward': 2.5 },
    }),
  );
  assert.deepEqual(mixed, { ...defaultSaved, best: { '4-forward': 9 } });
});

test('a challenge link carries the board, the order, the seed and the score', () => {
  const challenge = { board: 16, order: 'backward', seed: 0xffff_ffff, score: 12 } as const;
  assert.deepEqual(readChallenge(challengeFragment(challenge)), challenge);
  assert.equal(challengeFragment({ ...challenge, score: 0 }), '');
  assert.equal(challengeFragment({ ...challenge, score: MAX_STEPS + 1 }), '');
  for (const bad of [
    [3, 0, 1, 5],
    [0, 2, 1, 5],
    [0, 0, -1, 5],
    [0, 0, 1, 0],
    [0, 0, 1, 101],
    [0, 0, 1, 1.5],
    [0, 0, 1],
    [0, 0, 1, 5, 6],
    ['length', 0, 1, 5],
    ['0', 0, 1, 5],
    { 0: 0 },
    null,
  ]) {
    assert.equal(readChallenge('#s=' + encodeLinkState(bad)), null, JSON.stringify(bad));
  }
  assert.equal(readChallenge('#s=v1.broken'), null);
  assert.equal(readChallenge(''), null);
});

test('copy in every language fits search results and never uses the toy brand', () => {
  const files = readdirSync('src/apps/sequence-memory/locales');
  assert.equal(files.length, localeIds.length);
  for (const file of files) {
    const text = readFileSync(`src/apps/sequence-memory/locales/${file}`, 'utf8');
    const { title, description, ui } = JSON.parse(text);
    assert.ok([...title].length <= 65, `${file}: ${[...title].length} ${title}`);
    assert.ok([...description].length <= 170, `${file}: ${[...description].length} characters`);
    assert.doesNotMatch(text, /\bsimon\b|human benchmark/iu, file);
    assert.notEqual(ui.repeat, ui.repeatBack, file);
    assert.notEqual(ui.forward, ui.backward, file);
  }
});
