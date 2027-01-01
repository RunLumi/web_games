import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { capitals, isRightToLeft, lettersOf } from '../src/apps/word-search/letters.ts';
import {
  dailyPuzzleOf,
  isDamagedLink,
  OWN_PREFIX,
  ownFragment,
  readOwn,
  soloRules,
} from '../src/apps/word-search/puzzle.ts';
import {
  allSteps,
  cellsAlong,
  createOwn,
  createPuzzle,
  find,
  hintFor,
  isSolved,
  kindCount,
  kindOf,
  levelOf,
  MIXED,
  noMarks,
  packMarks,
  placesOf,
  readPack,
  shapes,
  THEMES,
  themeOf,
  unpackMarks,
  wordAt,
  WordError,
  type Puzzle,
  type WordPack,
} from '../src/apps/word-search/rules.ts';
import { unwantedAt } from '../src/apps/word-search/unwanted.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import { requiredGameLocaleIds } from '../src/lib/model.ts';

const folder = 'src/apps/word-search/words';
const packOf = (id: string): WordPack => JSON.parse(readFileSync(`${folder}/${id}.json`, 'utf8'));
const english = readPack(packOf('en'), 'en');
const rowsOf = ({ size, cells }: Puzzle) =>
  Array.from({ length: size }, (_, row) => cells.slice(row * size, (row + 1) * size).join(''));

test('a word is split into the squares that a reader of its language expects', () => {
  const split = (word: string, lang: string) => lettersOf(capitals(word, lang)).join('|');
  assert.equal(split('ice cream', 'en'), 'I|C|E|C|R|E|A|M');
  assert.equal(split('Straße', 'de'), 'S|T|R|A|S|S|E');
  assert.equal(split('istanbul ılık', 'tr'), 'İ|S|T|A|N|B|U|L|I|L|I|K');
  assert.equal(split('ήλιος', 'el'), 'Η|Λ|Ι|Ο|Σ');
  assert.equal(split('oʻrik', 'uz'), 'Oʻ|R|I|K');
  assert.equal(split("o'rik", 'uz'), 'Oʼ|R|I|K');
  assert.equal(split('և', 'hy'), 'Ե|Վ');
  assert.equal(split('ვაშლი', 'ka'), 'ვ|ა|შ|ლ|ი');
  assert.equal(split('क्षत्रिय', 'hi'), 'क्ष|त्रि|य');
  assert.equal(split('বিড়াল', 'bn'), 'বি|ড়া|ল');
  assert.equal(split('น้ำ', 'th'), 'น้ำ');
  assert.equal(split('ខ្មែរ', 'km'), 'ខ្មែ|រ');
  assert.equal(split('ကြောင်', 'my'), 'ကြော|င်');
  assert.equal(split('تفاحة', 'ar'), 'ت|ف|ا|ح|ة');
  assert.equal(split('사과', 'ko'), '사|과');
  // Older Malayalam keyboards write one letter as three signs.
  assert.equal(split('അവന്\u200Dറെ', 'ml'), split('അവൻറെ', 'ml'));
  // The list in a link has capitals already, whatever language the page is in.
  assert.equal(capitals('İSTANBUL', 'en'), 'İSTANBUL');
  assert.equal(isRightToLeft('تفاحة'), true);
  assert.equal(isRightToLeft('ПОЕЗД'), false);
});

