import assert from 'node:assert/strict';
import test from 'node:test';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import { cleanTitle, deckFragment, LINK_PREFIX, readDeck } from '../src/apps/bingo/link.ts';
import {
  callOrder,
  cardFor,
  checkCard,
  CODE_LETTERS,
  codeFrom,
  isCode,
  linesOf,
  readCode,
  readWords,
  score,
  sizeFor,
  type Deck,
} from '../src/apps/bingo/rules.ts';
import { keepCard, packTable, readCards, unpackTable, type Table } from '../src/apps/bingo/saves.ts';

const seventyFive: Deck = { kind: '75', id: 7, title: '', words: [] };
const ninety: Deck = { kind: '90', id: 7, title: '', words: [] };
const words = Array.from({ length: 30 }, (_, at) => `word ${at + 1}`);
const own: Deck = { kind: 'words', id: 7, title: 'Beach', words };

const codes = Array.from({ length: 400 }, (_, at) => {
  let state = at + 1;
  return codeFrom(() => (state = (state * 48271) % 2147483647) / 2147483647);
});

test('the same set and code give the same card, and another code another card', () => {
  assert.deepEqual(cardFor(seventyFive, 'K7M2Q'), cardFor(seventyFive, 'K7M2Q'));
  assert.deepEqual(cardFor(seventyFive, 'K7M2Q').cells.slice(0, 5), [11, 24, 34, 50, 64]);
  assert.notDeepEqual(cardFor(seventyFive, 'K7M2Q'), cardFor(seventyFive, 'K7M2R'));
  assert.notDeepEqual(cardFor(seventyFive, 'K7M2Q'), cardFor({ ...seventyFive, id: 8 }, 'K7M2Q'));
  assert.equal(new Set(codes.map((code) => cardFor(seventyFive, code).cells.join())).size, 400);
});

test('every 75 card has fifteen numbers to draw from under each letter and a free middle', () => {
  for (const code of codes) {
    const { cells, free, columns, rows } = cardFor(seventyFive, code);
    assert.deepEqual([columns, rows, free, cells[12]], [5, 5, 12, null]);
    cells.forEach((value, at) => {
      if (at === 12) return;
      const column = at % 5;
      assert.ok(value! >= column * 15 + 1 && value! <= column * 15 + 15, `${code}: ${value}`);
    });
    assert.equal(new Set(cells).size, 25);
  }
});

test('every 90 ticket has fifteen numbers, five in a row, in their own columns from top to bottom', () => {
  for (const code of codes) {
    const { cells, columns, rows, free } = cardFor(ninety, code);
    assert.deepEqual([columns, rows, free, cells.length], [9, 3, -1, 27]);
    const numbers = cells.filter((value) => value !== null);
    assert.equal(new Set(numbers).size, 15, code);
    for (let row = 0; row < 3; row += 1) {
      assert.equal(cells.slice(row * 9, row * 9 + 9).filter((value) => value !== null).length, 5);
    }
    for (let column = 0; column < 9; column += 1) {
      const down = [0, 1, 2].map((row) => cells[row * 9 + column]).filter((value) => value !== null);
      assert.ok(down.length >= 1, `${code}: column ${column} is empty`);
      assert.deepEqual(
        down,
        [...down].sort((a, b) => a! - b!),
      );
      for (const value of down) {
        const from = column === 0 ? 1 : column * 10;
        const to = column === 8 ? 90 : column * 10 + 9;
        assert.ok(value! >= from && value! <= to, `${code}: ${value} in column ${column}`);
      }
    }
  }
});

test('a list of words picks the size of the card', () => {
  assert.deepEqual([9, 15, 16, 24, 25, 75].map(sizeFor), [3, 3, 4, 4, 5, 5]);
  for (const count of [9, 16, 25, 75]) {
    const list = Array.from({ length: count }, (_, at) => `w${at}`);
    const card = cardFor({ kind: 'words', id: 1, title: '', words: list }, 'ABCDE');
    const size = sizeFor(count);
    assert.equal(card.cells.length, size * size);
    assert.equal(card.free, size % 2 ? (size * size - 1) / 2 : -1);
    const used = card.cells.filter((value) => value !== null);
    assert.equal(new Set(used).size, used.length);
    assert.ok(used.every((value) => value! < count));
  }
});

