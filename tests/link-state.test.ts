import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compressSync, strToU8 } from 'fflate';
import {
  decodeLinkState,
  encodeLinkState,
  MAX_LINK_STATE_BYTES,
  MAX_LINK_STATE_FRAGMENT_CHARS,
  pickAt,
} from '../src/lib/game/link-state.ts';
import { readChallenge as readBackgammon } from '../src/apps/backgammon/link.ts';
import { readChallenge as readMinesweeper } from '../src/apps/minesweeper/link.ts';
import { readChallenge as readNonogram } from '../src/apps/nonogram/link.ts';
import { readChallenge as readSchulte } from '../src/apps/schulte-table/link.ts';
import { readChallenge as readSeaBattle } from '../src/apps/sea-battle/link.ts';
import { readChallenge as readSolitaire } from '../src/apps/sea-battle-solitaire/link.ts';
import { readChallenge as readSequence } from '../src/apps/sequence-memory/link.ts';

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

test('pickAt and link decoders reject string-coerced, float, negative, and non-object indices', () => {
  const items = ['alpha', 'beta'] as const;
  assert.equal(pickAt(items, 0), 'alpha');
  assert.equal(pickAt(items, 1), 'beta');
  for (const bad of [-1, 2, 0.5, Number.NaN, '0', 'toString', null, undefined, true, [0]]) {
    assert.equal(pickAt(items, bad), undefined, String(bad));
  }

  assert.equal(readMinesweeper('#m=' + encodeLinkState(['0', '0', 1, 100, 0, 0])), null);
  assert.equal(readNonogram('#n=' + encodeLinkState(['0', 1, 100, 0])), null);
  assert.equal(readSchulte('#t=' + encodeLinkState([5, '0', 1, ...Array(25).fill(10)])), null);
  assert.equal(readSolitaire('#p=' + encodeLinkState(['0', '0', 1, 100, 0])), null);
  assert.equal(readSequence('#s=' + encodeLinkState(['0', '0', 1, 3])), null);
  assert.equal(readBackgammon('#c=' + encodeLinkState({ r: '0', l: 0, s: 1, n: 10 })), null);
  assert.equal(readBackgammon('#c=' + encodeLinkState([0, 0, 1, 10])), null);
  assert.equal(readSeaBattle('#c=' + encodeLinkState({ r: '0', s: 1, n: 20 })), null);
  assert.equal(readSeaBattle('#c=' + encodeLinkState([0, 1, 20])), null);
});
