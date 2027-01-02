import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import {
  emptyDraft,
  pasteClues,
  pasteInto,
  readDraft,
  readList,
  withRoom,
} from '../src/apps/crossword-maker/draft.ts';
import { pictures } from '../src/apps/crossword-maker/pictures.ts';
import {
  dailyPuzzleOf,
  isDamagedLink,
  OWN_PREFIX,
  ownFragment,
  readOwn,
  soloRules,
} from '../src/apps/crossword-maker/puzzle.ts';
import {
  createOwn,
  createPuzzle,
  hintFor,
  isFull,
  isSolved,
  isSound,
  isTurnedFor,
  keysFor,
  kindCount,
  MAX_KEYS,
  noMarks,
  packMarks,
  readKey,
  readWords,
  shapes,
  unpackMarks,
  withLetter,
  WordError,
  type Marks,
  type Puzzle,
} from '../src/apps/crossword-maker/rules.ts';
import { squaresOf } from '../src/apps/crossword-maker/squares.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import { requiredGameLocaleIds } from '../src/lib/model.ts';

const folder = 'src/apps/crossword-maker/words';
const listOf = (id: string): string[] => JSON.parse(readFileSync(`${folder}/${id}.json`, 'utf8'));
const wordsOf = (id: string) => readWords(listOf(id), id);
const english = wordsOf('en');
const right = ({ cells }: Puzzle): Marks => cells.map((letter) => letter ?? '');
const rowsOf = ({ width, height, cells }: Puzzle) =>
  Array.from({ length: height }, (_, row) =>
    cells
      .slice(row * width, (row + 1) * width)
      .map((letter) => letter ?? '.')
      .join(' '),
  );
const pairs = (...words: string[]) => words.map((word) => ({ word, clue: `About ${word}` }));
const problemOf = (rows: { word: string; clue: string }[]) => {
  try {
    createOwn(rows, 1, 'en');
  } catch (error) {
    assert.ok(error instanceof WordError);
    return error.problem;
  }
  return null;
};

test('letters fill squares as in the crosswords of each language', () => {
  const split = (word: string, lang: string) => squaresOf(word, lang).join('|');
  assert.equal(split('café au lait', 'en'), 'C|A|F|E|A|U|L|A|I|T');
  assert.equal(split('garçon', 'fr'), 'G|A|R|C|O|N');
  assert.equal(split('araña', 'es-419'), 'A|R|A|Ñ|A');
  assert.equal(split('maçã', 'pt-br'), 'M|A|C|A');
  assert.equal(split('plaça', 'ca'), 'P|L|A|Ç|A');
  assert.equal(split('Käse', 'de'), 'K|Ä|S|E');
  assert.equal(split('żółw', 'pl'), 'Ż|Ó|Ł|W');
  assert.equal(split('きゃべつ', 'ja'), split('キャベツ', 'ja'));
  assert.equal(split('ロケット', 'ja'), 'ロ|ケ|ツ|ト');
  assert.equal(split('ゔぁいおりん', 'ja'), 'ヴ|ア|イ|オ|リ|ン');
  assert.equal(split('שלום', 'he'), 'ש|ל|ו|מ');
  assert.equal(split('أرنب', 'ar'), 'ا|ر|ن|ب');
  assert.equal(split('हाथी', 'hi'), 'हा|थी');
  // Vowel marks, points and the stretching line fill no square and change none.
  assert.equal(split('مَدْرَسَة', 'ar'), split('مـدرسة', 'ar'));
  assert.equal(split('مَدْرَسَة', 'ar'), 'م|د|ر|س|ة');
  assert.equal(split('שָׁלוֹם', 'he'), 'ש|ל|ו|מ');
  // The region of a language does not change its letters.
  const turkish = { title: '', lang: 'tr-tr', puzzle: createOwn(pairs('kilim', 'ilik'), 1, 'tr-tr') };
  assert.deepEqual(readOwn(ownFragment(turkish)), turkish);
  // What stands in a square must stay as it is when it is read again.
  for (const id of requiredGameLocaleIds) {
    for (const { letters } of wordsOf(id)) {
      for (const letter of letters) assert.deepEqual(squaresOf(letter, id), [letter], `${id} ${letter}`);
    }
  }
});

