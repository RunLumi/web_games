import { createRandom } from '../../lib/game/random.ts';
import { unwantedAt } from './unwanted.ts';
import { capitals, lettersOf } from '../../lib/game/letters.ts';

/** The words of one language. One file per locale in `words/`. */
export type WordPack = { themes: readonly { label: string; words: readonly string[] }[] };
export type Level = 'easy' | 'medium' | 'hard';
/** The first and the last square of a word or of a line on the board. */
export type Line = readonly [from: number, to: number];
export type Entry = { text: string; letters: readonly string[]; line: Line };
export type Puzzle = {
  /** A theme and a level, or -1 for a puzzle with a player's own words. */
  kind: number;
  seed: number;
  size: number;
  cells: readonly string[];
  entries: readonly Entry[];
};
export type Found = { word: number; line: Line };
export type Marks = readonly Found[];
/** A word that is not found yet. It starts in the first square of its line. */
export type Hint = Found;

type Step = readonly [down: number, along: number];
type Shape = { level: Level; size: number; count: number; steps: readonly Step[] };

const ahead: readonly Step[] = [
  [0, 1],
  [1, 0],
];
const slanting: readonly Step[] = [
  [1, 1],
  [-1, 1],
];
const back: readonly Step[] = [
  [0, -1],
  [-1, 0],
  [-1, -1],
  [1, -1],
];
/** Every way a line can run. "Along" is the reading direction, so it runs to the left in Arabic. */
export const allSteps: readonly Step[] = [...ahead, ...slanting, ...back];

/** Their number and order are part of every link. */
export const shapes: readonly Shape[] = [
  { level: 'easy', size: 8, count: 6, steps: ahead },
  { level: 'medium', size: 10, count: 8, steps: [...ahead, ...slanting] },
  { level: 'hard', size: 12, count: 12, steps: allSteps },
];
export const THEMES = 8;
/** The choice after the last theme draws from all of them. */
export const MIXED = THEMES;
export const kindCount = (THEMES + 1) * shapes.length;
export const kindOf = (theme: number, level: number): number => theme * shapes.length + level;
export const themeOf = (kind: number): number => Math.floor(kind / shapes.length);
export const levelOf = (kind: number): number => kind % shapes.length;

const MAX_BOARD = 16;
export const MAX_WORDS = 20;
export const MAX_LETTERS = 15;
/** Signs, not letters: one letter can have five of them, as in Hindi. */
export const MAX_TEXT = 90;
const ATTEMPTS = 60;
const REPAIRS = 400;

const keyOf = (letters: readonly string[]) => letters.join(' ');
const turned = (letters: readonly string[]) => keyOf([...letters].reverse());
/** One word inside another could be found in two places. */
const clashes = (one: readonly string[], other: readonly string[]) => {
  const [long, short] = one.length >= other.length ? [one, other] : [other, one];
  const inside = ` ${keyOf(long)} `;
  return inside.includes(` ${keyOf(short)} `) || inside.includes(` ${turned(short)} `);
};

/** The squares from one end of a line to the other, or null when they are not in one line. */
export function cellsAlong(size: number, [from, to]: Line): number[] | null {
  if (![from, to].every((cell) => Number.isInteger(cell) && cell >= 0 && cell < size * size)) {
    return null;
  }
  const down = Math.floor(to / size) - Math.floor(from / size);
  const along = (to % size) - (from % size);
  const length = Math.max(Math.abs(down), Math.abs(along));
  if (down && along && Math.abs(down) !== Math.abs(along)) return null;
  const step = Math.sign(down) * size + Math.sign(along);
  return Array.from({ length: length + 1 }, (_, index) => from + step * index);
}

/** Every place where these letters stand, in any direction. */
export function placesOf(size: number, cells: readonly string[], letters: readonly string[]): Line[] {
  const places: Line[] = [];
  const far = letters.length - 1;
  for (let from = 0; from < cells.length; from++) {
    if (cells[from] !== letters[0]) continue;
    for (const [down, along] of allSteps) {
      const row = Math.floor(from / size) + down * far;
      const column = (from % size) + along * far;
      if (row < 0 || column < 0 || row >= size || column >= size) continue;
      const step = down * size + along;
      if (letters.every((letter, index) => cells[from + step * index] === letter)) {
        places.push([from, from + step * far]);
      }
    }
  }
  return places;
}

type Draft = { text: string; letters: string[] };

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  return items
    .map((item) => ({ item, order: random() }))
    .sort((one, other) => one.order - other.order)
    .map(({ item }) => item);
}

