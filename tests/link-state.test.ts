import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compressSync, strToU8 } from 'fflate';
import {
  decodeLinkState,
  encodeLinkState,
  MAX_LINK_STATE_BYTES,
  MAX_LINK_STATE_FRAGMENT_CHARS,
} from '../src/lib/game/link-state.ts';

function base64Url(bytes: Uint8Array) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

test('link state round-trips Unicode JSON in a versioned URL-safe fragment', () => {
  const state = { version: 1, title: 'Cà phê ☕', words: ['niño', '東京', 'أهلاً'] };
  const encoded = encodeLinkState(state);
  assert.match(encoded, /^v1\.[A-Za-z0-9_-]+$/);
  assert.ok(encoded.length <= MAX_LINK_STATE_FRAGMENT_CHARS);
  assert.deepEqual(decodeLinkState(encoded), state);
});

test('the same state gives the same link at any time', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000_000_000 });
  const first = encodeLinkState({ version: 1, moves: [3, 4] });
  t.mock.timers.setTime(1_000_000_005_000);
  assert.equal(encodeLinkState({ version: 1, moves: [3, 4] }), first);
});

test('link state rejects oversize JSON before compression', () => {
  assert.throws(() => encodeLinkState({ word: 'x'.repeat(MAX_LINK_STATE_BYTES) }), RangeError);
});

test('link state rejects unsupported, malformed, and invalid JSON payloads', () => {
  assert.throws(() => decodeLinkState('v2.AA'), /version/);
  assert.throws(() => decodeLinkState('v1.not+base64'), /malformed/);
  assert.throws(
    () => decodeLinkState('v1.' + 'A'.repeat(MAX_LINK_STATE_FRAGMENT_CHARS + 1)),
    /large|invalid/,
  );
  assert.throws(
    () => decodeLinkState('v1.' + base64Url(compressSync(strToU8('not JSON')))),
    /corrupt|invalid/,
  );
});

test('link state caps decompressed output', () => {
  const oversized = JSON.stringify({ word: 'x'.repeat(MAX_LINK_STATE_BYTES) });
  const encoded = 'v1.' + base64Url(compressSync(strToU8(oversized)));
  assert.throws(() => decodeLinkState(encoded), /large/);
});
