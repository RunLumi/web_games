import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { localeIds } from '../src/lib/i18n/locales.ts';
import {
  createDeal,
  getPlayerCard,
  imposterModes,
  MAX_PLAYERS,
  MIN_PLAYERS,
  recordPlayedPair,
  revealDeal,
} from '../src/apps/secret-word-party/rules.ts';

const pairs = [
  ['cat', 'dog'],
  ['tea', 'coffee'],
  ['bus', 'train'],
  ['moon', 'sun'],
] as const;
/** Large languages whose packs must last a whole evening without a repeated pair. */
const fullPackLocales = [
  'ar',
  'arz',
  'bg',
  'bn',
  'cs',
  'da',
  'de',
  'el',
  'en',
  'es-419',
  'es-es',
  'fa',
  'fi',
  'fil',
  'fr',
  'gu',
  'he',
  'hi',
  'hr',
  'hu',
  'id',
  'it',
  'ja',
  'ko',
  'mr',
  'ms',
  'nb',
  'nl',
  'pa',
  'pl',
  'pt-br',
  'pt-pt',
  'ro',
  'ru',
  'sk',
  'sv',
  'sw',
  'ta',
  'te',
  'th',
  'tr',
  'uk',
  'ur',
  'vi',
  'yue',
  'zh-hans',
  'zh-hant',
];
const EXTRA_PAIR_COUNT = 20;
const localeDir = new URL('../src/apps/secret-word-party/locales/', import.meta.url);
const wordPackDir = new URL('../src/apps/secret-word-party/word-packs/', import.meta.url);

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
  assert.equal(cards[deal.undercoverPlayer].word, pairs[deal.pairIndex][deal.swapWords ? 0 : 1]);
});

test('knowing a word pair does not tell a player who is undercover', () => {
  const rounds = 4_000;
  const undercoverWords = new Map<string, number>();
  for (let round = 0; round < rounds; round++) {
    const deal = createDeal(Math.imul(round, 0x9e3779b1) >>> 0, 5, pairs.length);
    const { word } = revealDeal(deal, pairs)[deal.undercoverPlayer];
    undercoverWords.set(word, (undercoverWords.get(word) ?? 0) + 1);
  }
  const expected = rounds / (pairs.length * 2);
  for (const word of pairs.flat()) {
    const count = undercoverWords.get(word) ?? 0;
    assert.ok(Math.abs(count - expected) < expected * 0.25, `${word} was undercover ${count} times`);
  }
});

test('every pair is played once before any pair returns, and none is played twice in a row', () => {
  for (const pairCount of [2, 4, 24]) {
    let played: readonly number[] = [];
    let previous = -1;
    for (let cycle = 0; cycle < 3; cycle++) {
      const seen = new Set<number>(cycle === 0 ? [] : [previous]);
      const rounds = cycle === 0 ? pairCount : pairCount - 1;
      for (let round = 0; round < rounds; round++) {
        const seed = Math.imul(cycle * 100 + round + 1, 0x9e3779b1) >>> 0;
        const { pairIndex } = createDeal(seed, 4, pairCount, played);
        assert.equal(seen.has(pairIndex), false, `pair ${pairIndex} of ${pairCount} came back early`);
        seen.add(pairIndex);
        played = recordPlayedPair(played, pairIndex, pairCount);
        previous = pairIndex;
      }
      assert.equal(seen.size, pairCount);
    }
  }
  assert.equal(createDeal(7, 4, 1, [0]).pairIndex, 0);
});