/** Put every word on an empty board, the longest first. Null when one of them finds no place. */
function place(
  size: number,
  drafts: readonly Draft[],
  steps: readonly Step[],
  random: () => number,
): { cells: string[]; lines: Map<Draft, Line> } | null {
  const cells = Array<string>(size * size).fill('');
  const lines = new Map<Draft, Line>();
  for (const draft of drafts.toSorted((one, other) => other.letters.length - one.letters.length)) {
    const { letters } = draft;
    const far = letters.length - 1;
    let best: { line: Line; step: number; score: number } | null = null;
    // The direction is drawn first, or most words would lie where there are most places.
    for (const [down, along] of shuffled(steps, random)) {
      const step = down * size + along;
      for (let from = 0; from < cells.length; from++) {
        const row = Math.floor(from / size) + down * far;
        const column = (from % size) + along * far;
        if (row < 0 || column < 0 || row >= size || column >= size) continue;
        let shared = 0;
        const fits = letters.every((letter, index) => {
          const old = cells[from + step * index];
          if (old) shared++;
          return !old || old === letter;
        });
        if (!fits || shared === letters.length) continue;
        // Crossing words are harder to see, but not every word should cross another one.
        const score = random() + Math.min(shared, 2) * 0.25;
        if (!best || score > best.score) best = { line: [from, from + step * far], step, score };
      }
      if (best) break;
    }
    if (!best) return null;
    const { line, step } = best;
    letters.forEach((letter, index) => (cells[line[0] + step * index] = letter));
    lines.set(draft, line);
  }
  return { cells, lines };
}

/** Fill the empty squares so that no word stands on the board twice. Null when that fails. */
function fill(
  size: number,
  placed: readonly string[],
  drafts: readonly Draft[],
  bag: readonly string[],
  random: () => number,
  isOwn: boolean,
): string[] | null {
  const draw = () => bag[Math.floor(random() * bag.length)];
  const cells = placed.map((letter) => letter || draw());
  for (let repair = 0; repair < REPAIRS; repair++) {
    const extra = drafts.flatMap(({ letters }) => {
      const own = letters.join() === [...letters].reverse().join() ? 2 : 1;
      const places = placesOf(size, cells, letters);
      return places.length > own ? places : [];
    });
    // A rude word that is part of a word of the list, as in many languages, has to stay.
    const rude = unwantedAt(size, cells).filter((line) => {
      const read = cellsAlong(size, line)!.map((cell) => cells[cell]);
      return !drafts.some(({ letters }) => clashes(letters, read));
    });
    const faults = [...extra, ...rude];
    // A fault between the words themselves cannot be filled away: the words are then placed anew.
    const free = faults
      .map((line) => cellsAlong(size, line)!.filter((cell) => !placed[cell]))
      .filter((open) => open.length);
    // In a player's own list one word may lie in another, such as "sun" in "sunday".
    if (!free.length) return faults.length && !isOwn ? null : cells;
    for (const open of free) cells[open[Math.floor(random() * open.length)]] = draw();
  }
  // With few letters, as in two Korean names, more copies of a short word cannot be avoided. Each
  // of them counts as the word, so the board can be used.
  return isOwn ? cells : null;
}

function build(
  drafts: readonly Draft[],
  shape: Pick<Shape, 'size' | 'steps'>,
  bag: readonly string[],
  random: () => number,
  isOwn = false,
): Pick<Puzzle, 'size' | 'cells' | 'entries'> | null {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const board = place(shape.size, drafts, shape.steps, random);
    const cells = board && fill(shape.size, board.cells, drafts, bag, random, isOwn);
    if (!board || !cells) continue;
    const entries = drafts.map((draft) => ({ ...draft, line: board.lines.get(draft)! }));
    return { size: shape.size, cells, entries };
  }
  return null;
}

/** Every theme as letters, made once for a page. */
export type Words = { themes: readonly (readonly Draft[])[]; bag: readonly string[] };

export function readPack(pack: WordPack, lang: string): Words {
  const themes = pack.themes.map(({ words }) =>
    words.map((word) => {
      const text = capitals(word, lang);
      return { text, letters: lettersOf(text) };
    }),
  );
  return { themes, bag: themes.flat(2).flatMap(({ letters }) => letters) };
}

/** The same kind and seed give the same puzzle in one language, for ever. */
export function createPuzzle(words: Words, kind: number, seed: number): Puzzle {
  const { size, count, steps } = shapes[levelOf(kind)];
  const theme = themeOf(kind);
  const source = theme === MIXED ? words.themes.flat() : words.themes[theme];
  const random = createRandom(seed);
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const drafts: Draft[] = [];
    for (const draft of shuffled(source, random)) {
      if (drafts.length === count) break;
      if (draft.letters.length > size) continue;
      if (!drafts.some(({ letters }) => clashes(letters, draft.letters))) drafts.push(draft);
    }
    const board = build(drafts, { size, steps }, words.bag, random);
    if (board) return { kind, seed, ...board };
  }
  throw new RangeError('These words do not fit on the board.');
}

