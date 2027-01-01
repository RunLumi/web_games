import type { SoloRules } from '../../lib/game/use-solo-puzzle.ts';
import {
  applyHint,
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

/** One digit for each cell: 0 for nothing, 1 for grass, 2 for a tent. */
export const packMarks = (marks: Marks): string => marks.join('');

/** The stored marks, or null when they do not fit this puzzle and its trees. */
export function unpackMarks(
  { size, trees }: Pick<Puzzle, 'size' | 'trees'>,
  text: string,
): Marks | null {
  if (text.length !== size * size || !/^[012]*$/.test(text)) return null;
  const marks = [...text].map(Number);
  return trees.every((tree) => marks[tree] === 0) ? marks : null;
}

export const LINK_PREFIX = '#t=';

export const tentsAndTrees: SoloRules<Puzzle, Marks, Hint> = {
  storageKey: 'lumi.webgames.tents-and-trees.v1',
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
  applyHint,
};