test('every language has enough words, and every level gives a full and sound board', () => {
  const files = readdirSync(folder).map((file) => file.replace('.json', ''));
  assert.deepEqual(files.toSorted(), [...requiredGameLocaleIds].toSorted());
  assert.equal(new Set(pictures).size, pictures.length);
  const apart: string[] = [];
  for (const id of files) {
    assert.equal(listOf(id).length, pictures.length, id);
    const words = wordsOf(id);
    assert.ok(words.length >= 70, `${id} has ${words.length} words`);
    const all = words.map(({ letters }) => letters.join(' '));
    assert.deepEqual(
      all.filter((word, at) => all.indexOf(word) !== at),
      [],
      `${id} repeats a word`,
    );
    for (const { text, letters } of words) {
      assert.ok(letters.length >= 2 && letters.length <= 15, `${id}: ${text}`);
    }
    for (let kind = 0; kind < kindCount; kind++) {
      for (let seed = 1; seed <= 6; seed++) {
        const puzzle = createPuzzle(words, kind, seed);
        const where = `${id} ${kind} ${seed}`;
        assert.equal(puzzle.entries.length, shapes[kind].count, where);
        assert.ok(puzzle.width <= puzzle.height && puzzle.height <= shapes[kind].side, where);
        assert.ok(isSound(puzzle), where);
        assert.ok(packMarks(right(puzzle)).length <= 1_000, where);
        if (islandsOf(puzzle) > 1) apart.push(where);
      }
    }
  }
  // Chinese words share few signs, so their boards may have a second part. Others almost never do.
  const isHan = (id: string) => /\p{Script=Han}/u.test(wordsOf(id)[0].text);
  const others = files.filter((id) => !isHan(id));
  const split = apart.filter((where) => !isHan(where.split(' ')[0]));
  const share = split.length / (others.length * kindCount * 6);
  assert.ok(share < 0.03, `${(share * 100).toFixed(1)} % of the boards: ${split.join(', ')}`);
});

/** How many parts of the board no word connects. */
function islandsOf({ entries }: Puzzle): number {
  const left = new Set(entries);
  let count = 0;
  while (left.size) {
    count++;
    const queue = [[...left][0]];
    left.delete(queue[0]);
    while (queue.length) {
      const { cells } = queue.pop()!;
      for (const other of [...left]) {
        if (!other.cells.some((cell) => cells.includes(cell))) continue;
        left.delete(other);
        queue.push(other);
      }
    }
  }
  return count;
}

test('a seed gives the same board for ever', () => {
  const fixture = JSON.parse(readFileSync('tests/fixtures/crossword-maker.json', 'utf8'));
  assert.ok(fixture.length >= 8);
  for (const { id, kind, seed, rows, clues } of fixture) {
    const puzzle = createPuzzle(wordsOf(id), kind, seed);
    assert.deepEqual(rowsOf(puzzle), rows, `${id} ${kind} ${seed}`);
    assert.equal(puzzle.entries.map(({ clue }) => clue).join(' '), clues);
  }
  assert.deepEqual(dailyPuzzleOf(20_820), dailyPuzzleOf(20_820));
  // 2 January 2027 is a Saturday, 4 January a Monday.
  const day = Date.UTC(2027, 0, 2) / 86_400_000;
  assert.deepEqual(
    [0, 1, 2, 6].map((later) => dailyPuzzleOf(day + later).kind),
    [2, 2, 1, 1],
  );
});

test('words are numbered in reading order, and two that start together share a number', () => {
  for (let seed = 0; seed < 200; seed++) {
    const { entries, cells } = createPuzzle(english, seed % 3, seed);
    const starts = new Map(entries.map(({ number, cells: [first] }) => [number, first]));
    const numbers = [...starts.keys()].sort((a, b) => a - b);
    assert.deepEqual(
      numbers,
      numbers.map((_, at) => at + 1),
    );
    const firsts = numbers.map((number) => starts.get(number)!);
    assert.deepEqual(
      firsts,
      firsts.toSorted((a, b) => a - b),
    );
    for (const entry of entries) {
      assert.equal(starts.get(entry.number), entry.cells[0]);
      assert.deepEqual(
        entry.cells.map((cell) => cells[cell]),
        entry.letters,
      );
    }
  }
});

