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
import { everyDigit } from './solver.ts';

/** 31 December 2026 is puzzle 1. */
const FIRST_DAY = Date.UTC(2026, 11, 31) / 86_400_000;
const DAILY_SIZE = 6;

/** The same puzzle for everyone on the same calendar day, hard at the weekend. */
export function dailyPuzzleOf(day: number): { kind: Kind; seed: number } {
  // Day 0, 1 January 1970, was a Thursday; day 4 was the first Monday.
  const isWeekend = (((day + 3) % 7) + 7) % 7 > 4;
  // Spread the seeds: they must not look like the numbers of neighbouring days.
  const seed = Math.imul(day, 0x9e3779b1) >>> 0;
  return { kind: kindOf(DAILY_SIZE, isWeekend ? 'hard' : 'easy'), seed };
}

export const dailyNumber = (day: number): number => Math.max(1, day - FIRST_DAY + 1);

/** One digit for each cell, and after a dot two signs for the notes of each cell, if there are any. */
export function packMarks({ digits, notes }: Marks): string {
  const written = digits.join('');
  if (!notes.some(Boolean)) return written;
  return `${written}.${notes.map((note) => note.toString(36).padStart(2, '0')).join('')}`;
}

/** The stored marks, or null when they do not fit this puzzle and the digits it starts with. */
export function unpackMarks(puzzle: Pick<Puzzle, 'size' | 'givens'>, text: string): Marks | null {
  const { size, givens } = puzzle;
  const [written, small, ...more] = text.split('.');
  if (more.length || written.length !== givens.length || !/^\d*$/.test(written)) return null;
  const digits = [...written].map(Number);
  if (digits.some((digit, cell) => digit > size || (givens[cell] && digit !== givens[cell]))) {
    return null;
  }
  if (small === undefined) return { digits, notes: givens.map(() => 0) };
  if (small.length !== givens.length * 2 || !/^[0-9a-z]*$/.test(small)) return null;
  const notes = givens.map((_, cell) => Number.parseInt(small.slice(cell * 2, cell * 2 + 2), 36));
  return notes.every((note) => note <= everyDigit(size)) ? { digits, notes } : null;
}

export const LINK_PREFIX = '#f=';

/** Carrying out a hint needs the size of the puzzle, so the hint brings the marks after it. */
export type ReadyHint = Hint & { after: Marks };

export function readyHint(puzzle: Puzzle, marks: Marks): ReadyHint | null {
  const hint = hintFor(puzzle, marks);
  return hint && { ...hint, after: write(puzzle, marks, hint.cell, hint.digit) };
}

export const futoshiki: SoloRules<Puzzle, Marks, ReadyHint> = {
  storageKey: 'lumi.webgames.futoshiki.v1',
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
