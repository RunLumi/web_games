import { capitals, isRightToLeft, lettersOf } from '../../lib/game/letters.ts';
import { createRandom } from '../../lib/game/random.ts';
import { layOut, type Spot } from './layout.ts';
import { pictures } from './pictures.ts';
import { languageOf, squaresOf } from '../../lib/game/squares.ts';

export type Level = 'easy' | 'medium' | 'hard';
/** A word with its clue, before it lies anywhere. */
export type Clued = { text: string; clue: string; letters: readonly string[] };
export type Entry = Clued & {
  number: number;
  isDown: boolean;
  /** Its squares, from the first letter to the last. */
  cells: readonly number[];
};
export type Puzzle = {
  /** A level, or -1 for a puzzle with a player's own words. */
  kind: number;
  seed: number;
  width: number;
  height: number;
  /** The right letter of each square in reading order, or null where no word runs. */
  cells: readonly (string | null)[];
  /** First those across, then those down, each by number. */
  entries: readonly Entry[];
};
/** The letter in each square, or '' where there is none. */
export type Marks = readonly string[];
/** The right letter for one square. */
export type Hint = { cell: number; letter: string };

type Shape = { level: Level; count: number; side: number };
/** Their number and order are part of every link. */
export const shapes: readonly Shape[] = [
  { level: 'easy', count: 5, side: 8 },
  { level: 'medium', count: 8, side: 10 },
  { level: 'hard', count: 12, side: 12 },
];
export const kindCount = shapes.length;
const READY_TRIES = 20;

export const MAX_WORDS = 20;
export const MIN_LETTERS = 2;
export const MAX_LETTERS = 15;
export const MAX_TEXT = 40;
export const MAX_CLUE = 120;
/** Boards of people's own words try the first side and take the next one when words are left over. */
const OWN_SIDES = [15, 20, 30];
export const MAX_SIDE = 30;
const OWN_TRIES = 24;

/** The words of one language with their pictures. */
export function readWords(words: readonly string[], lang: string): Clued[] {
  return words.flatMap((word, at) =>
    word
      ? [{ text: capitals(word, languageOf(lang)), clue: pictures[at], letters: squaresOf(word, lang) }]
      : [],
  );
}

/** Put words on a board and number them. */
export function buildPuzzle(
  clued: readonly Clued[],
  spots: readonly Spot[],
  size: { width: number; height: number },
  { kind, seed }: { kind: number; seed: number },
): Puzzle {
  const { width, height } = size;
  const cells: (string | null)[] = Array.from({ length: width * height }, () => null);
  const placed = spots.map(({ word, row, column, isDown }) => {
    const first = row * width + column;
    const along = clued[word].letters.map((_, at) => first + at * (isDown ? width : 1));
    along.forEach((cell, at) => (cells[cell] = clued[word].letters[at]));
    return { ...clued[word], isDown, cells: along };
  });
  const starts = [...new Set(placed.map((entry) => entry.cells[0]))].sort((a, b) => a - b);
  const entries = placed
    .map((entry) => ({ ...entry, number: starts.indexOf(entry.cells[0]) + 1 }))
    .sort((a, b) => Number(a.isDown) - Number(b.isDown) || a.number - b.number);
  return { kind, seed, width, height, cells, entries };
}

/** Numbers from 0 in random order. */
function shuffled(count: number, random: () => number): number[] {
  const order = Array.from({ length: count }, (_, at) => at);
  for (let at = count - 1; at > 0; at--) {
    const other = Math.floor(random() * (at + 1));
    [order[at], order[other]] = [order[other], order[at]];
  }
  return order;
}

/** A ready puzzle with pictures as clues. The same kind and seed give the same one in this language. */
export function createPuzzle(words: readonly Clued[], kind: number, seed: number): Puzzle {
  const { count, side } = shapes[kind];
  const random = createRandom(seed ^ Math.imul(kind + 1, 0x9e3779b1));
  const fitting = words.filter(({ letters }) => letters.length <= side);
  // All words may come: in many scripts only few of them share a square.
  const order = () => shuffled(fitting.length, random);
  const { spots, ...size } = layOut(
    fitting.map(({ letters }) => letters),
    order,
    count,
    side,
    READY_TRIES,
    random,
  );
  return buildPuzzle(fitting, spots, size, { kind, seed });
}