test('every language has eight themes, and every choice gives a full and fair board', () => {
  const files = readdirSync(folder).map((file) => file.replace('.json', ''));
  assert.deepEqual(files.toSorted(), [...requiredGameLocaleIds].toSorted());
  for (const id of files) {
    const pack = packOf(id);
    assert.equal(pack.themes.length, THEMES, id);
    assert.equal(new Set(pack.themes.map(({ label }) => label)).size, THEMES, id);
    const words = readPack(pack, id);
    const all = words.themes.flat().map(({ letters }) => letters.join(' '));
    assert.equal(new Set(all).size, all.length, `${id} repeats a word`);
    for (const { text, letters } of words.themes.flat()) {
      assert.ok(letters.length >= 2 && letters.length <= 12, `${id}: ${text}`);
      assert.equal(letters.join(''), text.replace(/[’‘]/gu, 'ʼ'), `${id}: ${text} has other signs`);
    }
    for (let kind = 0; kind < kindCount; kind++) {
      const puzzle = createPuzzle(words, kind, kind + 1);
      const { size, count, steps } = shapes[levelOf(kind)];
      assert.equal(puzzle.cells.length, size * size);
      assert.equal(puzzle.entries.length, count, `${id} ${kind}`);
      for (const { text, letters, line } of puzzle.entries) {
        const cells = cellsAlong(size, line)!;
        assert.deepEqual(
          cells.map((cell) => puzzle.cells[cell]),
          letters,
        );
        const step = cells[1] - cells[0];
        assert.ok(steps.some(([down, along]) => down * size + along === step));
        const isSame = letters.join() === [...letters].reverse().join();
        assert.equal(placesOf(size, puzzle.cells, letters).length, isSame ? 2 : 1, `${id} ${text}`);
      }
    }
  }
});

test('a seed gives the same board for ever', () => {
  const fixture = JSON.parse(readFileSync('tests/fixtures/word-search.json', 'utf8'));
  for (const { id, kind, seed, rows, words } of fixture) {
    const puzzle = createPuzzle(readPack(packOf(id), id), kind, seed);
    assert.deepEqual(rowsOf(puzzle), rows, `${id} ${kind} ${seed}`);
    assert.deepEqual(
      puzzle.entries.map(({ text }) => text),
      words,
    );
  }
});

test('words run in every direction that the level allows', () => {
  for (const [level, { size, steps }] of shapes.entries()) {
    const met = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      for (const { line } of createPuzzle(english, kindOf(MIXED, level), seed).entries) {
        const [first, second] = cellsAlong(size, line)!;
        met.add(second - first);
      }
    }
    assert.deepEqual(
      [...met].toSorted((one, other) => one - other),
      steps.map(([down, along]) => down * size + along).toSorted((one, other) => one - other),
    );
  }
  assert.equal(new Set(allSteps.map(String)).size, 8);
});

test('a line finds its word from either end, once, and nothing else does', () => {
  const puzzle = createPuzzle(english, kindOf(0, 2), 7);
  const [from, to] = puzzle.entries[3].line;
  assert.equal(wordAt(puzzle, [to, from]), 3);
  const marks = find(puzzle, noMarks(), [to, from])!;
  assert.equal(marks.length, 1);
  assert.equal(find(puzzle, marks, [from, to]), null);
  assert.equal(wordAt(puzzle, [from, from]), -1);
  for (const line of [
    [0, 2 * 12 + 1],
    [-1, 5],
    [0, 999],
    [0.5, 3],
  ] as const) {
    assert.equal(cellsAlong(12, line), null, String(line));
    assert.equal(wordAt(puzzle, line), -1);
  }
});

test('hints lead to the end, and stored marks come back only when they are true', () => {
  const puzzle = createPuzzle(english, kindOf(MIXED, 1), 3);
  const rules = soloRules(english, 'en');
  let marks = noMarks();
  for (let hint = hintFor(puzzle, marks); hint; hint = hintFor(puzzle, marks)) {
    marks = rules.applyHint(marks, hint);
    assert.deepEqual(unpackMarks(puzzle, packMarks(marks)), marks);
  }
  assert.ok(isSolved(puzzle, marks));
  assert.ok(packMarks(marks).length < 1_000);
  const one = packMarks(marks.slice(0, 1));
  for (const text of ['x', '0', '0.1.2', `${one}-${one}`, `${one}-`, '99.0.5', '0.1.2.3']) {
    assert.equal(unpackMarks(puzzle, text), null, text);
  }
  assert.deepEqual(unpackMarks(puzzle, ''), []);
  assert.equal(rules.storageKey, 'lumi.webgames.word-search.v1.en');
});

