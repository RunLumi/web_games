import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { localeIds } from '../src/lib/i18n/locales.ts';
import { applyMove, createGame, legalMoves } from '../src/apps/dots-and-boxes/rules.ts';

const localeDir = new URL('../src/apps/dots-and-boxes/locales/', import.meta.url);
function copyFor(locale: string) {
  return JSON.parse(readFileSync(new URL(`${locale}.json`, localeDir), 'utf8'));
}

test('a fresh 3 by 3 board exposes 24 legal edges and player one starts', () => {
  const state = createGame();
  assert.equal(legalMoves(state).length, 24);
  assert.deepEqual(state.scores, [0, 0]);
  assert.equal(state.turn, 0);
  assert.equal(state.status, 'playing');
});

test('finishing a box scores it, keeps the turn, and ends a one-box game', () => {
  let state = createGame(1, 1);
  state = applyMove(state, { orientation: 'horizontal', row: 0, col: 0 }).state;
  state = applyMove(state, { orientation: 'horizontal', row: 1, col: 0 }).state;
  state = applyMove(state, { orientation: 'vertical', row: 0, col: 0 }).state;
  const final = applyMove(state, { orientation: 'vertical', row: 0, col: 1 });

  assert.equal(final.claimed, 1);
  assert.deepEqual(final.state.scores, [0, 1]);
  assert.equal(final.state.turn, 1);
  assert.equal(final.state.status, 'finished');
  assert.deepEqual(legalMoves(final.state), []);
});

test('a move that closes two boxes awards both boxes to the same player', () => {
  let state = createGame(1, 2);
  const moves = [
    { orientation: 'horizontal', row: 0, col: 0 },
    { orientation: 'horizontal', row: 0, col: 1 },
    { orientation: 'horizontal', row: 1, col: 0 },
    { orientation: 'horizontal', row: 1, col: 1 },
    { orientation: 'vertical', row: 0, col: 0 },
    { orientation: 'vertical', row: 0, col: 2 },
    { orientation: 'vertical', row: 0, col: 1 },
  ] as const;
  for (const edge of moves.slice(0, -1)) state = applyMove(state, edge).state;
  const result = applyMove(state, moves.at(-1)!);

  assert.equal(result.claimed, 2);
  assert.deepEqual(result.state.scores, [2, 0]);
  assert.equal(result.state.status, 'finished');
});

test('invalid, duplicate, and post-game moves are rejected', () => {
  const state = createGame(1, 1);
  assert.throws(() => applyMove(state, { orientation: 'vertical', row: -1, col: 0 }), RangeError);
  const next = applyMove(state, { orientation: 'vertical', row: 0, col: 0 }).state;
  assert.throws(
    () => applyMove(next, { orientation: 'vertical', row: 0, col: 0 }),
    /already been drawn/,
  );

  let finished = createGame(1, 1);
  for (const edge of legalMoves(finished).slice(0, 4)) finished = applyMove(finished, edge).state;
  assert.equal(finished.status, 'finished');
  assert.throws(() => applyMove(finished, { orientation: 'horizontal', row: 1, col: 0 }), /finished/);
});

test('board dimensions are bounded and must be positive integers', () => {
  assert.throws(() => createGame(0, 1), RangeError);
  assert.throws(() => createGame(1.5, 1), RangeError);
  assert.throws(() => createGame(7, 1), RangeError);
});

test('published game copy is complete and has an explicit machine-draft pack in all 86 locales', () => {
  assert.equal(localeIds.length, 86);
  assert.equal(readdirSync(localeDir).filter((file) => file.endsWith('.json')).length, 86);
  const reference = copyFor('en');
  const referenceKeys = Object.keys(reference.ui).sort();
  const titles = new Set<string>();
  for (const locale of localeIds) {
    const copy = copyFor(locale);
    for (const field of [
      'name',
      'categoryName',
      'title',
      'summary',
      'description',
      'keywords',
      'example',
    ]) {
      assert.equal(typeof copy[field], 'string', `${locale} is missing ${field}`);
      assert.ok(copy[field].trim(), `${locale} has empty ${field}`);
    }
    assert.equal(copy.steps.length, 3, `${locale} needs three play steps`);
    assert.ok(copy.faqs.length > 0, `${locale} needs a FAQ`);
    assert.deepEqual(
      Object.keys(copy.ui).sort(),
      referenceKeys,
      `${locale} UI keys differ from English`,
    );
    assert.ok(!JSON.stringify(copy).includes('TODO'), `${locale} contains placeholder copy`);
    assert.ok(copy.ui.machineDraftNotice, `${locale} lacks the review notice`);
    assert.ok(!titles.has(copy.title), `Duplicate localized title: ${copy.title}`);
    titles.add(copy.title);
  }
  assert.equal(titles.size, 86);
});
