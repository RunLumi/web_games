import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { pictures } from '../src/apps/crossword-maker/pictures.ts';
import { readPuzzle, WORD_PREFIX, wordFragment } from '../src/apps/word-guess-maker/link.ts';
import {
  dailyWord,
  marksGrid,
  MAX_DAILY_LETTERS,
  MAX_TRIES,
  readWord,
  replay,
  scoreGuess,
  triedLetters,
} from '../src/apps/word-guess-maker/rules.ts';
import { emptySave, guessesAt, keepRound, readSave } from '../src/apps/word-guess-maker/saves.ts';
import { dailyStatus, dailyKey } from '../src/lib/game/daily-status.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import { requiredGameLocaleIds } from '../src/lib/model.ts';

const marks = (answer: string, guess: string) => scoreGuess([...answer], [...guess]).join(' ');

test('a letter is marked as often as it is in the word, right squares first', () => {
  assert.equal(marks('PLANET', 'PALACE'), 'correct present present absent absent present');
  assert.equal(marks('ABB', 'BBB'), 'absent correct correct');
  assert.equal(marks('AAB', 'BAA'), 'present correct present');
  assert.throws(() => marks('AB', 'ABC'), RangeError);
});

test('words fill squares by the rules of their language', () => {
  assert.deepEqual(readWord('planet', 'en')?.letters, [...'PLANET']);
  assert.equal(readWord('ice cream', 'en')?.letters.length, 8);
  assert.equal(readWord('istanbul', 'tr')?.letters[0], 'İ');
  assert.equal(readWord('नमस्ते', 'hi')?.letters.length, 3);
  for (const bad of ['a', 'a'.repeat(13), '!?', '', 'ab\u202Ecd', 7]) {
    assert.equal(readWord(bad, 'en'), null, String(bad));
  }
});

test('a round ends when the word is found or after six tries, and drops what does not fit', () => {
  const secret = readWord('cat', 'en')!;
  const won = replay(secret, ['dog', 'toolong', 'cat', 'cow'], 'en');
  assert.equal(won.status, 'won');
  assert.deepEqual(won.guesses, ['dog', 'cat']);
  const lost = replay(secret, Array(9).fill('dog'), 'en');
  assert.equal(lost.status, 'lost');
  assert.equal(lost.rows.length, MAX_TRIES);
  assert.equal(marksGrid(won.rows), '\u2066⬛⬛⬛\u2069\n\u2066🟩🟩🟩\u2069');
});

test('the best mark of each tried letter is kept', () => {
  const { rows } = replay(readWord('cat', 'en')!, ['tac', 'cot'], 'en');
  assert.deepEqual(Object.fromEntries(triedLetters(rows)), {
    T: 'correct',
    A: 'correct',
    C: 'correct',
    O: 'absent',
  });
});

test('a link gives back the word and hint, and a damaged one gives nothing', () => {
  const link = wordFragment({ lang: 'en', word: 'Planet', hint: 'It turns' });
  const puzzle = readPuzzle(link)!;
  assert.equal(puzzle.word, 'Planet');
  assert.equal(puzzle.hint, 'It turns');
  assert.equal(puzzle.lang, 'en');
  assert.equal(link.toLowerCase().includes('planet'), false);
  assert.equal(readPuzzle(wordFragment({ lang: 'zh-hans', word: '月亮', hint: '' }))?.letters.length, 2);
  for (const value of [
    ['en', 'a', ''],
    ['en', 'planet'],
    ['nope!', 'planet', ''],
    ['en', ' planet', ''],
    ['en', 'planet', 'x'.repeat(61)],
    ['en', 7, ''],
    { word: 'planet' },
  ]) {
    assert.equal(readPuzzle(WORD_PREFIX + encodeLinkState(value)), null, JSON.stringify(value));
  }
  assert.equal(readPuzzle('#w=v1.broken'), null);
  assert.equal(readPuzzle('#q=' + link.slice(3)), null);
});

