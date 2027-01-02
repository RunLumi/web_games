import { createRandom } from '../../lib/game/random.ts';

export const kinds = ['75', '90', 'words'] as const;
export type Kind = (typeof kinds)[number];

/** One set of cards: everyone who opens the same link draws their card from it. */
export type Deck = {
  kind: Kind;
  /** Names the set. A new number gives new cards for the same card codes. */
  id: number;
  title: string;
  /** Empty for the number games. */
  words: string[];
};

/** A number, the place of a word in the list, or an empty or free square. */
export type Cell = number | null;

export type Card = {
  columns: number;
  rows: number;
  cells: Cell[];
  /** The middle square that counts as marked from the start, or -1. */
  free: number;
};

export const MIN_WORDS = 9;
export const MAX_WORDS = 75;
export const MAX_WORD = 40;
export const MAX_TITLE = 60;
/** No O, I, 0 or 1: people read a code aloud. */
export const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;

const codePattern = new RegExp(`^[${CODE_LETTERS}]{${CODE_LENGTH}}$`);
export const isCode = (value: unknown): value is string =>
  typeof value === 'string' && codePattern.test(value);

export const isId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0xffff_ffff;

/** What a player typed, as a code: capitals, without spaces or a dash. */
export const readCode = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, '');

export function codeFrom(random: () => number): string {
  let code = '';
  for (let place = 0; place < CODE_LENGTH; place += 1) {
    code += CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)];
  }
  return code;
}

// Control characters, line separators and characters that turn the direction of the text around them.
const unsafe = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/;

/** One line of typed text as it is kept, or null when it is empty, too long or cannot be kept. */
export function cleanText(text: unknown, most: number): string | null {
  if (typeof text !== 'string') return null;
  // Lists copied from a sheet bring tabs with them.
  const spaced = text.replace(/\t/g, ' ');
  if (unsafe.test(spaced)) return null;
  const line = spaced.replace(/\s+/g, ' ').trim();
  return line && [...line].length <= most ? line : null;
}

/** One word or short phrase of a list. */
export const cleanWord = (text: unknown) => cleanText(text, MAX_WORD);

export type WordProblem =
  { kind: 'few'; count: number } | { kind: 'many'; count: number } | { kind: 'line'; line: string };

/** A list typed one word on each line. A word that is there twice is used once. */
export function readWords(text: string): { words: string[]; problem?: WordProblem } {
  const words: string[] = [];
  const seen = new Set<string>();
  for (const line of text.split(/[\n\r]+/)) {
    if (!line.trim()) continue;
    const word = cleanWord(line);
    if (word === null) return { words, problem: { kind: 'line', line: line.trim().slice(0, 60) } };
    const key = word.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    words.push(word);
  }
  if (words.length < MIN_WORDS) return { words, problem: { kind: 'few', count: words.length } };
  if (words.length > MAX_WORDS) return { words, problem: { kind: 'many', count: words.length } };
  return { words };
}

/** The largest square that a list of words fills with at least one word to spare or a free middle. */
export const sizeFor = (count: number) => (count >= 25 ? 5 : count >= 16 ? 4 : 3);

const range = (from: number, count: number) => Array.from({ length: count }, (_, step) => from + step);

/** Everything that can be called. */
export function itemsOf(deck: Pick<Deck, 'kind' | 'words'>): number[] {
  if (deck.kind === '75') return range(1, 75);
  if (deck.kind === '90') return range(1, 90);
  return range(0, deck.words.length);
}

export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let last = copy.length - 1; last > 0; last -= 1) {
    const other = Math.floor(random() * (last + 1));
    [copy[last], copy[other]] = [copy[other], copy[last]];
  }
  return copy;
}

/** FNV-1a: one number from the set and the card code. */
function seedOf(text: string): number {
  let hash = 0x811c_9dc5;
  for (let at = 0; at < text.length; at += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(at), 0x0100_0193);
  }
  return hash >>> 0;
}

const byValue = (a: number, b: number) => a - b;

/** The letter columns of the 75-number game. */
export const LETTERS = ['B', 'I', 'N', 'G', 'O'] as const;
export const letterOf = (value: number) => LETTERS[Math.floor((value - 1) / 15)];

