import { packMarks, unpackMarks as unpack, type Marks } from '../../lib/game/digit-marks.ts';
import type { SoloRules } from '../../lib/game/use-solo-puzzle.ts';
import {
  createPuzzle,
  hintFor,
  isSolved,
  kindOf,
  kinds,
  startMarks,
  write,
  type Hint,
  type Kind,
  type Puzzle,
} from './rules.ts';

/** 1 January 2027 is puzzle 1. */
const FIRST_DAY = Date.UTC(2027, 0, 1) / 86_400_000;
const DAILY_SIZE = 9;

/** The same puzzle for everyone on the same calendar day, hard at the weekend. */
export function dailyPuzzleOf(day: number): { kind: Kind; seed: number } {
  // Day 0, 1 January 1970, was a Thursday; day 4 was the first Monday.
  const isWeekend = (((day + 3) % 7) + 7) % 7 > 4;
  // Spread the seeds: they must not look like the numbers of neighbouring days.
  const seed = Math.imul(day, 0x9e3779b1) >>> 0;
  return { kind: kindOf(DAILY_SIZE, isWeekend ? 'hard' : 'easy'), seed };
}

export const dailyNumber = (day: number): number => Math.max(1, day - FIRST_DAY + 1);

/** The stored marks, or null when they do not fit this puzzle or a given digit is not there. */
export function unpackMarks(
  { size, givens }: Pick<Puzzle, 'size' | 'givens'>,
  text: string,
): Marks | null {
  const marks = unpack(givens.length, text, size);
  const isWhole = marks?.digits.every((digit, cell) => !givens[cell] || digit === givens[cell]);
  return isWhole ? marks : null;
}

export const LINK_PREFIX = '#j=';

/** Carrying out a hint needs the areas of the puzzle, so the hint brings the marks after it. */
export type ReadyHint = Hint & { after: Marks };

export function readyHint(puzzle: Puzzle, marks: Marks): ReadyHint | null {
  const hint = hintFor(puzzle, marks);
  return hint && { ...hint, after: write(puzzle, marks, hint.cell, hint.digit) };
}

export const jigsawSudoku: SoloRules<Puzzle, Marks, ReadyHint> = {
  storageKey: 'lumi.webgames.jigsaw-sudoku.v1',
  linkPrefix: LINK_PREFIX,
  kindCount: kinds.length,
  first: { kind: 0, seed: 1 },
  dailyOf: dailyPuzzleOf,
  create: createPuzzle,
  start: startMarks,
  pack: packMarks,
  unpack: unpackMarks,
  isSolved,
  hintFor: readyHint,
  applyHint: (_, { after }) => after,
};