test('every language has a daily word with a picture, the same for the same day', () => {
  for (const lang of requiredGameLocaleIds) {
    const words = JSON.parse(
      readFileSync(`src/apps/crossword-maker/words/${lang}.json`, 'utf8'),
    ) as string[];
    const seen = new Set<string>();
    for (let day = 20_000; day < 20_060; day += 1) {
      const word = dailyWord(words, pictures, day, lang);
      assert.ok(word.letters.length >= 2 && word.letters.length <= MAX_DAILY_LETTERS, lang);
      assert.ok(word.picture, lang);
      seen.add(word.word);
    }
    assert.ok(seen.size >= 40, `${lang} repeats too soon: ${seen.size}`);
    assert.deepEqual(dailyWord(words, pictures, 20_000, lang), dailyWord(words, pictures, 20_000, lang));
  }
});

test('stored rounds are read with care, and a solved day shows on the daily page', () => {
  assert.deepEqual(readSave('not json'), emptySave());
  assert.deepEqual(
    readSave('{"days":{"streak":"9"},"daily":{"day":1,"word":"x","guesses":[5]},"rounds":[{}]}'),
    emptySave(),
  );
  let save = keepRound(emptySave(), '#w=a', ['dog']);
  save = keepRound(save, '#w=b', ['cat']);
  save = keepRound(save, '#w=a', ['dog', 'cow']);
  assert.deepEqual(guessesAt(save, '#w=a'), ['dog', 'cow']);
  assert.equal(save.rounds.length, 2);
  save.days = { lastSolved: 20_000, streak: 3, best: 3 };
  assert.equal(dailyKey('word-guess-maker', 'de'), 'lumi.webgames.word-guess-maker.v1.de');
  assert.deepEqual(dailyStatus('word-guess-maker', JSON.stringify(save), 20_000), {
    isDone: true,
    streak: 3,
  });
  assert.deepEqual(readSave('[]'), emptySave());
  assert.deepEqual(readSave('"oops"'), emptySave());
  assert.deepEqual(
    readSave(
      JSON.stringify({
        days: { lastSolved: 20_000, streak: 5, best: 3 },
        daily: { day: 20_000, word: 'a'.repeat(73), guesses: ['cat'] },
        rounds: [
          null,
          [],
          { link: '', guesses: ['cat'] },
          { link: '#w=' + 'x'.repeat(12_001), guesses: ['cat'] },
          { link: '#w=ok', guesses: ['cat'], extra: 'drop-me' },
          { link: '#w=ok', guesses: ['dog'] },
        ],
      }),
    ),
    {
      ...emptySave(),
      rounds: [{ link: '#w=ok', guesses: ['cat'] }],
    },
  );
  const validLongLink = '#w=' + 'x'.repeat(12_000);
  assert.deepEqual(
    readSave(JSON.stringify({ rounds: [{ link: validLongLink, guesses: ['cat'] }] })).rounds,
    [{ link: validLongLink, guesses: ['cat'] }],
  );
});

test('the game has copy in every game language', () => {
  const files = readdirSync('src/apps/word-guess-maker/locales').map((name) => name.slice(0, -5));
  assert.deepEqual(files.toSorted(), [...requiredGameLocaleIds].toSorted());
});

test('letters that people leave out when typing do not count against them', () => {
  const marksOf = (word: string, guess: string, lang: string) =>
    replay(readWord(word, lang)!, [guess], lang).status;
  assert.equal(marksOf('мёд', 'мед', 'ru'), 'won');
  assert.equal(marksOf('м’яч', 'мяч', 'uk'), 'won');
  assert.equal(marksOf("ng'ombe", 'ngombe', 'sw'), 'won');
  assert.equal(marksOf("o'rik", 'orik', 'uz'), 'playing');
  assert.equal(readWord('क्षि'.repeat(12), 'hi')?.letters.length, 12);
});
