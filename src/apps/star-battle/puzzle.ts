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

/** 25 December 2026 is puzzle 1. */
const FIRST_DAY = Date.UTC(2026, 11, 25) / 86_400_000;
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

/** One digit for each cell: 0 for nothing, 1 for a cross, 2 for a star. */
export const packMarks = (marks: Marks): string => marks.join('');

/** The stored marks, or null when they do not fit this puzzle. */
export function unpackMarks(puzzle: Puzzle, text: string): Marks | null {
  return text.length === puzzle.areas.length && /^[012]*$/.test(text) ? [...text].map(Number) : null;
}

export const LINK_PREFIX = '#b=';

export const starBattle: SoloRules<Puzzle, Marks, Hint> = {
  storageKey: 'lumi.webgames.star-battle.v1',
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
