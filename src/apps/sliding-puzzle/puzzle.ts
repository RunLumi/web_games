import type { SoloRules } from '../../lib/game/use-solo-puzzle.ts';
import {
  applyHint,
  canBeSolved,
  createPuzzle,
  hintFor,
  isSolved,
  kindOf,
  MAX_MOVES,
  sizes,
  startMarks,
  type Hint,
  type Marks,
  type Puzzle,
} from './rules.ts';

/** 1 January 2027 is puzzle 1. */
const FIRST_DAY = Date.UTC(2027, 0, 1) / 86_400_000;
const DAILY_SIZE = 4;

/** The same board for everyone on the same calendar day. Always one size, so days can be compared. */
export const dailyPuzzleOf = (day: number): { kind: number; seed: number } => ({
  kind: kindOf(DAILY_SIZE),
  // Spread the seeds: they must not look like the numbers of neighbouring days.
  seed: Math.imul(day, 0x9e3779b1) >>> 0,
});

export const dailyNumber = (day: number): number => Math.max(1, day - FIRST_DAY + 1);

/** One sign for each cell, 0 to 9 and then a to o, and after a dot the number of moves. */
export const packMarks = ({ tiles, moves }: Marks): string =>
  `${tiles.map((tile) => tile.toString(36)).join('')}.${moves}`;

/** The stored marks, or null when they are no board of this size that can be finished. */
export function unpackMarks({ size }: Pick<Puzzle, 'size'>, text: string): Marks | null {
  const found = /^([0-9a-o]+)\.(\d{1,5})$/.exec(text);
  if (!found || found[1].length !== size * size) return null;
  const tiles = [...found[1]].map((sign) => parseInt(sign, 36));
  const isWhole = new Set(tiles).size === tiles.length && Math.max(...tiles) < tiles.length;
  const moves = Number(found[2]);
  return isWhole && moves <= MAX_MOVES && canBeSolved(size, tiles) ? { tiles, moves } : null;
}

export const LINK_PREFIX = '#s=';

export const slidingPuzzle: SoloRules<Puzzle, Marks, Hint> = {
  storageKey: 'lumi.webgames.sliding-puzzle.v1',
  linkPrefix: LINK_PREFIX,
  kindCount: sizes.length,
  first: { kind: 0, seed: 1 },
  dailyOf: dailyPuzzleOf,
  create: createPuzzle,
  start: startMarks,
  pack: packMarks,
  unpack: unpackMarks,
  isSolved,
  hintFor,
  applyHint: (marks, hint) => applyHint(Math.sqrt(marks.tiles.length), marks, hint),
};
