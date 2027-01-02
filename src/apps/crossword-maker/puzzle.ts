import { decodeLinkState, encodeLinkState } from '../../lib/game/link-state.ts';
import { readChallenge } from '../../lib/game/solo-saves.ts';
import type { OwnRules } from '../../lib/game/use-own-puzzle.ts';
import type { SoloRules } from '../../lib/game/use-solo-puzzle.ts';
import {
  buildPuzzle,
  createPuzzle,
  hintFor,
  isSolved,
  isSound,
  kindCount,
  MAX_CLUE,
  MAX_LETTERS,
  MAX_SIDE,
  MAX_TEXT,
  MAX_WORDS,
  MIN_LETTERS,
  noMarks,
  packMarks,
  unpackMarks,
  withLetter,
  type Clued,
  type Hint,
  type Marks,
  type Puzzle,
} from './rules.ts';
import { squaresOf } from '../../lib/game/squares.ts';

/** 2 January 2027 is puzzle 1. */
const FIRST_DAY = Date.UTC(2027, 0, 2) / 86_400_000;
export const dailyNumber = (day: number): number => Math.max(1, day - FIRST_DAY + 1);

/** The same puzzle for everyone in one language on one day, and a large one at the weekend. */
export function dailyPuzzleOf(day: number): { kind: number; seed: number } {
  // Day 0, 1 January 1970, was a Thursday; day 4 was the first Monday.
  const isWeekend = (((day + 3) % 7) + 7) % 7 > 4;
  return { kind: isWeekend ? 2 : 1, seed: Math.imul(day, 0x9e3779b1) >>> 0 };
}

/** A ready puzzle with a time to beat. */
export const LINK_PREFIX = '#c=';
/** A puzzle with someone's own words. */
export const OWN_PREFIX = '#o=';

/** The squares of the word that the player is solving, where a hint helps first. */
export type Focus = { current: number[] };

/** How a board is played, whoever made it. */
const roundRules = (focus: Focus) => ({
  start: noMarks,
  pack: packMarks,
  unpack: unpackMarks,
  isSolved,
  hintFor: (puzzle: Puzzle, marks: Marks) => hintFor(puzzle, marks, focus.current),
  applyHint: (marks: Marks, { cell, letter }: Hint) => withLetter(marks, cell, letter),
});

export const ownRules = (focus: Focus): OwnRules<Puzzle, Marks, Hint> => ({
  ...roundRules(focus),
  storageKey: 'lumi.webgames.crossword-maker.own.v1',
});

/** Every language has its own words, so it also has its own unfinished puzzles and run of days. */
export const soloRules = (
  words: readonly Clued[],
  lang: string,
  focus: Focus,
): SoloRules<Puzzle, Marks, Hint> => ({
  ...roundRules(focus),
  storageKey: `lumi.webgames.crossword-maker.v1.${lang}`,
  linkPrefix: LINK_PREFIX,
  kindCount,
  first: { kind: 0, seed: 1 },
  dailyOf: dailyPuzzleOf,
  create: (kind, seed) => createPuzzle(words, kind, seed),
});

/** `lang` is the language of the page it was made on, which decides how letters fill squares. */
export type Own = { title: string; lang: string; puzzle: Puzzle };
export const MAX_TITLE = 60;
const LANGUAGE = /^[a-z]{2,3}(-[a-z0-9]{2,4})?$/i;

/** The link holds where each word lies, so a later change of the layout never changes a sent puzzle. */
export function ownFragment({ title, lang, puzzle }: Own): string {
  const { width, height, entries } = puzzle;
  const words = entries.map(({ text, clue, cells, isDown }) => [text, clue, cells[0], Number(isDown)]);
  return OWN_PREFIX + encodeLinkState([title, lang, width, height, words]);
}

/** Whether a link was meant to open a puzzle here, but cannot. */
export const isDamagedLink = (fragment: string): boolean =>
  (fragment.startsWith(OWN_PREFIX) && !readOwn(fragment)) ||
  (fragment.startsWith(LINK_PREFIX) && !readChallenge(LINK_PREFIX, fragment, kindCount));

const isSide = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_SIDE;
const isText = (value: unknown, most: number): value is string =>
  typeof value === 'string' && value.length <= most;

/** Read an untrusted link. Null when anything in it is not a puzzle that this page could have made. */
export function readOwn(fragment: string): Own | null {
  if (!fragment.startsWith(OWN_PREFIX)) return null;
  try {
    const value: unknown = decodeLinkState(fragment.slice(OWN_PREFIX.length));
    if (!Array.isArray(value) || value.length !== 5) return null;
    const [title, lang, width, height, words] = value as unknown[];
    if (!isText(title, MAX_TITLE) || typeof lang !== 'string' || !LANGUAGE.test(lang)) return null;
    if (!isSide(width) || !isSide(height)) return null;
    if (!Array.isArray(words) || words.length < 2 || words.length > MAX_WORDS) return null;
    const clued: Clued[] = [];
    const spots = words.map((entry: unknown, word) => {
      const [text, clue, first, down] = Array.isArray(entry) ? (entry as unknown[]) : [];
      if (!isText(text, MAX_TEXT * 2) || !isText(clue, MAX_CLUE) || !clue.trim()) {
        throw new RangeError('Not a word with a clue.');
      }
      const letters = squaresOf(text, lang);
      const { length } = letters;
      if (length < MIN_LETTERS || length > MAX_LETTERS) throw new RangeError('Not a word.');
      if (!Number.isInteger(first) || (down !== 0 && down !== 1)) throw new RangeError('No place.');
      const row = Math.floor((first as number) / width);
      const column = (first as number) - row * width;
      const isDown = down === 1;
      const isInside =
        row >= 0 &&
        (isDown ? row + length : row + 1) <= height &&
        (isDown ? 1 : length) + column <= width;
      if (!isInside) throw new RangeError('The word is not on the board.');
      clued.push({ text, clue, letters });
      return { word, row, column, isDown };
    });
    const puzzle = buildPuzzle(clued, spots, { width, height }, { kind: -1, seed: 0 });
    const isTrue = puzzle.entries.every(({ letters, cells }) =>
      cells.every((cell, at) => puzzle.cells[cell] === letters[at]),
    );
    const isNew = new Set(clued.map(({ letters }) => letters.join(' '))).size === clued.length;
    return isTrue && isNew && isSound(puzzle) ? { title, lang, puzzle } : null;
  } catch {
    return null;
  }
}