export type WordProblem = { reason: 'few' | 'many' | 'length' | 'room'; text?: string };
export class WordError extends RangeError {
  readonly problem: WordProblem;
  constructor(problem: WordProblem) {
    super(
      {
        few: 'Give at least two different words.',
        many: `Give at most ${MAX_WORDS} words.`,
        length: `A word needs 2 to ${MAX_LETTERS} letters: ${problem.text}`,
        room: 'These words do not fit on one board.',
      }[problem.reason],
    );
    this.problem = problem;
  }
}

/** Read a player's own words, each once. */
export function readWords(texts: readonly string[], lang: string): Draft[] {
  const known = new Map<string, Draft>();
  for (const typed of texts) {
    if (!typed.trim()) continue;
    const text = capitals(typed, lang);
    const letters = lettersOf(text);
    if (text.length > MAX_TEXT || letters.length < 2 || letters.length > MAX_LETTERS) {
      throw new WordError({ reason: 'length', text: typed.trim().slice(0, MAX_TEXT) });
    }
    if (!known.has(keyOf(letters))) known.set(keyOf(letters), { text, letters });
  }
  if (known.size < 2) throw new WordError({ reason: 'few' });
  if (known.size > MAX_WORDS) throw new WordError({ reason: 'many' });
  return [...known.values()];
}

/**
 * Make a puzzle from a player's own words. The board grows when they need more room. `bag` has the
 * letters of the page's language, which are used when the words are written with them too.
 */
export function createOwn(
  texts: readonly string[],
  level: number,
  seed: number,
  lang: string,
  bag: readonly string[] = [],
): Puzzle {
  const drafts = readWords(texts, lang);
  const own = drafts.flatMap(({ letters }) => letters);
  const known = new Set(bag);
  const isSameScript = own.filter((letter) => known.has(letter)).length * 2 > own.length;
  const letters = isSameScript ? [...bag, ...own] : own;
  const random = createRandom(seed);
  const { size: least, steps } = shapes[level];
  const longest = Math.max(...drafts.map((draft) => draft.letters.length));
  for (let size = Math.max(least, longest); size <= MAX_BOARD; size++) {
    const board = build(drafts, { size, steps }, letters, random, true);
    if (board) return { kind: -1, seed: 0, ...board };
  }
  throw new WordError({ reason: 'room' });
}

/** Whether this word stands on the line, read either way. */
function standsOn(puzzle: Puzzle, word: number, line: Line): boolean {
  const cells = cellsAlong(puzzle.size, line);
  if (!cells || !puzzle.entries[word]) return false;
  const read = cells.map((cell) => puzzle.cells[cell]);
  return [keyOf(read), turned(read)].includes(keyOf(puzzle.entries[word].letters));
}

/**
 * The word that stands on this line, or -1. Of two words that are each other backwards, such as
 * "was" and "saw", it is the one that was put there, unless that one is found already.
 */
export function wordAt(puzzle: Puzzle, line: Line, marks: Marks = []): number {
  const [from, to] = line;
  const open = [...puzzle.entries.keys()].filter(
    (word) => standsOn(puzzle, word, line) && !marks.some((found) => found.word === word),
  );
  const isOwn = (word: number) => {
    const own = puzzle.entries[word].line;
    return own.includes(from) && own.includes(to);
  };
  return open.find(isOwn) ?? open[0] ?? -1;
}

/** Mark the word on this line. Null when there is none or it is found already. */
export function find(puzzle: Puzzle, marks: Marks, line: Line): Marks | null {
  const word = wordAt(puzzle, line, marks);
  return word < 0 ? null : [...marks, { word, line }];
}

export const noMarks = (): Marks => [];
export const isSolved = (puzzle: Puzzle, marks: Marks): boolean =>
  marks.length === puzzle.entries.length;

export const packMarks = (marks: Marks): string =>
  marks.map(({ word, line }) => [word, ...line].join('.')).join('-');

/** Read stored marks. Null when one of them is not a word of this puzzle. */
export function unpackMarks(puzzle: Puzzle, text: string): Marks | null {
  const marks: Found[] = [];
  for (const part of text ? text.split('-') : []) {
    if (!/^\d{1,2}(\.\d{1,3}){2}$/.test(part)) return null;
    const [word, from, to] = part.split('.').map(Number);
    const isKnown = marks.some((found) => found.word === word);
    if (isKnown || !standsOn(puzzle, word, [from, to])) return null;
    marks.push({ word, line: [from, to] });
  }
  return marks;
}

/** The next word of the list that is not found yet, and where it lies. */
export function hintFor(puzzle: Puzzle, marks: Marks): Hint | null {
  const found = new Set(marks.map(({ word }) => word));
  const word = puzzle.entries.findIndex((_, index) => !found.has(index));
  return word < 0 ? null : { word, line: puzzle.entries[word].line };
}
