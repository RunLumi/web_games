import test from 'node:test';
import assert from 'node:assert/strict';
import {
  challengeFragment,
  emptySaves,
  MAX_TIME,
  parseSaves,
  readChallenge,
  saveTime,
  withDaily,
  withFree,
  withoutFree,
  type FreeBoard,
} from '../src/lib/game/solo-saves.ts';

const KINDS = 3;
const mine: FreeBoard = { kind: 1, seed: 7, marks: '012', time: 500, hints: 2, rival: null };
const theirs: FreeBoard = { ...mine, seed: 8, rival: { time: 900, hints: 0 } };

test('an own puzzle has a place for each kind, and a friend’s has its own', () => {
  const both = withFree(withFree(emptySaves, mine), theirs);
  assert.deepEqual(both.free, { 1: mine });
  assert.deepEqual(both.linked, theirs);
  assert.equal(both.last, 'linked');
  assert.deepEqual(parseSaves(JSON.stringify(both), KINDS), both);
  assert.equal(withoutFree(both, theirs).linked, null);
  assert.deepEqual(withoutFree(both, mine).free, {});
  // Another tab has begun a different one: that one stays.
  assert.equal(withoutFree(both, { ...mine, seed: 99 }), both);
  assert.equal(withoutFree(both, { ...theirs, seed: 99 }), both);
  // Nothing was changed in place.
  assert.deepEqual(emptySaves.free, {});
});

test('only a faster time replaces the best one', () => {
  const first = saveTime(emptySaves, 0, 300);
  assert.equal(first.best[0], 300);
  assert.equal(saveTime(first, 0, 300), first);
  assert.equal(saveTime(first, 0, 299).best[0], 299);
  assert.equal(saveTime(first, 2, 900).best[0], 300);
});

test('today’s finished puzzle stays finished, and a wrong clock blocks nothing', () => {
  const board = { day: 100, marks: '1', time: 1, hints: 0, done: true };
  const done = withDaily(emptySaves, board, 100);
  assert.equal(withDaily(done, { ...board, done: false }, 100), done);
  assert.equal(withDaily(done, { ...board, day: 99 }, 100), done);
  assert.equal(withDaily(done, { ...board, day: 101 }, 101).daily?.day, 101);
  const future = withDaily(emptySaves, { ...board, day: 500 }, 500);
  assert.equal(withDaily(future, board, 100).daily?.day, 100);
});

test('damaged storage loses only its damaged parts', () => {
  for (const text of [null, '', '{', '[]', '7', 'null', '"x"']) {
    const { kind, best, free, daily, linked } = parseSaves(text, KINDS);
    assert.deepEqual(
      { kind, best, free, daily, linked },
      {
        kind: 0,
        best: {},
        free: {},
        daily: null,
        linked: null,
      },
    );
  }
  const read = parseSaves(
    JSON.stringify({
      kind: 9,
      best: { 0: -1, 1: 50, 7: 5 },
      free: { 0: mine, 1: mine, 2: { ...mine, kind: 2, seed: -1 } },
      linked: mine,
      daily: { day: 1, marks: 'x'.repeat(2_000), time: 0, hints: 0, done: false },
      last: 'elsewhere',
      days: { lastSolved: 5, streak: 9, best: 2 },
    }),
    KINDS,
  );
  assert.deepEqual(read, { ...emptySaves, best: { 1: 50 }, free: { 1: mine } });
});

test('a challenge survives its link, and a damaged one is refused', () => {
  const sent = { kind: 2, seed: 0xffff_ffff, time: 4_200, hints: 3 };
  const fragment = challengeFragment('#h=', sent);
  assert.match(fragment, /^#h=[\w.~-]+$/);
  assert.deepEqual(readChallenge('#h=', fragment, KINDS), sent);
  assert.equal(readChallenge('#n=', fragment, KINDS), null);
  assert.equal(readChallenge('#h=', fragment, 2), null);
  for (const bad of ['', '#h=', '#h=v1.broken', '#h=%%%']) {
    assert.equal(readChallenge('#h=', bad, KINDS), null);
  }
  for (const bad of [{ seed: -1 }, { time: MAX_TIME + 1 }, { hints: 1_000 }, { kind: 1.5 }]) {
    const broken = challengeFragment('#h=', { ...sent, ...bad });
    assert.equal(readChallenge('#h=', broken, KINDS), null, JSON.stringify(bad));
  }
});

test('a game that counts turns has them in its links and saves, and other games do not', () => {
  const sent = { kind: 1, seed: 7, time: 500, hints: 2 };
  const plain = challengeFragment('#a=', sent);
  const counted = challengeFragment('#a=', { ...sent, turns: 6 });
  assert.deepEqual(readChallenge('#a=', plain, KINDS), sent);
  assert.deepEqual(readChallenge('#a=', counted, KINDS, true), { ...sent, turns: 6 });
  assert.equal(readChallenge('#a=', counted, KINDS), null);
  assert.equal(readChallenge('#a=', plain, KINDS, true), null);
  for (const turns of [-1, 1.5, 1_000]) {
    assert.equal(readChallenge('#a=', challengeFragment('#a=', { ...sent, turns }), KINDS, true), null);
  }
  const linked = { ...mine, rival: { time: 1, hints: 0, turns: 4 } };
  const read = (rival: object) =>
    parseSaves(JSON.stringify(withFree(emptySaves, { ...linked, rival } as FreeBoard)), KINDS).linked;
  assert.deepEqual(read(linked.rival), linked);
  assert.deepEqual(read({ time: 1, hints: 0, turns: 'x' })?.rival, { time: 1, hints: 0 });
});
