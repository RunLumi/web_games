import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_CHALLENGE_SCORE,
  challengeFragment,
  challengeOutcome,
  readChallenge,
} from '../src/apps/mental-math-sprint/link.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import { buildShareMessage } from '../src/lib/game/share.ts';

test('a challenge link keeps the question seed and the score to beat', () => {
  for (const challenge of [
    { seed: 0, score: 1 },
    { seed: 0xffff_ffff, score: MAX_CHALLENGE_SCORE },
  ]) {
    const fragment = challengeFragment(challenge);
    assert.match(fragment, /^#c=v1\.[A-Za-z0-9_-]+$/);
    assert.deepEqual(readChallenge(fragment), challenge);
  }
});

test('a round without a score to beat shares the plain game link', () => {
  assert.equal(challengeFragment({ seed: 7, score: 0 }), '');
  assert.equal(challengeFragment({ seed: 7, score: MAX_CHALLENGE_SCORE + 1 }), '');
});

test('damaged, foreign and out-of-range challenge links open a normal game', () => {
  const linkTo = (value: unknown) => '#c=' + encodeLinkState(value);
  for (const fragment of [
    '',
    '#',
    '#main',
    '#p=v1.abc',
    '#c=',
    '#c=v1.broken',
    '#c=v2.abc',
    '#c=v1.' + 'A'.repeat(20_000),
    challengeFragment({ seed: 7, score: 14 }).slice(0, 20),
    linkTo(null),
    linkTo([7, 14]),
    linkTo({ s: 7 }),
    linkTo({ s: '7', t: 14 }),
    linkTo({ s: -1, t: 14 }),
    linkTo({ s: 0x1_0000_0000, t: 14 }),
    linkTo({ s: 1.5, t: 14 }),
    linkTo({ s: 7, t: 0 }),
    linkTo({ s: 7, t: MAX_CHALLENGE_SCORE + 1 }),
    linkTo({ s: 7, t: '<b>14</b>' }),
  ]) {
    assert.equal(readChallenge(fragment), null, fragment.slice(0, 60));
  }
});

test('only a higher score beats a challenge', () => {
  assert.equal(challengeOutcome(15, 14), 'beaten');
  assert.equal(challengeOutcome(14, 14), 'equal');
  assert.equal(challengeOutcome(13, 14), 'missed');
});

test('a shared message carries only the fragment the game asked for', () => {
  const page = 'https://runlumi.app/webgames/vi/mental-math-sprint?utm=x#c=v1.old';
  assert.equal(
    buildShareMessage(['Result: 14'], page, '#c=v1.new'),
    'Result: 14\nhttps://runlumi.app/webgames/vi/mental-math-sprint#c=v1.new',
  );
});