test('the daily puzzle changes its theme every day and is large at the weekend', () => {
  const friday = Date.UTC(2027, 0, 1) / 86_400_000;
  const week = Array.from({ length: 9 }, (_, index) => dailyPuzzleOf(friday + index));
  assert.deepEqual(
    week.slice(0, 7).map(({ kind }) => levelOf(kind)),
    [1, 2, 2, 1, 1, 1, 1],
  );
  assert.equal(new Set(week.map(({ kind }) => themeOf(kind))).size, THEMES + 1);
  assert.equal(new Set(week.map(({ seed }) => seed)).size, 9);
});

test('own words make a board that grows with them', () => {
  const small = createOwn(['sun', ' Ice cream ', 'sun', ''], 0, 1, 'en', english.bag);
  assert.deepEqual(
    small.entries.map(({ text }) => text),
    ['SUN', 'ICE CREAM'],
  );
  assert.equal(small.size, 8);
  const long = createOwn(['extraordinarily', 'cat'], 0, 1, 'en', english.bag);
  assert.equal(long.size, 15);
  const many = (length: number) =>
    Array.from({ length: 20 }, (_, word) =>
      Array.from(
        { length },
        (_, at) => 'etaoinshrdlucmfwyp'[(word * 7 + at * ((word % 5) + 1) * 3) % 18],
      ).join(''),
    );
  assert.ok(createOwn(many(9), 1, 1, 'en').size > 10);
  // Twenty of the longest words do not fit on any board, and that is known at once.
  const start = performance.now();
  assert.throws(() => createOwn(many(15), 0, 1, 'en'), WordError);
  assert.ok(performance.now() - start < 2_000);
  // One word inside another is allowed here: both are found.
  const nested = createOwn(['sun', 'sunday'], 2, 5, 'en', english.bag);
  for (const [index, { line }] of nested.entries.entries()) assert.equal(wordAt(nested, line), index);
  // Forty-five signs, but ten letters.
  assert.ok(createOwn(['स्त्रियों'.repeat(5), 'नदी'], 0, 1, 'hi'));
  // Words of another script than the page's are hidden among their own letters.
  const russian = createOwn(['поезд', 'машина'], 0, 1, 'en', english.bag);
  assert.ok(russian.cells.every((letter) => /\p{Script=Cyrillic}/u.test(letter)));
});

test('two words that are each other backwards can both be found, and stay found', () => {
  for (const texts of [
    ['was', 'saw'],
    ['rat', 'tar', 'art'],
  ]) {
    for (let seed = 1; seed <= 20; seed++) {
      const puzzle = createOwn(texts, seed % 3, seed, 'en', english.bag);
      let marks = noMarks();
      for (const { line } of puzzle.entries) marks = find(puzzle, marks, line)!;
      assert.ok(isSolved(puzzle, marks), String(seed));
      assert.deepEqual(unpackMarks(puzzle, packMarks(marks)), marks);
    }
  }
});

test('short words with few letters make a board at once', () => {
  const korean = readPack(packOf('ko'), 'ko');
  for (const [texts, bag] of [
    [['민준', '서준'], korean.bag],
    [['да', 'ад'], english.bag],
    [['on', 'to'], []],
    [['no', 'oo'], []],
    [['aa', 'aaa'], []],
  ] as const) {
    for (const level of [0, 1, 2]) {
      const start = performance.now();
      const puzzle = createOwn(texts, level, 1, 'en', bag);
      assert.ok(performance.now() - start < 1_500, texts.join());
      for (const [word, { line }] of puzzle.entries.entries()) {
        assert.equal(wordAt(puzzle, line, []), word);
      }
    }
  }
});