test('lines are rows, columns and diagonals, and on a ticket only rows', () => {
  const square = cardFor(seventyFive, 'K7M2Q');
  assert.equal(linesOf(square).length, 12);
  assert.equal(linesOf(cardFor(ninety, 'K7M2Q')).length, 3);

  const marked = (...at: number[]) => score(square, (cell) => at.includes(cell));
  assert.deepEqual([marked().lines, marked().toGo, marked().isFull], [0, 4, false]);
  // The middle row needs four marks, because the middle is free.
  assert.equal(marked(10, 11, 13).toGo, 1);
  assert.deepEqual(
    [marked(10, 11, 13, 14).lines, marked(10, 11, 13, 14).won],
    [1, [10, 11, 12, 13, 14]],
  );
  assert.equal(marked(0, 6, 18, 24).lines, 1);
  const all = score(square, () => true);
  assert.deepEqual([all.lines, all.isFull, all.toGo], [12, true, 0]);

  const ticket = cardFor(ninety, 'K7M2Q');
  const top = ticket.cells.flatMap((value, at) => (at < 9 && value !== null ? [at] : []));
  const one = score(ticket, (at) => top.includes(at));
  assert.deepEqual([one.lines, one.isFull, one.won], [1, false, top]);
});

test('the check counts only what was called, whatever was marked', () => {
  const card = cardFor(seventyFive, 'K7M2Q');
  const firstRow = card.cells.slice(0, 5) as number[];
  assert.equal(checkCard(card, firstRow).lines, 1);
  assert.equal(checkCard(card, firstRow.slice(1)).lines, 0);
  assert.equal(checkCard(card, []).toGo, 4);
});

test('a round calls everything once, in an order that its seed fixes', () => {
  for (const deck of [seventyFive, ninety, own]) {
    const order = callOrder(deck, 99);
    assert.equal(order.length, deck.kind === 'words' ? 30 : Number(deck.kind));
    assert.equal(new Set(order).size, order.length);
    assert.deepEqual(order, callOrder(deck, 99));
    assert.notDeepEqual(order, callOrder(deck, 100));
  }
});

test('typed words become a list, without empty lines and doubles', () => {
  const nine = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
  assert.deepEqual(readWords(`${nine.join('\n')}\n\n  A \nh`), { words: nine });
  assert.equal(readWords('\tSun\t\n'.concat(nine.join('\n'))).words[0], 'Sun');
  assert.equal(readWords('  Big   red  bus \n'.concat(nine.join('\r\n'))).words[0], 'Big red bus');
  assert.deepEqual(readWords(nine.slice(1).join('\n')).problem, { kind: 'few', count: 8 });
  const many = Array.from({ length: 76 }, (_, at) => `w${at}`).join('\n');
  assert.deepEqual(readWords(many).problem, { kind: 'many', count: 76 });
  assert.equal(readWords(`${'x'.repeat(41)}\n${nine.join('\n')}`).problem?.kind, 'line');
  assert.equal(readWords(`a\u202eb\n${nine.join('\n')}`).problem?.kind, 'line');
});

test('a card code is read as people type it', () => {
  assert.equal(readCode(' k7m-2q '), 'K7M2Q');
  assert.ok(isCode('K7M2Q'));
  for (const bad of ['K7M2', 'K7M2QQ', 'K7M2O', 'K7M21', 'k7m2q', 7]) assert.equal(isCode(bad), false);
  assert.equal(CODE_LETTERS.length, 32);
  assert.ok(codes.every(isCode));
});