test('own words are all used, also those that cross nothing', () => {
  const lists = [
    pairs('cat', 'dog', 'hymn'),
    pairs('PARIS', 'SPAIN'),
    pairs(...Array.from({ length: 20 }, (_, at) => String.fromCharCode(65 + at).repeat(15))),
    pairs('ab', 'ba', 'aa', 'bb', 'abab', 'baba', 'abba'),
    pairs(...'photosynthesis nucleus enzyme protein bacteria virus gene evolution species'.split(' ')),
  ];
  for (const rows of lists) {
    for (let seed = 0; seed < 5; seed++) {
      const puzzle = createOwn(rows, seed, 'en');
      assert.equal(puzzle.entries.length, rows.length);
      assert.ok(isSound(puzzle));
      assert.deepEqual(puzzle, createOwn(rows, seed, 'en'));
      const own = { title: 'A test', lang: 'en', puzzle };
      assert.deepEqual(readOwn(ownFragment(own)), own);
    }
  }
  assert.equal(islandsOf(createOwn(lists[0], 1, 'en')), 3);
  assert.equal(islandsOf(createOwn(lists[1], 1, 'en')), 1);
  assert.equal(islandsOf(createOwn(lists[4], 1, 'en')), 1);
});

test('the form says which word is the problem', () => {
  assert.deepEqual(problemOf([]), { reason: 'few' });
  assert.deepEqual(problemOf([...pairs('one'), { word: ' ', clue: '' }]), { reason: 'few' });
  assert.equal(
    problemOf(pairs(...Array.from({ length: 21 }, (_, at) => `w${'x'.repeat(1)}${at}`)))?.reason,
    'many',
  );
  assert.deepEqual(problemOf(pairs('sun', 'a')), { reason: 'length', text: 'a', row: 1 });
  assert.equal(problemOf(pairs('sun', 'abcdefghijklmnop'))?.reason, 'length');
  assert.equal(problemOf([...pairs('sun'), { word: '', clue: 'A star' }])?.reason, 'length');
  assert.deepEqual(problemOf([...pairs('sun'), { word: 'moon', clue: '  ' }]), {
    reason: 'clue',
    text: 'moon',
    row: 1,
  });
  // The same letters are the same word on a board.
  assert.equal(problemOf(pairs('resume', 'résumé'))?.reason, 'twice');
});

test('a damaged or invented link opens nothing', () => {
  const puzzle = createOwn(pairs('PARIS', 'SPAIN'), 1, 'en');
  const link = ownFragment({ title: '', lang: 'en', puzzle });
  assert.ok(readOwn(link));
  assert.equal(isDamagedLink(link), false);
  assert.equal(isDamagedLink('#daily'), false);
  const make = (...state: unknown[]) => OWN_PREFIX + encodeLinkState(state);
  const words = [
    ['PARIS', 'a', 0, 0],
    ['PIN', 'b', 0, 1],
  ];
  assert.ok(readOwn(make('', 'en', 5, 3, words)));
  for (const bad of [
    `${OWN_PREFIX}v1.broken`,
    OWN_PREFIX,
    make('', 'en', 5, 3),
    make('x'.repeat(61), 'en', 5, 3, words),
    make('', '<b>', 5, 3, words),
    make('', 'en', 31, 3, words),
    make('', 'en', 5.5, 3, words),
    make('', 'en', 5, 3, words.slice(1)),
    // It runs over the edge.
    make('', 'en', 4, 3, words),
    make('', 'en', 5, 2, words),
    make('', 'en', 5, 3, [words[0], ['PIN', 'b', -5, 1]]),
    // Two letters in one square.
    make('', 'en', 5, 3, [words[0], ['SIN', 'b', 0, 1]]),
    // Two words side by side make words that nobody gave.
    make('', 'en', 5, 3, [words[0], ['SPAIN', 'b', 5, 0]]),
    make('', 'en', 5, 3, [words[0], words[0]]),
    make('', 'en', 5, 3, [words[0], ['PIN', ' ', 0, 1]]),
    make('', 'en', 5, 3, [words[0], ['PIN', 'b'.repeat(121), 0, 1]]),
    make('', 'en', 5, 3, [words[0], ['PIN', 'b', 0, 2]]),
    make('', 'en', 5, 3, [words[0], ['PIN', 'b', '0', 1]]),
    make('', 'en', 5, 3, [words[0], null]),
  ]) {
    assert.equal(readOwn(bad), null, bad);
    assert.equal(isDamagedLink(bad), true);
  }
});

