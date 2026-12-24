import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import wordBankJson from '../src/apps/vietnamese-daily-word-guess/content/word-bank.json' with { type: 'json' };
import { applyAnswerReview, buildWordBank } from '../scripts/build-vietnamese-word-bank.mjs';
import { localeIds } from '../src/lib/i18n/locales.ts';
import {
  createDailyGame,
  MAX_GUESSES,
  normalizeGuess,
  restoreDailyGame,
  scoreGuess,
  serializeDailyGame,
  splitGraphemes,
  submitGuess,
  visibleGameState,
  type WordBank,
} from '../src/apps/vietnamese-daily-word-guess/rules.ts';

const localeDir = new URL('../src/apps/vietnamese-daily-word-guess/locales/', import.meta.url);
const contentDir = new URL('../src/apps/vietnamese-daily-word-guess/content/', import.meta.url);
const sourceDir = new URL('../src/apps/vietnamese-daily-word-guess/content/source/', import.meta.url);
const wordBank = wordBankJson as WordBank;

function copyFor(locale: string) {
  return JSON.parse(readFileSync(new URL(`${locale}.json`, localeDir), 'utf8'));
}

test('Vietnamese grapheme counting accepts decomposed tone marks as one tile', () => {
  const composed = 'thường';
  const decomposed = composed.normalize('NFD');
  assert.equal(splitGraphemes(composed).length, 6);
  assert.equal(splitGraphemes(decomposed).length, 6);
  assert.equal(normalizeGuess(decomposed.toLocaleUpperCase('vi-VN')), composed);
  assert.equal(splitGraphemes('có khoảng').length, 9);
});

test('duplicate-letter scoring uses each answer letter at most once', () => {
  assert.deepEqual(scoreGuess('aabccd', 'bbaaaa'), [
    'present',
    'absent',
    'present',
    'present',
    'absent',
    'absent',
  ]);
  assert.deepEqual(scoreGuess('thường', 'thường'), Array(6).fill('correct'));
});

test('UTC daily words are deterministic, cycle by day, and validate calendar dates', () => {
  const today = createDailyGame('2026-12-21', wordBank);
  assert.deepEqual(createDailyGame('2026-12-21', wordBank), today);
  assert.notEqual(createDailyGame('2026-12-22', wordBank).answer, today.answer);
  assert.throws(() => createDailyGame('2026-02-30', wordBank), RangeError);
  assert.throws(() => createDailyGame('2026-2-3', wordBank), RangeError);
});

test('active state hides the answer and terminal states reveal it', () => {
  const game = createDailyGame('2026-12-21', wordBank);
  assert.equal('answer' in visibleGameState(game), false);
  const won = submitGuess(game, game.answer, wordBank);
  assert.equal(typeof won, 'object');
  if (typeof won === 'string') return;
  assert.equal(won.status, 'won');
  assert.equal(visibleGameState(won).answer, game.answer);
});

test('guess validation handles unlisted, duplicate, finished and six-miss rounds', () => {
  const game = createDailyGame('2026-12-21', wordBank);
  assert.equal(submitGuess(game, 'x'.repeat(6), wordBank), 'word-not-listed');
  assert.equal(submitGuess(game, 'có nhà', wordBank), 'invalid-word');
  const miss = wordBank.guesses.find((word) => word !== game.answer)!;
  const first = submitGuess(game, miss, wordBank);
  assert.equal(typeof first, 'object');
  if (typeof first === 'string') return;
  assert.equal(submitGuess(first, miss, wordBank), 'duplicate-guess');

  const wrongWords = wordBank.guesses.filter((word) => word !== game.answer).slice(0, MAX_GUESSES);
  let lost = game;
  for (const word of wrongWords) {
    const next = submitGuess(lost, word, wordBank);
    assert.equal(typeof next, 'object');
    if (typeof next === 'string') return;
    lost = next;
  }
  assert.equal(lost.status, 'lost');
  assert.equal(submitGuess(lost, game.answer, wordBank), 'game-finished');
});

test('answer review ledger covers each candidate and rejected words stay out of future builds', () => {
  const reviewCsv = readFileSync(new URL('answer-review.csv', contentDir), 'utf8');
  assert.equal(reviewCsv.trim().split(/\r?\n/u).length, wordBank.answers.length + 1);
  const [reviewedWord] = wordBank.answers;
  const rejectedCsv = reviewCsv.replace(
    `${reviewedWord},pending,`,
    `${reviewedWord},rejected,rare or unfair`,
  );
  const revisedAnswers = applyAnswerReview(wordBank.answers, rejectedCsv);
  assert.equal(revisedAnswers.length, wordBank.answers.length - 1);
  assert.equal(revisedAnswers.includes(reviewedWord), false);
  assert.throws(
    () => applyAnswerReview(wordBank.answers, reviewCsv.replace(`${reviewedWord},pending,`, '')),
    /each answer candidate exactly once/,
  );
  assert.throws(
    () =>
      applyAnswerReview(
        wordBank.answers,
        reviewCsv.replace(`${reviewedWord},pending,`, `${reviewedWord},rejected,`),
      ),
    /needs a rejection reason/,
  );
});

