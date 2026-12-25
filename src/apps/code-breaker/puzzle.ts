import { challengeFragment } from '../../lib/game/solo-saves.ts';
import type { SoloRules } from '../../lib/game/use-solo-puzzle.ts';
import {
  createPuzzle,
  hintFor,
  isCode,
  isSame,
  isSolved,
  kindOf,
  kinds,
  MAX_GUESSES,
  seedFor,
  startMarks,
  type Code,
  type Draft,
  type Hint,
  type Marks,
  type Puzzle,
} from './rules.ts';

/** 25 December 2026 is code 1. */
const FIRST_DAY = Date.UTC(2026, 11, 25) / 86_400_000;

/** The same code for everyone on the same calendar day, hard at the weekend. */
export function dailyPuzzleOf(day: number): { kind: number; seed: number } {
  // Day 0, 1 January 1970, was a Thursday; day 4 was the first Monday.
  const isWeekend = (((day + 3) % 7) + 7) % 7 > 4;
  // Spread the seeds: they must not look like the numbers of neighbouring days.
  const seed = Math.imul(day, 0x9e3779b1) >>> 0;
  return { kind: kindOf(isWeekend ? 'hard' : 'medium'), seed };
}

export const dailyNumber = (day: number): number => Math.max(1, day - FIRST_DAY + 1);

/** The guesses with commas between them, and after a dot the row that is being filled in. */
export const packMarks = ({ guesses, draft }: Marks): string =>
  `${guesses.map((guess) => guess.join('')).join()}.${draft.map((symbol) => symbol ?? '-').join('')}`;

const readRow = (text: string): Draft =>
  [...text].map((sign) => (sign === '-' ? null : /\d/.test(sign) ? Number(sign) : -1));

/** The stored marks, or null when they do not fit this puzzle. */
export function unpackMarks({ kind, code }: Puzzle, text: string): Marks | null {
  const [before, row, ...more] = text.split('.');
  if (row === undefined || more.length) return null;
  const guesses = before ? before.split(',').map(readRow) : [];
  if (guesses.length > MAX_GUESSES || !guesses.every((guess) => isCode(kind, guess))) return null;
  // The right code ends the game, so nothing can come after it.
  if ((guesses as Code[]).slice(0, -1).some((guess) => isSame(guess, code))) return null;
  const draft = readRow(row);
  const { places, symbols, repeats } = kinds[kind];
  const filled = draft.filter((symbol) => symbol !== null);
  const isDraft =
    draft.length === places &&
    filled.every((symbol) => symbol >= 0 && symbol < symbols) &&
    (repeats || new Set(filled).size === filled.length);
  return isDraft ? { guesses: guesses as Code[], draft } : null;
}

export const LINK_PREFIX = '#c=';

/** A link to a code that the player has made: nobody has solved it, so all counts are 0. */
export const madeFragment = (kind: number, code: Code, from: number): string =>
  challengeFragment(LINK_PREFIX, {
    kind,
    seed: seedFor(kind, code, from),
    time: 0,
    hints: 0,
    turns: 0,
  });

export const codeBreaker: SoloRules<Puzzle, Marks, Hint> = {
  storageKey: 'lumi.webgames.code-breaker.v1',
  linkPrefix: LINK_PREFIX,
  kindCount: kinds.length,
  first: { kind: 0, seed: 1 },
  dailyOf: dailyPuzzleOf,
  create: createPuzzle,
  start: startMarks,
  pack: packMarks,
  unpack: unpackMarks,
  isSolved,
  hintFor,
  applyHint: (_, { after }) => after,
  turnsOf: ({ guesses }) => guesses.length,
};
