import { decodeLinkState, encodeLinkState } from '../../lib/game/link-state.ts';
import { readChallenge } from '../../lib/game/solo-saves.ts';
import type { OwnRules } from '../../lib/game/use-own-puzzle.ts';
import type { SoloRules } from '../../lib/game/use-solo-puzzle.ts';
import { lettersOf } from '../../lib/game/letters.ts';
import {
  createPuzzle,
  hintFor,
  isSolved,
  kindCount,
  kindOf,
  MAX_LETTERS,
  MAX_TEXT,
  MAX_WORDS,
  MIXED,
  noMarks,
  packMarks,
  placesOf,
  unpackMarks,
  type Hint,
  type Marks,
  type Puzzle,
  type Words,
} from './rules.ts';

/** 1 January 2027 is puzzle 1. */
const FIRST_DAY = Date.UTC(2027, 0, 1) / 86_400_000;
export const dailyNumber = (day: number): number => Math.max(1, day - FIRST_DAY + 1);

/** The same puzzle for everyone in one language on one day: another theme each day, large at the weekend. */
export function dailyPuzzleOf(day: number): { kind: number; seed: number } {
  // Day 0, 1 January 1970, was a Thursday; day 4 was the first Monday.
  const isWeekend = (((day + 3) % 7) + 7) % 7 > 4;
  const theme = ((day % (MIXED + 1)) + MIXED + 1) % (MIXED + 1);
  return { kind: kindOf(theme, isWeekend ? 2 : 1), seed: Math.imul(day, 0x9e3779b1) >>> 0 };
}

/** A ready puzzle with a time to beat. */
export const LINK_PREFIX = '#w=';
/** A puzzle with someone's own words. */
export const OWN_PREFIX = '#o=';

/** How a board is played, whoever made it. */
const roundRules = {
  start: noMarks,
  pack: packMarks,
  unpack: unpackMarks,
  isSolved,
  hintFor,
  // The word of a hint is never found yet: finding it takes the hint away.
  applyHint: (marks: Marks, { word, line }: Hint): Marks => [...marks, { word, line }],
};

export const ownRules: OwnRules<Puzzle, Marks, Hint> = {
  ...roundRules,
  storageKey: 'lumi.webgames.word-search.own.v1',
};

/** Every language has its own words, so it also has its own unfinished puzzles and run of days. */
export const soloRules = (words: Words, lang: string): SoloRules<Puzzle, Marks, Hint> => ({
  storageKey: `lumi.webgames.word-search.v1.${lang}`,
  linkPrefix: LINK_PREFIX,
  kindCount,
  first: { kind: 0, seed: 1 },
  dailyOf: dailyPuzzleOf,
  create: (kind, seed) => createPuzzle(words, kind, seed),
  ...roundRules,
});

export type Own = { title: string; puzzle: Puzzle };
export const MAX_TITLE = 60;
const MIN_SIZE = 8;
const MAX_SIZE = 16;

/** The link holds the finished board, so a later change of the rules never changes a sent puzzle. */
export function ownFragment({ title, puzzle }: Own): string {
  const words = puzzle.entries.map(({ text, line }) => [text, ...line]);
  return OWN_PREFIX + encodeLinkState([title, puzzle.size, puzzle.cells.join(' '), words]);
}

/** Whether a link was meant to open a puzzle here, but cannot. */
export const isDamagedLink = (fragment: string): boolean =>
  (fragment.startsWith(OWN_PREFIX) && !readOwn(fragment)) ||
  (fragment.startsWith(LINK_PREFIX) && !readChallenge(LINK_PREFIX, fragment, kindCount));

/** Read an untrusted link. Null when anything in it is not a puzzle that this page could have made. */
export function readOwn(fragment: string): Own | null {
  if (!fragment.startsWith(OWN_PREFIX)) return null;
  try {
    const value: unknown = decodeLinkState(fragment.slice(OWN_PREFIX.length));
    if (!Array.isArray(value) || value.length !== 4) return null;
    const [title, size, text, words] = value as unknown[];
    if (typeof title !== 'string' || title.length > MAX_TITLE || typeof text !== 'string') return null;
    if (!Number.isInteger(size) || (size as number) < MIN_SIZE || (size as number) > MAX_SIZE)
      return null;
    const cells = text.split(' ');
    if (cells.length !== (size as number) ** 2) return null;
    const isLetter = (cell: string) => {
      const [letter, ...more] = lettersOf(cell);
      return cell.length <= 12 && letter === cell && !more.length;
    };
    if (!cells.every(isLetter)) return null;
    if (!Array.isArray(words) || words.length < 2 || words.length > MAX_WORDS) return null;
    const entries = words.map((entry: unknown) => {
      const [word, from, to] = Array.isArray(entry) ? (entry as unknown[]) : [];
      if (typeof word !== 'string' || word.length > MAX_TEXT) throw new RangeError('Not a word.');
      const letters = lettersOf(word);
      if (letters.length < 2 || letters.length > MAX_LETTERS) throw new RangeError('Not a word.');
      const line = placesOf(size as number, cells, letters).find(
        ([first, last]) => first === from && last === to,
      );
      if (!line) throw new RangeError('The word is not on the board.');
      return { text: word, letters, line };
    });
    if (new Set(entries.map(({ letters }) => letters.join(' '))).size !== entries.length) return null;
    return { title, puzzle: { kind: -1, seed: 0, size: size as number, cells, entries } };
  } catch {
    return null;
  }
}