test('a hint writes a right letter: over a wrong one, then here, then anywhere', () => {
  const puzzle = createPuzzle(english, 0, 1);
  const [one, two] = puzzle.entries;
  const empty = noMarks(puzzle);
  const here = [one.cells[2], ...one.cells];
  assert.deepEqual(hintFor(puzzle, empty, here), { cell: one.cells[2], letter: one.letters[2] });
  const wrong = withLetter(empty, one.cells[1], 'X');
  assert.deepEqual(hintFor(puzzle, wrong, here), { cell: one.cells[1], letter: one.letters[1] });
  const filled = one.cells.reduce((marks, cell, at) => withLetter(marks, cell, one.letters[at]), empty);
  const next = hintFor(puzzle, filled, here)!;
  assert.ok(!one.cells.includes(next.cell) && puzzle.cells[next.cell] === next.letter);
  assert.ok(two);
  let marks: Marks = empty;
  const rules = soloRules(english, 'en', { current: [] });
  let steps = 0;
  while (!rules.isSolved(puzzle, marks)) {
    marks = rules.applyHint(marks, rules.hintFor(puzzle, marks)!);
    steps++;
  }
  assert.equal(steps, puzzle.cells.filter((letter) => letter !== null).length);
  assert.equal(hintFor(puzzle, marks), null);
});

test('a full board is solved only when every letter is right', () => {
  const puzzle = createPuzzle(english, 1, 4);
  const marks = right(puzzle);
  const first = puzzle.entries[0].cells[0];
  assert.deepEqual([isFull(puzzle, marks), isSolved(puzzle, marks)], [true, true]);
  const spoiled = withLetter(marks, first, 'X');
  assert.deepEqual([isFull(puzzle, spoiled), isSolved(puzzle, spoiled)], [true, false]);
  assert.equal(isFull(puzzle, withLetter(marks, first, '')), false);
});

test('stored letters come back, and foreign ones do not', () => {
  for (const id of ['en', 'hi', 'my', 'ar', 'ja', 'uz']) {
    const puzzle = createPuzzle(wordsOf(id), 2, 3);
    for (const marks of [noMarks(puzzle), right(puzzle)]) {
      assert.deepEqual(unpackMarks(puzzle, packMarks(marks)), marks, id);
    }
  }
  const puzzle = createPuzzle(english, 0, 1);
  const water = puzzle.cells.indexOf(null);
  const letter = puzzle.cells.findIndex((one) => one !== null);
  const text = packMarks(noMarks(puzzle)).split(' ');
  for (const bad of [
    '',
    text.slice(1).join(' '),
    text.with(water, 'A').join(' '),
    text.with(letter, 'AB').join(' '),
    text.with(letter, '<').join(' '),
  ]) {
    assert.equal(unpackMarks(puzzle, bad), null, bad);
  }
});

test('the keys always have the letters of the word, and never too many', () => {
  for (const id of requiredGameLocaleIds) {
    for (const kind of [0, 2]) {
      const puzzle = createPuzzle(wordsOf(id), kind, 9);
      for (const entry of puzzle.entries) {
        const keys = keysFor(puzzle, entry);
        assert.ok(
          entry.letters.every((letter) => keys.includes(letter)),
          id,
        );
        assert.ok(keys.length <= MAX_KEYS && new Set(keys).size === keys.length, id);
        assert.deepEqual(
          keys,
          keys.toSorted((a, b) => (a < b ? -1 : 1)),
        );
      }
    }
  }
});