test('the imposter gets a similar word, a hint or no word, and nobody else is affected', () => {
  for (let seed = 0; seed < 200; seed++) {
    const similar = revealDeal(createDeal(seed, MAX_PLAYERS, pairs.length), pairs);
    for (const mode of imposterModes) {
      const deal = createDeal(seed, MAX_PLAYERS, pairs.length, [], mode);
      const cards = revealDeal(deal, pairs);
      assert.equal(cards.length, 12);
      const [imposter] = cards.filter((card) => card.role === 'undercover');
      const others = cards.filter((card) => card.role === 'player');
      assert.equal(others.length, 11);
      assert.deepEqual(
        others,
        similar.filter((card) => card.role === 'player'),
      );
      assert.equal(imposter.word === '', mode === 'none');
      assert.notEqual(imposter.word, others[0].word);
    }
  }
  assert.throws(() => createDeal(1, 4, 1, [], 'all' as never), RangeError);
  const deal = createDeal(1, 4, pairs.length);
  assert.throws(() => revealDeal({ ...deal, imposterMode: 'all' as never }, pairs), RangeError);
});

test('every locale explains the three rounds and names the same player limit', () => {
  const digits = '0٠۰०০੦૦୦௦౦೦൦๐໐၀០';
  const english = copyFor('en');
  for (const locale of localeIds) {
    const { ui, faqs, steps, description } = copyFor(locale);
    const labels = [ui.modeSimilar, ui.modeHint, ui.modeNone];
    assert.equal(new Set(labels).size, 3, `${locale} has two equal round labels`);
    for (const label of [...labels, ui.imposter]) {
      assert.ok(label.trim() && [...label].length <= 24, `${locale} label is empty or long: ${label}`);
    }
    assert.ok(ui.youAreImposter.trim(), `${locale} does not tell the imposter`);
    assert.equal(faqs[1].q, ui.imposterSees, `${locale} asks two different questions`);
    if (locale !== 'en') {
      for (const key of ['imposterSees', 'modeSimilar', 'modeNone', 'youAreImposter']) {
        assert.notEqual(ui[key], english.ui[key], `${locale} leaves ui.${key} in English`);
      }
      assert.notEqual(faqs[1].a, english.faqs[1].a, `${locale} leaves the answer in English`);
    }
    const toAscii = (text: string) =>
      text.replace(/\p{Nd}/gu, (digit) => {
        const zero = [...digits].find((z) => {
          const offset = digit.codePointAt(0)! - z.codePointAt(0)!;
          return offset >= 0 && offset <= 9;
        });
        assert.ok(zero, `${locale} uses an unknown digit ${digit}`);
        return String(digit.codePointAt(0)! - zero.codePointAt(0)!);
      });
    for (const text of [steps[0], ui.stepStart]) {
      assert.match(toAscii(text), /3\D+12(?!\d)/, `${locale}: ${text}`);
    }
    assert.doesNotMatch(toAscii(description), /8/, `${locale} still limits the group to eight`);
  }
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
  assert.throws(
    () => revealDeal({ ...valid, swapWords: 'yes' as unknown as boolean }, pairs),
    RangeError,
  );
});