export type WordProblem = {
  reason: 'few' | 'many' | 'length' | 'clue' | 'twice' | 'room';
  /** The word that causes it. */
  text?: string;
  /** Its row in the form. */
  row?: number;
};
export class WordError extends Error {
  readonly problem: WordProblem;
  constructor(problem: WordProblem) {
    super(
      {
        few: 'Give at least two words.',
        many: `Give ${MAX_WORDS} words at most.`,
        length: `A word needs ${MIN_LETTERS} to ${MAX_LETTERS} letters: ${problem.text}`,
        clue: `This word needs a clue of at most ${MAX_CLUE} characters: ${problem.text}`,
        twice: `This word is there twice: ${problem.text}`,
        room: 'These words and clues are too much for one puzzle link.',
      }[problem.reason],
    );
    this.problem = problem;
  }
}

const tidy = (text: string) => text.normalize('NFC').replace(/\s+/gu, ' ').trim();

/** Check what someone typed. Rows without anything are left out. */
export function readRows(rows: readonly { word: string; clue: string }[], lang: string): Clued[] {
  const used = new Set<string>();
  const clued = rows.flatMap((row, at) => {
    const [word, clue] = [tidy(row.word), tidy(row.clue)];
    if (!word && !clue) return [];
    const letters = squaresOf(word, lang);
    const fail = (reason: WordProblem['reason']) => new WordError({ reason, text: word, row: at });
    if (letters.length < MIN_LETTERS || letters.length > MAX_LETTERS || word.length > MAX_TEXT) {
      throw fail('length');
    }
    if (!clue || clue.length > MAX_CLUE) throw fail('clue');
    if (used.has(letters.join(' '))) throw fail('twice');
    used.add(letters.join(' '));
    return [{ text: capitals(word, languageOf(lang)), clue, letters }];
  });
  if (clued.length < 2) throw new WordError({ reason: 'few' });
  if (clued.length > MAX_WORDS) throw new WordError({ reason: 'many' });
  return clued;
}

/** A puzzle from someone's own words. Every word is used, also one that crosses no other. */
export function createOwn(
  rows: readonly { word: string; clue: string }[],
  seed: number,
  lang: string,
): Puzzle {
  const clued = readRows(rows, lang);
  const words = clued.map(({ letters }) => letters);
  const random = createRandom(seed);
  // Long words first: they are hard to place later. The jitter makes the tries differ.
  const order = () =>
    words
      .map(({ length }, word) => ({ word, rank: length + random() * 4 }))
      .sort((a, b) => b.rank - a.rank)
      .map(({ word }) => word);
  for (const side of OWN_SIDES) {
    const { spots, ...size } = layOut(words, order, words.length, side, OWN_TRIES, random);
    if (spots.length === words.length) return buildPuzzle(clued, spots, size, { kind: -1, seed: 0 });
  }
  throw new WordError({ reason: 'room' });
}

/** Whether every run of letters on the board is one of its words, and nothing else. */
export function isSound({ width, height, cells, entries }: Puzzle): boolean {
  const wanted = new Set(entries.map(({ cells }) => cells.join()));
  if (wanted.size !== entries.length) return false;
  const runs: string[] = [];
  const collect = (lines: number, length: number, cellAt: (line: number, at: number) => number) => {
    for (let line = 0; line < lines; line++) {
      let run: number[] = [];
      for (let at = 0; at <= length; at++) {
        const cell = at < length ? cellAt(line, at) : -1;
        if (cell >= 0 && cells[cell] !== null) run = [...run, cell];
        else {
          if (run.length > 1) runs.push(run.join());
          run = [];
        }
      }
    }
  };
  collect(height, width, (row, column) => row * width + column);
  collect(width, height, (column, row) => row * width + column);
  return runs.length === wanted.size && runs.every((run) => wanted.has(run));
}

export const noMarks = ({ cells }: Puzzle): Marks => cells.map(() => '');
export const withLetter = (marks: Marks, cell: number, letter: string): Marks =>
  marks.map((old, at) => (at === cell ? letter : old));