test('an invitation link opens the same set and holds no call order and no card', () => {
  for (const deck of [seventyFive, ninety, own]) {
    const link = deckFragment(deck);
    assert.ok(link.startsWith(LINK_PREFIX));
    assert.deepEqual(readDeck(link), deck);
    assert.deepEqual(readDeck(link), readDeck(deckFragment(deck)));
  }
  const pack = (value: unknown) => LINK_PREFIX + encodeLinkState(value);
  const nine = words.slice(0, 9);
  for (const bad of [
    '',
    '#b=v1.abc',
    `${LINK_PREFIX}v1.!!`,
    pack([3, 1, '', []]),
    pack(['words', 1, '', nine]),
    pack([0, -1, '', []]),
    pack([0, 1.5, '', []]),
    pack([0, 1, '', ['x']]),
    pack([0, 1, 'a\nb', []]),
    pack([0, 1, ' padded ', []]),
    pack([0, 1, 'x'.repeat(61), []]),
    pack([2, 1, '', nine.slice(1)]),
    pack([2, 1, '', [...nine.slice(1), nine[1].toUpperCase()]]),
    pack([2, 1, '', [...nine.slice(1), 7]]),
    pack([2, 1, '', [...nine.slice(1), ' x ']]),
    pack([0, 1, '']),
    pack({ kind: '75' }),
  ]) {
    assert.equal(readDeck(bad), null, bad);
  }
  assert.equal(cleanTitle('A  party\tnight'), 'A party night');
  assert.equal(cleanTitle('A party\nnight'), null);
  assert.equal(cleanTitle('x'.repeat(50)), 'x'.repeat(50));
  assert.equal(cleanTitle(''), '');
});

test('a saved round is read back whole or not at all', () => {
  const table: Table = {
    deck: own,
    seed: 5,
    count: 3,
    card: { code: 'K7M2Q', marks: [0, 4] },
    words,
    title: 'Beach',
    kept: { '75': { id: 9, seed: 2, count: 75, marks: [3] } },
  };
  assert.deepEqual(unpackTable(packTable(table)), table);
  const played = { ...table, card: { ...table.card, used: true as const } };
  assert.deepEqual(unpackTable(packTable(played)), played);
  const spoiled = { ...table, kept: { '75': { id: 9, seed: 2, count: 76, marks: [] } } };
  assert.deepEqual(unpackTable(packTable(spoiled))?.kept, {});
  const data = JSON.parse(packTable(table)) as Record<string, unknown>;
  for (const bad of [
    { count: 31 },
    { count: -1 },
    { seed: 'x' },
    { deck: '#g=v1.x' },
    { card: { code: 'nope', marks: [] } },
    { card: { code: 'K7M2Q', marks: [1, 1] } },
    { card: { code: 'K7M2Q', marks: [27] } },
  ]) {
    assert.equal(unpackTable(JSON.stringify({ ...data, ...bad })), null, JSON.stringify(bad));
  }
  for (const bad of [null, '', 'x', '[]', '{}']) assert.equal(unpackTable(bad), null);
});

test('the cards of the last five invitations are kept, each once', () => {
  let cards = readCards(null);
  for (let id = 0; id < 8; id += 1) {
    cards = keepCard(cards, { key: `75:${id}`, code: 'K7M2Q', marks: [] });
  }
  assert.deepEqual(
    cards.map(({ key }) => key),
    ['75:7', '75:6', '75:5', '75:4', '75:3'],
  );
  cards = keepCard(cards, { key: '75:5', code: 'AAAAA', marks: [1] });
  assert.deepEqual(
    cards.map(({ key }) => key),
    ['75:5', '75:7', '75:6', '75:4', '75:3'],
  );
  assert.deepEqual(readCards(JSON.stringify(cards)), cards);
  assert.deepEqual(
    readCards('[{"key":1,"code":"K7M2Q","marks":[]},{"key":"a","code":"x","marks":[]}]'),
    [],
  );
  assert.deepEqual(readCards('{'), []);
});