/** 3 rows of 9 columns with 5 numbers in each row, as in the 90-number game. */
function ninetyCard(random: () => number): Card {
  const columns = range(0, 9).map((column) => {
    const first = column === 0 ? 1 : column * 10;
    const last = column === 8 ? 90 : column * 10 + 9;
    return range(first, last - first + 1);
  });
  // Every column gets a number, and the other six are spread with at most three in a column.
  const counts = columns.map(() => 1);
  for (let spare = 15 - 9; spare > 0;) {
    const column = Math.floor(random() * 9);
    if (counts[column] === 3) continue;
    counts[column] += 1;
    spare -= 1;
  }
  // Fullest columns first, each into the rows with the most room: every row then ends with five.
  const room = [5, 5, 5];
  const cells: Cell[] = Array.from({ length: 27 }, () => null);
  const order = shuffle(range(0, 9), random).sort((a, b) => counts[b] - counts[a]);
  for (const column of order) {
    const rows = shuffle([0, 1, 2], random)
      .sort((a, b) => room[b] - room[a])
      .slice(0, counts[column])
      .sort(byValue);
    const numbers = shuffle(columns[column], random).slice(0, counts[column]).sort(byValue);
    rows.forEach((row, place) => {
      cells[row * 9 + column] = numbers[place];
      room[row] -= 1;
    });
  }
  return { columns: 9, rows: 3, cells, free: -1 };
}

/** The same set and code always give the same card, which is how the caller checks it. */
export function cardFor(deck: Deck, code: string): Card {
  const random = createRandom(seedOf(`${deck.kind}:${deck.id}:${code}`));
  if (deck.kind === '90') return ninetyCard(random);
  if (deck.kind === '75') {
    const columns = LETTERS.map((_, column) => shuffle(range(column * 15 + 1, 15), random).slice(0, 5));
    const cells: Cell[] = range(0, 25).map((at) => columns[at % 5][Math.floor(at / 5)]);
    cells[12] = null;
    return { columns: 5, rows: 5, cells, free: 12 };
  }
  const size = sizeFor(deck.words.length);
  const free = size % 2 ? (size * size - 1) / 2 : -1;
  const chosen = shuffle(itemsOf(deck), random);
  const cells: Cell[] = range(0, size * size).map((at) => (at === free ? null : chosen.pop()!));
  return { columns: size, rows: size, cells, free };
}

/** The squares of every row, column and diagonal that wins. */
export function linesOf(card: Card): number[][] {
  const { columns, rows } = card;
  const rowLines = range(0, rows).map((row) => range(row * columns, columns));
  // On a ticket of 90 numbers only a row is a line.
  if (columns !== rows) {
    return rowLines.map((line) => line.filter((at) => card.cells[at] !== null));
  }
  return [
    ...rowLines,
    ...range(0, columns).map((column) => range(0, rows).map((row) => row * columns + column)),
    range(0, rows).map((row) => row * columns + row),
    range(0, rows).map((row) => row * columns + (columns - 1 - row)),
  ];
}

export type Score = {
  /** Complete lines. */
  lines: number;
  /** Every number or word of the card is marked. */
  isFull: boolean;
  /** The squares of the complete lines. */
  won: number[];
  /** How many marks the nearest unfinished line still needs, or 0 when there is none left. */
  toGo: number;
};

export function score(card: Card, isMarked: (at: number) => boolean): Score {
  const has = (at: number) => at === card.free || isMarked(at);
  const won = new Set<number>();
  let lines = 0;
  let toGo = 0;
  for (const line of linesOf(card)) {
    const missing = line.filter((at) => !has(at)).length;
    if (missing === 0) {
      lines += 1;
      for (const at of line) won.add(at);
    } else if (!toGo || missing < toGo) toGo = missing;
  }
  const isFull = card.cells.every((value, at) => value === null || isMarked(at));
  return { lines, isFull, won: [...won].sort(byValue), toGo };
}

/** What the caller sees when a card is checked: only squares that were called count. */
export function checkCard(card: Card, called: readonly number[]): Score {
  const calls = new Set(called);
  return score(card, (at) => card.cells[at] !== null && calls.has(card.cells[at]));
}

/** The whole order of a round. The caller keeps the seed, so a round survives a reload. */
export const callOrder = (deck: Pick<Deck, 'kind' | 'words'>, seed: number) =>
  shuffle(itemsOf(deck), createRandom(seed));