/** Every square in reading order, with a dot where no letter stands. */
export const packMarks = (marks: Marks): string => marks.map((letter) => letter || '.').join(' ');

/** Read stored marks. Null when they do not belong to this puzzle. */
export function unpackMarks({ cells }: Puzzle, text: string): Marks | null {
  const marks = text.split(' ').map((letter) => (letter === '.' ? '' : letter));
  const isLetter = (letter: string) => {
    const [first, ...more] = lettersOf(letter);
    return letter.length <= 12 && first === letter && !more.length;
  };
  const fits = marks.every((letter, at) => !letter || (cells[at] !== null && isLetter(letter)));
  return marks.length === cells.length && fits ? marks : null;
}

export const isFull = ({ cells }: Puzzle, marks: Marks): boolean =>
  cells.every((letter, at) => letter === null || marks[at] !== '');
export const isSolved = ({ cells }: Puzzle, marks: Marks): boolean =>
  cells.every((letter, at) => letter === null || marks[at] === letter);

/**
 * One right letter: in the word that the player is solving, if it still needs one, and there first
 * where a wrong letter stands.
 */
export function hintFor({ cells, entries }: Puzzle, marks: Marks, now: number[] = []): Hint | null {
  const all = [...entries.flatMap((entry) => entry.cells)];
  for (const squares of [now, all]) {
    const open = squares.filter((cell) => marks[cell] !== cells[cell]);
    const cell = open.find((at) => marks[at] !== '') ?? open[0];
    if (cell !== undefined) return { cell, letter: cells[cell]! };
  }
  return null;
}

/** Most keys on the screen, so that they stay large enough to tap. Delete is one more. */
export const MAX_KEYS = 17;
const byCode = (a: string, b: string) => (a < b ? -1 : Number(a > b));

/**
 * The letters to tap for a word: all letters of the puzzle when they are few, else those of this word
 * and the most frequent others. They stand in a fixed order that says nothing about the word.
 */
export function keysFor({ cells }: Puzzle, { letters }: Clued): string[] {
  const counts = new Map<string, number>();
  for (const letter of cells) if (letter !== null) counts.set(letter, (counts.get(letter) ?? 0) + 1);
  const own = new Set(letters);
  const others = [...counts.keys()]
    .filter((letter) => !own.has(letter))
    .sort((a, b) => counts.get(b)! - counts.get(a)! || byCode(a, b));
  return [...own, ...others].slice(0, Math.max(MAX_KEYS, own.size)).sort(byCode);
}

/** Alphabets in which one key is one letter, so a wrong guess can be typed like a right one. */
const ALPHABETS = [
  /^\p{Script=Latin}/u,
  /^\p{Script=Cyrillic}/u,
  /^\p{Script=Greek}/u,
  /^\p{Script=Arabic}/u,
  /^\p{Script=Hebrew}/u,
  /^\p{Script=Armenian}/u,
  /^\p{Script=Georgian}/u,
];

/**
 * What a key of a real keyboard writes: new letters, or the letter typed `before` together with a vowel
 * sign or a joined consonant. Null for keys of another script, which could only spoil the board.
 */
export function readKey(
  { cells }: Puzzle,
  key: string,
  before: string,
  lang: string,
): { letters: string[] } | { joined: string } | null {
  if (before) {
    const joined = squaresOf(before + key, lang);
    if (joined.length === 1 && joined[0] !== before) return { joined: joined[0] };
  }
  const isUseful = (letter: string) =>
    cells.some(
      (other) =>
        other !== null &&
        (other.startsWith(letter) ||
          ALPHABETS.some((alphabet) => alphabet.test(letter) && alphabet.test(other))),
    );
  const letters = squaresOf(key, lang);
  return letters.length && letters.every(isUseful) ? { letters } : null;
}

/** Arabic, Hebrew and their neighbours start at the right. A list of both kinds follows most words. */
export const isTurnedFor = ({ entries }: Puzzle): boolean =>
  entries.filter(({ text }) => isRightToLeft(text)).length * 2 > entries.length;
