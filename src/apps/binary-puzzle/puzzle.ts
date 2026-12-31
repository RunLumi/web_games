import type { SoloRules } from '../../lib/game/use-solo-puzzle.ts';
import {
  createPuzzle,
  hintFor,
  isSolved,
  kindOf,
  kinds,
  startMarks,
  type Hint,
  type Kind,
  type Marks,
  type Puzzle,
} from './rules.ts';
import type { Bit } from './solver.ts';

/** 1 January 2027 is puzzle 1. */
const FIRST_DAY = Date.UTC(2027, 0, 1) / 86_400_000;
const DAILY_SIZE = 8;

/** The same puzzle for everyone on the same calendar day, hard at the weekend. */
export function dailyPuzzleOf(day: number): { kind: Kind; seed: number } {
  // Day 0, 1 January 1970, was a Thursday; day 4 was the first Monday.
  const isWeekend = (((day + 3) % 7) + 7) % 7 > 4;
  // Spread the seeds: they must not look like the numbers of neighbouring days.
  const seed = Math.imul(day, 0x9e3779b1) >>> 0;
  return { kind: kindOf(DAILY_SIZE, isWeekend ? 'hard' : 'easy'), seed };
}

export const dailyNumber = (day: number): number => Math.max(1, day - FIRST_DAY + 1);

/** One sign for each cell: 0, 1, or a dot while it is empty. */
export const packMarks = (marks: Marks): string => marks.map((bit) => (bit < 0 ? '.' : bit)).join('');

/** The stored marks, or null when they do not fit this puzzle and the cells it starts with. */
export function unpackMarks({ givens }: Pick<Puzzle, 'givens'>, text: string): Marks | null {
  if (text.length !== givens.length || !/^[01.]*$/.test(text)) return null;
  const marks = [...text].map((sign): Bit => (sign === '.' ? -1 : sign === '0' ? 0 : 1));
  return givens.every((given, cell) => given < 0 || given === marks[cell]) ? marks : null;
}

export const LINK_PREFIX = '#b=';

export const binaryPuzzle: SoloRules<Puzzle, Marks, Hint> = {
  storageKey: 'lumi.webgames.binary-puzzle.v1',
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
  applyHint: (marks, { cell, bit }) => marks.with(cell, bit),
};
