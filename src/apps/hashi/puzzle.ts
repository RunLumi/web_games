import type { SoloRules } from '../../lib/game/use-solo-puzzle.ts';
import {
  applyHint,
  createPuzzle,
  hintFor,
  isBlocked,
  isSolved,
  kindOf,
  kinds,
  mostOn,
  startBridges,
  type Bridges,
  type Hint,
  type Kind,
  type Puzzle,
} from './rules.ts';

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

/** One digit for each place where bridges fit: 0, 1 or 2 bridges. */
export const packBridges = (bridges: Bridges): string => bridges.join('');

/** The stored bridges, or null when they could not have been built on this puzzle. */
export function unpackBridges(puzzle: Puzzle, text: string): Bridges | null {
  if (text.length !== puzzle.links.length || !/^[012]*$/.test(text)) return null;
  const bridges = [...text].map(Number);
  const canBe = bridges.every(
    (count, link) => !count || (count <= mostOn(puzzle, link) && !isBlocked(puzzle, bridges, link)),
  );
  return canBe ? bridges : null;
}

export const LINK_PREFIX = '#h=';

export const hashi: SoloRules<Puzzle, Bridges, Hint> = {
  storageKey: 'lumi.webgames.hashi.v1',
  linkPrefix: LINK_PREFIX,
  kindCount: kinds.length,
  first: { kind: 0, seed: 1 },
  dailyOf: dailyPuzzleOf,
  create: createPuzzle,
  start: startBridges,
  pack: packBridges,
  unpack: unpackBridges,
  isSolved,
  hintFor,
  applyHint,
};