test('a real keyboard writes what the puzzle can use, and joins vowel signs', () => {
  const own = (lang: string, ...words: string[]) => createOwn(pairs(...words), 1, lang);
  const latin = own('de', 'Straße', 'Käse');
  assert.deepEqual(readKey(latin, 'q', '', 'de'), { letters: ['Q'] });
  assert.deepEqual(readKey(latin, 'ß', 'A', 'de'), { letters: ['S', 'S'] });
  for (const key of ['7', '?', ' ', 'क', 'я']) assert.equal(readKey(latin, key, 'A', 'de'), null, key);
  assert.deepEqual(readKey(own('en', 'R2D2', 'DROID'), '2', '', 'en'), { letters: ['2'] });
  const hindi = own('hi', 'हाथी', 'पक्षी');
  assert.deepEqual(readKey(hindi, 'थ', '', 'hi'), { letters: ['थ'] });
  assert.deepEqual(readKey(hindi, 'ी', 'थ', 'hi'), { joined: 'थी' });
  // The joined consonant takes three keys and its vowel a fourth.
  let letter = '';
  for (const key of 'क्षी') {
    const read = readKey(hindi, key, letter, 'hi')!;
    letter = 'joined' in read ? read.joined : read.letters[0];
  }
  assert.equal(letter, 'क्षी');
  assert.equal(readKey(hindi, 'k', '', 'hi'), null);
  const japanese = own('ja', 'きつね', 'ねこ');
  assert.deepEqual(readKey(japanese, 'ね', '', 'ja'), { letters: ['ネ'] });
  assert.equal(readKey(japanese, 'k', '', 'ja'), null);
  assert.equal(readKey(own('ko', '학교', '교실'), 'ㅎ', '', 'ko'), null);
});

test('Arabic and Hebrew boards start at the right', () => {
  assert.equal(isTurnedFor(createPuzzle(wordsOf('ar'), 0, 1)), true);
  assert.equal(isTurnedFor(createPuzzle(english, 0, 1)), false);
  assert.equal(isTurnedFor(createOwn(pairs('dna', 'שלום', 'תודה'), 1, 'en')), true);
});

test('a pasted list becomes rows', () => {
  assert.deepEqual(
    readList(
      'sun\tA star: ours\r\nmoon: It goes round us\n\n ice cream – Cold\nT-shirt - Worn\nnothing',
    ),
    [
      { word: 'sun', clue: 'A star: ours' },
      { word: 'moon', clue: 'It goes round us' },
      { word: 'ice cream', clue: 'Cold' },
      { word: 'T-shirt', clue: 'Worn' },
      { word: 'nothing', clue: '' },
    ],
  );
  assert.deepEqual(readList('1. dog - barks\n2) cat, meows'), [
    { word: 'dog', clue: 'barks' },
    { word: 'cat', clue: 'meows' },
  ]);
  const clues = pasteClues(withRoom(pairs('Paris', 'lion')), 0, 'Capital: France\nBig cat\nMore');
  assert.deepEqual(clues.slice(0, 3), [
    { word: 'Paris', clue: 'Capital: France' },
    { word: 'lion', clue: 'Big cat' },
    { word: '', clue: 'More' },
  ]);
  const draft = { title: 'Zoo', rows: clues };
  assert.deepEqual(readDraft(JSON.stringify(draft)), draft);
  for (const bad of [null, '', '{}', '[]', '{"title":"x","rows":[null]}', '{"title":1,"rows":[]}']) {
    assert.deepEqual(readDraft(bad), emptyDraft, String(bad));
  }
  assert.equal(emptyDraft.rows.length, 4);
  const rows = pasteInto(emptyDraft.rows, 0, pairs('a1', 'b2', 'c3', 'd4', 'e5'));
  assert.deepEqual(
    rows.map(({ word }) => word),
    ['a1', 'b2', 'c3', 'd4', 'e5', ''],
  );
  const between = pasteInto(rows, 1, pairs('new'));
  assert.deepEqual(
    between.map(({ word }) => word),
    ['a1', 'new', 'b2', 'c3', 'd4', 'e5', ''],
  );
  // Twenty rows are the end. A longer list stays visible, and the form says that it is too long.
  const full = pairs(...Array.from({ length: 20 }, (_, at) => `w${at}`));
  assert.equal(withRoom(full).length, 20);
  assert.equal(withRoom([...full, ...pairs('more')]).length, 21);
});
