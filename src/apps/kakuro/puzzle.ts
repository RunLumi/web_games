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
  type Marks,
  type Puzzle,
} from './rules.ts';
import { EVERY_DIGIT } from './solver.ts';

/** 25 December 2026 is puzzle 1. */
const FIRST_DAY = Date.UTC(2026, 11, 25) / 86_400_000;
const DAILY_WIDTH = 8;

/** The same puzzle for everyone on the same calendar day, hard at the weekend. */
export function dailyPuzzleOf(day: number): { kind: Kind; seed: number } {
  // Day 0, 1 January 1970, was a Thursday; day 4 was the first Monday.
  const isWeekend = (((day + 3) % 7) + 7) % 7 > 4;
  // Spread the seeds: they must not look like the numbers of neighbouring days.
  const seed = Math.imul(day, 0x9e3779b1) >>> 0;
  return { kind: kindOf(DAILY_WIDTH, isWeekend ? 'hard' : 'easy'), seed };
}

export const dailyNumber = (day: number): number => Math.max(1, day - FIRST_DAY + 1);

/** One digit for each cell, and after a dot two signs for the notes of each cell, if there are any. */
export function packMarks({ digits, notes }: Marks): string {
  const written = digits.join('');
  if (!notes.some(Boolean)) return written;
  return `${written}.${notes.map((note) => note.toString(36).padStart(2, '0')).join('')}`;
}

/** The stored marks, or null when they do not fit this puzzle. */
export function unpackMarks({ cells }: Pick<Puzzle, 'cells'>, text: string): Marks | null {
  const [written, small, ...more] = text.split('.');
  if (more.length || written.length !== cells.length || !/^\d*$/.test(written)) return null;
  const digits = [...written].map(Number);
  if (small === undefined) return { digits, notes: cells.map(() => 0) };
  if (small.length !== cells.length * 2 || !/^[0-9a-z]*$/.test(small)) return null;
  const notes = cells.map((_, cell) => Number.parseInt(small.slice(cell * 2, cell * 2 + 2), 36));
  return notes.every((note) => note <= EVERY_DIGIT) ? { digits, notes } : null;
}

export const LINK_PREFIX = '#k=';

/** Carrying out a hint needs the sums of the puzzle, so the hint brings the marks after it. */
export type ReadyHint = Hint & { after: Marks };

export function readyHint(puzzle: Puzzle, marks: Marks): ReadyHint | null {
  const hint = hintFor(puzzle, marks);
  return hint && { ...hint, after: write(puzzle, marks, hint.cell, hint.digit) };
}

export const kakuro: SoloRules<Puzzle, Marks, ReadyHint> = {
  storageKey: 'lumi.webgames.kakuro.v1',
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