test('secret-word party has complete copy and word pairs in every locale route', () => {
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
    assert.equal(copy.faqs.length, 2, `${locale} needs two FAQs`);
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

const MAX_TITLE_LENGTH = 65;
/** Languages whose players search for this game by the name of the odd one out (suggestions, 2026-12-23). */
const searchTerms: Record<string, RegExp> = {
  ar: /الجاسوس/,
  de: /imposter/i,
  en: /imposter/i,
  'es-419': /impostor/i,
  'es-es': /impostor/i,
  fa: /جاسوس/,
  fr: /imposteur/i,
  hi: /इम्पोस्टर/,
  id: /impostor/i,
  it: /impostore/i,
  ja: /ワードウルフ/,
  ko: /라이어 게임/,
  'pt-br': /impostor/i,
  ru: /шпион/i,
  tr: /imposter/i,
  vi: /ai là gián điệp/i,
  bn: /ইম্পোস্টার/,
  cs: /impostor/i,
  da: /imposter/i,
  he: /המתחזה/,
  hr: /impostor/i,
  hu: /imposztor/i,
  nl: /imposter/i,
  pl: /impostor/i,
  ro: /impostor/i,
  sv: /imposter/i,
  ta: /இம்போஸ்டர்/,
  te: /ఇంపోస్టర్/,
  uk: /шпигун/i,
  ur: /امپوسٹر/,
  mr: /इम्पोस्टर/,
  'zh-hans': /谁是卧底/,
  'zh-hant': /誰是臥底/,
};
/** "No." translated as the abbreviation of "number", which once opened the answer in 19 languages. */
const NUMBER_INSTEAD_OF_NO =
  /^(?:ቁጥር|Zenbakia|شماره|Uimh|નંબર|№|бр\.|നമ്പർ|क्र\.|နံပါတ်|नम्बर|ਨੰਬਰ|شمیره|నం\.|نمبر|নং|Nr\.)/u;
const ENGLISH_NO_LOCALES = ['ca', 'en', 'es-419', 'es-es', 'it', 'pcm'];

test('every page title is a short name, not the whole summary', () => {
  for (const locale of localeIds) {
    const { title, summary, name } = copyFor(locale);
    assert.ok([...title].length <= MAX_TITLE_LENGTH, `${locale} title is too long: ${title}`);
    assert.ok(!title.includes(summary), `${locale} repeats the summary in its title`);
    assert.ok(title.startsWith(`${name} | `), `${locale} title does not start with the game name`);
  }
});

test('titles and descriptions use the words players search for', () => {
  for (const [locale, term] of Object.entries(searchTerms)) {
    const copy = copyFor(locale);
    assert.match(copy.title, term, `${locale} title`);
    assert.match(copy.description, term, `${locale} description`);
  }
});

test('the separate-phones answer says no, not "number"', () => {
  for (const locale of localeIds) {
    const copy = copyFor(locale);
    const answer = copy.faqs[0].a;
    assert.doesNotMatch(answer, NUMBER_INSTEAD_OF_NO, `${locale}: ${answer}`);
    if (!ENGLISH_NO_LOCALES.includes(locale)) {
      assert.doesNotMatch(answer, /^No\./, `${locale} leaves "No." in English`);
    }
    assert.equal(copy.ui.faqAnswer, answer, `${locale} shows two different answers`);
    assert.equal(copy.ui.summary, copy.summary, `${locale} shows two different summaries`);
    assert.equal(copy.ui.gameName, copy.name, `${locale} shows two different game names`);
  }
});

test('large languages have 20 more playable pairs, and no word is in two pairs', () => {
  assert.deepEqual(
    readdirSync(wordPackDir).sort(),
    fullPackLocales.map((locale) => `${locale}.json`).sort(),
  );
  const normalize = (word: string) => word.normalize('NFKC').trim().toLowerCase();
  const readPack = (locale: string) =>
    JSON.parse(readFileSync(new URL(`${locale}.json`, wordPackDir), 'utf8')) as [string, string][];
  const english = readPack('en');
  for (const locale of localeIds) {
    const extra = fullPackLocales.includes(locale) ? readPack(locale) : [];
    if (fullPackLocales.includes(locale)) {
      assert.equal(extra.length, EXTRA_PAIR_COUNT, `${locale} extra pair count`);
    }
    const allPairs = [...copyFor(locale).wordPairs, ...extra];
    const words = allPairs.flat().map(normalize);
    assert.equal(words.length, allPairs.length * 2, `${locale} has a pair without two words`);
    assert.equal(new Set(words).size, words.length, `${locale} uses a word in more than one pair`);
    for (let pairIndex = 0; pairIndex < allPairs.length; pairIndex++) {
      const deal = { ...createDeal(1, 3, allPairs.length), pairIndex };
      assert.equal(revealDeal(deal, allPairs).length, 3, `${locale} pair ${pairIndex + 1}`);
    }
    if (locale !== 'en') {
      // Loanwords such as Indonesian "pizza / burger" may match English, a whole pack may not.
      const sameAsEnglish = extra.filter((pair, index) => pair.join() === english[index].join());
      assert.ok(sameAsEnglish.length <= 1, `${locale} leaves pairs in English: ${sameAsEnglish}`);
    }
  }
});
