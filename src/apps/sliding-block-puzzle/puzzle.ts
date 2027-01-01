import type { SoloRules } from '../../lib/game/use-solo-puzzle.ts';
import { MAX_COUNT } from '../../lib/game/solo-saves.ts';
import { readBoard } from './board-text.ts';
import { boardTexts } from './boards.ts';
import {
  boatsIn,
  hintFor,
  isSolved,
  MAX_EARLIER,
  MAX_TRAIL,
  movesOf,
  shortestWay,
  slide,
  startMarks,
  type Hint,
  type Marks,
  type Puzzle,
  type Step,
} from './rules.ts';

/** A level is a place in this list. */
export const levels = ['easy', 'medium', 'hard'] as const;
export type Level = (typeof levels)[number];
export const boardsOf: readonly (readonly string[])[] = boardTexts.map((text) => text.split(' '));

/** 1 January 2027 is puzzle 1. */
const FIRST_DAY = Date.UTC(2027, 0, 1) / 86_400_000;
const DAILY_LEVEL = levels.indexOf('medium');
/** It shares no factor with the number of boards, so every board comes once before one comes again. */
const DAILY_STEP = 187;

/** Any seed names a board. Changing this, or a board, changes every link already sent. */
export function createPuzzle(kind: number, seed: number): Puzzle {
  const boards = boardsOf[kind];
  if (!boards) throw new RangeError('This level does not exist.');
  return { kind, seed, ...readBoard(boards[seed % boards.length]) };
}

/** The same board for everyone on the same calendar day. Always one level, so days can be compared. */
export const dailyPuzzleOf = (day: number): { kind: number; seed: number } => ({
  kind: DAILY_LEVEL,
  seed: (day * DAILY_STEP) % boardsOf[DAILY_LEVEL].length,
});

export const dailyNumber = (day: number): number => Math.max(1, day - FIRST_DAY + 1);

const SIGNS = 36;

/** The place of every boat, the number of earlier moves, and a boat and its old place for each move. */
export const packMarks = ({ places, trail, earlier }: Marks): string =>
  `${places.join('')}.${earlier}.${trail.map(([boat, from]) => boat.toString(SIGNS) + from).join('')}`;

/** The stored marks, or null when they cannot come from this board. */
export function unpackMarks({ boats, start }: Puzzle, text: string): Marks | null {
  const found = /^([0-4]+)\.(\d{1,5})\.((?:[0-9a-z][0-4])*)$/.exec(text);
  if (!found || found[1].length !== boats.length) return null;
  const places = [...found[1]].map(Number);
  const earlier = Number(found[2]);
  const trail = (found[3].match(/../g) ?? []).map((step): Step => [
    parseInt(step[0], SIGNS),
    Number(step[1]),
  ]);
  if (!boatsIn(boats, places) || earlier > MAX_EARLIER || trail.length > MAX_TRAIL) return null;
  // Backwards, every move must be possible, and all of them together lead to the start.
  let marks: Marks = { places, trail: [], earlier: 0 };
  for (const [boat, from] of trail.toReversed()) {
    if (boat >= boats.length || marks.places[boat] === from) return null;
    const before = slide(boats, { ...marks, trail: [] }, boat, from);
    if (before.places[boat] !== from) return null;
    marks = before;
  }
  const isWhole = marks.places.every((place, boat) => place === start[boat]);
  // The moves before these are not known, but the red boat must still be able to leave.
  const canCome = isWhole || (earlier > 0 && shortestWay(boats, places) !== null);
  return canCome ? { places, trail, earlier } : null;
}

export const LINK_PREFIX = '#b=';

export const slidingBlockPuzzle: SoloRules<Puzzle, Marks, Hint> = {
  storageKey: 'lumi.webgames.sliding-block-puzzle.v1',
  linkPrefix: LINK_PREFIX,
  kindCount: levels.length,
  first: { kind: 0, seed: 0 },
  dailyOf: dailyPuzzleOf,
  create: createPuzzle,
  start: startMarks,
  pack: packMarks,
  unpack: unpackMarks,
  isSolved,
  hintFor,
  applyHint: (_, hint) => hint.after,
  // A link holds no larger number.
  // Boards need different numbers of moves, so the best one of a level would say nothing.
  hasBest: false,
  turnsOf: (marks) => Math.min(MAX_COUNT, movesOf(marks)),
};
