import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import { createTurnLink } from '../src/lib/game/turn-link.ts';
import type { Turns } from '../src/lib/game/turns.ts';
import {
  moveFragment as fourMoveFragment,
  readMoves as fourReadMoves,
} from '../src/apps/four-in-a-row/link.ts';
import { createGame, playMove } from '../src/apps/four-in-a-row/rules.ts';

type DemoRule = 'small' | 'large';
type DemoGame = Turns<DemoRule>;

test('turn-link round-trips valid games, omits empty moves, and rejects unknown rules when encoding', () => {
  const link = createTurnLink<DemoRule, DemoGame>({
    rules: ['small', 'large'],
    maxMoves: 4,
    replay: (rule, moves) => ({ rule, moves, status: 'playing' }),
  });

  assert.equal(link.moveFragment({ rule: 'small', moves: [], status: 'playing' }), '');

  const game: DemoGame = { rule: 'large', moves: [0, 3, 1], status: 'playing' };
  const fragment = link.moveFragment(game);
  assert.match(fragment, /^#g=v1\.[A-Za-z0-9_-]+$/);
  assert.deepEqual(link.readMoves(fragment), game);

  assert.throws(
    () => link.moveFragment({ rule: 'missing' as DemoRule, moves: [0], status: 'playing' }),
    RangeError,
  );
});

test('turn-link rejects malformed, non-object, out-of-range, and non-integer payloads before replay', () => {
  let replayCalls = 0;
  const link = createTurnLink<DemoRule, DemoGame>({
    rules: ['small', 'large'],
    maxMoves: 3,
    replay: (rule, moves) => {
      replayCalls += 1;
      return { rule, moves, status: 'playing' };
    },
  });

  for (const raw of ['', '#x=v1.AA', '#g=', '#g=v1.broken', '#g=v2.AA']) {
    assert.equal(link.readMoves(raw), null, raw);
  }

  const badPayloads: unknown[] = [
    null,
    42,
    'text',
    [0, [1]],
    {},
    { r: 0 },
    { m: [0] },
    { r: -1, m: [0] },
    { r: 2, m: [0] },
    { r: 0.5, m: [0] },
    { r: '0', m: [0] },
    { r: 0, m: [] },
    { r: 0, m: [0, 1, 2, 3] },
    { r: 0, m: '0' },
    { r: 0, m: [-1] },
    { r: 0, m: [1.5] },
    { r: 0, m: ['0'] },
    { r: 0, m: [null] },
    { r: 0, m: [true] },
    { r: 0, m: [{}] },
    { r: 0, m: [Number.MAX_SAFE_INTEGER + 1] },
  ];

  for (const payload of badPayloads) {
    assert.equal(link.readMoves('#g=' + encodeLinkState(payload)), null, JSON.stringify(payload));
  }
  assert.equal(replayCalls, 0);
});

test('turn-link works end-to-end with four-in-a-row replay and rejects tampered move links', () => {
  const state = [3, 3, 2, 4].reduce(playMove, createGame('standard'));
  const fragment = fourMoveFragment(state);
  assert.deepEqual(fourReadMoves(fragment)?.moves, [3, 3, 2, 4]);
  assert.equal(fourReadMoves('#g=' + encodeLinkState({ r: 0, m: [3, 99] })), null);
  assert.equal(fourReadMoves('#g=' + encodeLinkState({ r: 0, m: [3, 1.2] })), null);
});
