import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { localeIds } from '../src/lib/i18n/locales.ts';
import {
  createDeal,
  getPlayerCard,
  MAX_PLAYERS,
  MIN_PLAYERS,
  revealDeal,
} from '../src/apps/secret-word-party/rules.ts';

const pairs = [
  ['cat', 'dog'],
  ['tea', 'coffee'],
  ['bus', 'train'],
  ['moon', 'sun'],
] as const;
const localeDir = new URL('../src/apps/secret-word-party/locales/', import.meta.url);

function copyFor(locale: string) {
  return JSON.parse(readFileSync(new URL(`${locale}.json`, localeDir), 'utf8'));
}

test('a fixed seed creates one undercover player and one related word pair', () => {
  const deal = createDeal(42, 5, pairs.length);
  assert.deepEqual(createDeal(42, 5, pairs.length), deal);
  assert.ok(deal.undercoverPlayer >= 0 && deal.undercoverPlayer < 5);
  assert.ok(deal.pairIndex >= 0 && deal.pairIndex < pairs.length);
  const cards = revealDeal(deal, pairs);
  assert.equal(cards.length, 5);
  assert.equal(cards.filter((card) => card.role === 'undercover').length, 1);
  assert.equal(new Set(cards.map((card) => card.word)).size, 2);
  assert.equal(cards[deal.undercoverPlayer].word, pairs[deal.pairIndex][1]);
});

test('player reveal returns only one card', () => {
  const deal = createDeal(99, 4, pairs.length);
  const card = getPlayerCard(deal, 2, pairs);
  assert.equal(card.playerNumber, 2);
  assert.ok(card.role === 'player' || card.role === 'undercover');
  assert.ok(card.word.length > 0);
  assert.equal('undercoverPlayer' in card, false);
  assert.equal('pairIndex' in card, false);
});

test('invalid seeds, player counts, pair counts, and word pairs are rejected', () => {
  assert.throws(() => createDeal(-1, 4, 1), RangeError);
  assert.throws(() => createDeal(1, MIN_PLAYERS - 1, 1), RangeError);
  assert.throws(() => createDeal(1, MAX_PLAYERS + 1, 1), RangeError);
  assert.throws(() => createDeal(1, 4, 0), RangeError);
  assert.throws(() => getPlayerCard(createDeal(1, 4, 1), 5, pairs), RangeError);
  assert.throws(() => getPlayerCard(createDeal(1, 4, 1), 1, [['same', ' SAME']]), RangeError);
  const valid = createDeal(42, 4, pairs.length);
  assert.throws(() => getPlayerCard({ ...valid, pairIndex: Number.NaN }, 1, pairs), RangeError);
  assert.throws(() => revealDeal({ ...valid, playerCount: 50 }, pairs), RangeError);
});

test('secret-word party has complete machine-draft copy and word pairs in all 86 locales', () => {
  const english = copyFor('en');
  const uiKeys = Object.keys(english.ui).sort();
  assert.equal(localeIds.length, 86);
  assert.equal(readdirSync(localeDir).filter((file) => file.endsWith('.json')).length, 86);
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
    assert.equal(copy.faqs.length, 1, `${locale} needs one FAQ`);
    assert.deepEqual(Object.keys(copy.ui).sort(), uiKeys, `${locale} UI keys differ from English`);
    assert.ok(copy.ui.fullscreen, `${locale} lacks a full-screen label`);
    assert.equal('passPhone' in copy.ui, false, `${locale} retains a split handoff fragment`);
    for (const key of ['tapToReveal', 'hideAndPass', 'revealRoles', 'undercover', 'pairPackError']) {
      assert.ok(copy.ui[key]?.trim(), `${locale} lacks ui.${key}`);
      if (locale !== 'en') {
        assert.notEqual(copy.ui[key], english.ui[key], `${locale} leaves ui.${key} in English`);
      }
      assert.doesNotMatch(copy.ui[key], /^[.,:;|]/, `${locale} ui.${key} begins with stray punctuation`);
    }
    assert.equal(copy.wordPairs.length, 4, `${locale} needs four word pairs`);
    for (const [index, pair] of copy.wordPairs.entries()) {
      assert.equal(pair.length, 2, `${locale} pair ${index + 1} must have two words`);
      assert.ok(
        pair.every((word: unknown) => typeof word === 'string' && word.trim() && word.length <= 48),
        `${locale} pair ${index + 1} has an empty or oversized word`,
      );
      assert.notEqual(
        pair[0].normalize('NFKC').trim().toLowerCase(),
        pair[1].normalize('NFKC').trim().toLowerCase(),
        `${locale} pair ${index + 1} contains duplicate words`,
      );
    }
    assert.ok(!JSON.stringify(copy).includes('TODO'), `${locale} contains placeholder copy`);
    assert.doesNotMatch(
      JSON.stringify(copy).replace(copy.title, ''),
      /\|/,
      `${locale} contains a stray separator`,
    );
    if (locale !== 'en') {
      assert.notEqual(copy.name, english.name, `${locale} uses the English game name`);
      assert.notEqual(copy.summary, english.summary, `${locale} uses the English summary`);
      assert.notDeepEqual(
        copy.wordPairs,
        english.wordPairs,
        `${locale} uses the English word-pair pack`,
      );
    }
  }
});