test('own words that cannot be used are refused with a reason', () => {
  const reasonOf = (texts: string[]) => {
    try {
      createOwn(texts, 0, 1, 'en');
    } catch (error) {
      assert.ok(error instanceof WordError);
      return error.problem;
    }
    return null;
  };
  assert.equal(reasonOf(['cat'])?.reason, 'few');
  assert.equal(reasonOf(['cat', 'Cat'])?.reason, 'few');
  assert.deepEqual(reasonOf(['cat', '!!!']), { reason: 'length', text: '!!!' });
  assert.equal(reasonOf(['cat', 'x'])?.reason, 'length');
  assert.equal(reasonOf(['cat', 'x'.repeat(16)])?.reason, 'length');
  assert.equal(reasonOf(Array.from({ length: 21 }, (_, index) => `word${index}`))?.reason, 'many');
});

test('a link brings back the same own puzzle, and a changed one is refused', () => {
  for (const [texts, lang] of [
    [['sun', 'ice cream', 'beach'], 'en'],
    [['ışık', 'iğne'], 'tr'],
    [['तितली', 'क्षत्रिय', 'बारिश'], 'hi'],
    [['تفاحة', 'برتقال'], 'ar'],
    [["bo'ri", 'oʻrik'], 'uz'],
  ] as const) {
    const own = { title: 'Ä 1', puzzle: createOwn(texts, 2, 9, lang) };
    assert.deepEqual(readOwn(ownFragment(own)), own, lang);
  }
  const { puzzle } = { puzzle: createOwn(['sun', 'moon'], 0, 2, 'en') };
  const words = puzzle.entries.map(({ text, line }) => [text, ...line]);
  const board = puzzle.cells.join(' ');
  const link = (...value: unknown[]) => OWN_PREFIX + encodeLinkState(value);
  assert.ok(readOwn(link('', 8, board, words)));
  for (const fine of [link('', 8, board, words), '#daily', '', '#game']) {
    assert.equal(isDamagedLink(fine), false);
  }
  for (const bad of [
    '#o=',
    '#o=v1.abc',
    '#w=v1.abc',
    link('', 8, board),
    link('x'.repeat(61), 8, board, words),
    link(1, 8, board, words),
    link('', 9, board, words),
    link('', 4_000, board, words),
    link('', 8, board.replace('S', '<'), words),
    link('', 8, board.replace('S', 'SS'), words),
    link('', 8, board.replace(/^\S+/u, 'A,B'), words),
    link('', 8, board, words.slice(1)),
    link('', 8, board, [words[0], words[0]]),
    link('', 8, board, [['SUN', 0, 99], words[1]]),
    link('', 8, board, [['LION', 0, 3], words[1]]),
    link('', 8, board, [null, 5]),
  ]) {
    assert.equal(readOwn(bad), null, bad.slice(0, 40));
    assert.equal(isDamagedLink(bad), true);
  }
});

test('the longest own puzzle still fits into a link', () => {
  const marks = ['क्ष्मि', 'स्त्री', 'द्ध्वा', 'ज्ज्वे', 'त्स्ना'];
  const texts = Array.from({ length: 20 }, (_, word) =>
    Array.from({ length: 6 }, (_, at) => marks[(word * (at + 1) + at + (word >> at)) % 5]).join(''),
  );
  const puzzle = createOwn([...new Set(texts)], 2, 1, 'hi');
  const link = ownFragment({ title: 'क'.repeat(60), puzzle });
  assert.ok(link.length < 12_000, String(link.length));
});

test('rude words do not stay among the letters that are filled in', () => {
  const hidden = [...'XTIHSXXX', ...'X'.repeat(56)].reverse();
  assert.equal(unwantedAt(8, hidden).length, 1);
  for (let seed = 1; seed <= 150; seed++) {
    const { size, cells, entries } = createPuzzle(english, kindOf(MIXED, 2), seed);
    // "Grape" has one inside, and stays.
    const list = entries.map(({ letters }) => letters.join('')).join(' ');
    for (const line of unwantedAt(size, cells)) {
      const read = cellsAlong(size, line)!.map((cell) => cells[cell]);
      assert.ok(list.includes(read.join('')) || list.includes(read.toReversed().join('')), String(seed));
    }
  }
});