test('local save replays only the current UTC day and discards corrupt or stale data', () => {
  const dateKey = '2026-12-21';
  const game = createDailyGame(dateKey, wordBank);
  const miss = wordBank.guesses.find((word) => word !== game.answer)!;
  const moved = submitGuess(game, miss, wordBank);
  assert.equal(typeof moved, 'object');
  if (typeof moved === 'string') return;
  const serialized = serializeDailyGame(moved);
  assert.equal(serialized.includes(game.answer), false);
  assert.deepEqual(restoreDailyGame(dateKey, wordBank, serialized), moved);
  assert.deepEqual(restoreDailyGame('2026-12-22', wordBank, serialized).guesses, []);
  assert.deepEqual(restoreDailyGame(dateKey, wordBank, '{bad json').guesses, []);
  assert.deepEqual(
    restoreDailyGame(dateKey, wordBank, JSON.stringify({ version: 1, dateKey, guesses: ['invalid'] }))
      .guesses,
    [],
  );
});

test('the GPL-2.0 word bank is reproducible from the pinned, checksummed source files', () => {
  const answerSource = readFileSync(new URL('Viet39K.txt', sourceDir));
  const guessSource = readFileSync(new URL('Viet74K.txt', sourceDir));
  const license = readFileSync(new URL('LICENSE-GPL-2.0.txt', sourceDir));
  const sourceHash = (content: Buffer) =>
    createHash('sha256').update(content.toString('utf8').replace(/\r\n/gu, '\n')).digest('hex');
  assert.equal(
    sourceHash(answerSource),
    '5c139a85964bf8980c6659418007e2ba5e3e5cc0098fe16c08f1bf5a6dd91ec5',
  );
  assert.equal(
    sourceHash(guessSource),
    '48970e124c3fa451c404a88167a270369547e9f6132f8f24b3af8b1bcac2901d',
  );
  assert.equal(sourceHash(license), 'db296f2f7f35bca3a174efb0eb392b3b17bd94b341851429a3dff411b1c2fc73');
  assert.match(license.toString('utf8'), /GNU GENERAL PUBLIC LICENSE/i);
  assert.deepEqual(
    buildWordBank(new URL('Viet39K.txt', sourceDir), new URL('Viet74K.txt', sourceDir)),
    wordBank,
  );
  assert.equal(wordBank.license, 'GPL-2.0');
  assert.equal(wordBank.answers.length, 87);
  assert.equal(wordBank.guesses.length, 332);
  assert.ok(wordBank.answers.every((answer) => wordBank.guesses.includes(answer)));
});

test('all locales have complete game copy, key parity and no English game-name fallbacks', () => {
  const english = copyFor('en');
  const uiKeys = Object.keys(english.ui).sort();
  assert.equal(readdirSync(localeDir).filter((file) => file.endsWith('.json')).length, localeIds.length);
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
    assert.equal(copy.faqs.length, 1, `${locale} needs one concise FAQ`);
    assert.deepEqual(Object.keys(copy.ui).sort(), uiKeys, `${locale} UI keys differ from English`);
    assert.ok(copy.ui.fullscreen, `${locale} lacks a full-screen label`);
    assert.ok(copy.ui.returnTomorrow, `${locale} lacks the next-day label`);
    assert.ok(copy.ui.sourceNotice.includes('GPL-2.0'), `${locale} lacks the data license label`);
    assert.ok(!JSON.stringify(copy).includes('__G093X'), `${locale} has a translation marker`);
    assert.ok(!JSON.stringify(copy).includes('non défini'), `${locale} has an undefined translation`);
    if (locale !== 'en') {
      assert.notEqual(copy.name, english.name, `${locale} uses the English game name`);
      assert.notEqual(copy.summary, english.summary, `${locale} uses the English summary`);
      for (const key of [
        'enterGuess',
        'submitGuess',
        'tryAnother',
        'correct',
        'present',
        'absent',
        'guessesLeft',
        'won',
        'lost',
        'returnTomorrow',
      ]) {
        assert.notEqual(copy.ui[key], english.ui[key], `${locale} leaves ui.${key} in English`);
      }
    }
  }
});
