import { createRandom } from '../../lib/game/random.ts';
import {
  CLOSED,
  deduce,
  FLAG,
  neighbours,
  spread,
  stepsOf,
  type Field,
  type Reach,
  type Reason,
  type Seen,
  type Step,
} from './solver.ts';

/** The order of both lists is part of every link already sent: only ever add to the end. */
export const sizes = ['9x9', '9x16', '16x16', '16x30'] as const;
export type Size = (typeof sizes)[number];
export const levels = ['easy', 'medium', 'hard'] as const;
export type Level = (typeof levels)[number];
export type Setup = { size: Size; level: Level };

/** Columns come first in a name: 9x16 is made for a phone held upright. */
export const shapes: Readonly<Record<Size, { columns: number; rows: number }>> = {
  '9x9': { columns: 9, rows: 9 },
  '9x16': { columns: 9, rows: 16 },
  '16x16': { columns: 16, rows: 16 },
  '16x30': { columns: 16, rows: 30 },
};
export const mineCounts: Readonly<Record<Size, Readonly<Record<Level, number>>>> = {
  '9x9': { easy: 10, medium: 12, hard: 15 },
  '9x16': { easy: 18, medium: 22, hard: 28 },
  '16x16': { easy: 32, medium: 40, hard: 50 },
  '16x30': { easy: 60, medium: 75, hard: 99 },
};

export type Puzzle = Field &
  Setup & {
    seed: number;
    /** The square that is open from the start, with everything around it. */
    start: number;
    isMine: readonly boolean[];
    /** Mines around each square. */
    numbers: readonly number[];
  };
export type Hint = Omit<Step, 'reason'> & { reason: Reason | 'wrong' };

const reachOf: Readonly<Record<Level, Reach>> = { easy: 1, medium: 2, hard: 3 };
/** Mines moved one by one before a field is given up for a new one. */
const MAX_MOVES = 400;
/** After this many fields the last one is used, even when it is easier than asked. */
const MAX_TRIES = 40;

export const isSize = (value: unknown): value is Size => sizes.includes(value as Size);
export const isLevel = (value: unknown): value is Level => levels.includes(value as Level);
export const isSeed = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 0xffff_ffff;

type Random = () => number;
const pick = (from: readonly number[], random: Random) => from[Math.floor(random() * from.length)];

const countMines = (field: Field, isMine: readonly boolean[]) =>
  neighbours(field).map((near) => near.filter((cell) => isMine[cell]).length);

/** Lay the mines, then move those that force a guess until thinking alone clears the field. */
function layMines(field: Field, reach: Reach, random: Random) {
  const cells = Array.from({ length: field.rows * field.columns }, (_, cell) => cell);
  const start = pick(cells, random);
  const clear = new Set([start, ...neighbours(field)[start]]);
  const free = cells.filter((cell) => !clear.has(cell));
  for (let last = free.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1));
    [free[last], free[other]] = [free[other], free[last]];
  }
  const mined = new Set(free.slice(0, field.mines));
  let isMine = cells.map((cell) => mined.has(cell));
  let numbers = countMines(field, isMine);
  let seen = deduce(field, numbers, start, reach);
  const unknown = (view: Seen) => view.filter((value) => value === CLOSED).length;
  for (let moves = 0; unknown(seen) && moves < MAX_MOVES; moves++) {
    const from = pick(
      cells.filter((cell) => isMine[cell] && seen[cell] === CLOSED),
      random,
    );
    const to = pick(
      free.filter((cell) => !isMine[cell]),
      random,
    );
    // Only safe squares can be left; then any mine may be the one to move.
    const moved = isMine.with(from ?? isMine.indexOf(true), false).with(to, true);
    const movedNumbers = countMines(field, moved);
    const movedSeen = deduce(field, movedNumbers, start, reach);
    if (unknown(movedSeen) > unknown(seen)) continue;
    [isMine, numbers, seen] = [moved, movedNumbers, movedSeen];
  }
  return { start, isMine, numbers, isSolvable: !unknown(seen) };
}

/** The same setup and seed always give the same field, which never needs a guess. */
export function createPuzzle({ size, level }: Setup, seed: number): Puzzle {
  if (!isSize(size)) throw new RangeError(`The size must be one of ${sizes.join(', ')}.`);
  if (!isLevel(level)) throw new RangeError('The level must be easy, medium or hard.');
  if (!isSeed(seed)) throw new RangeError('The seed must be an unsigned 32-bit integer.');
  const random = createRandom(seed);
  const field: Field = { ...shapes[size], mines: mineCounts[size][level] };
  const reach = reachOf[level];
  for (let tries = 1; ; tries++) {
    const { isSolvable, ...laid } = layMines(field, reach, random);
    if (!isSolvable) continue;
    const isTooEasy =
      reach > 1 && !deduce(field, laid.numbers, laid.start, (reach - 1) as Reach).includes(CLOSED);
    if (!isTooEasy || tries >= MAX_TRIES) return { ...field, ...laid, size, level, seed };
  }
}

export function startSeen(puzzle: Puzzle): Seen {
  const seen = puzzle.numbers.map(() => CLOSED);
  spread(puzzle, puzzle.numbers, seen, puzzle.start);
  return seen;
}

function checkCell(seen: Seen, cell: number) {
  if (!Number.isInteger(cell) || !(cell in seen)) throw new RangeError('No such square.');
}

/** Put a flag on a closed square or take it away. */
export function toggleFlag(seen: Seen, cell: number): Seen {
  checkCell(seen, cell);
  if (seen[cell] >= 0) return seen;
  return seen.with(cell, seen[cell] === FLAG ? CLOSED : FLAG);
}

/** The squares a tap opens: the square itself, or all around a number that has its flags. */
export function targetsOf(puzzle: Field, seen: Seen, cell: number): readonly number[] {
  checkCell(seen, cell);
  if (seen[cell] === CLOSED) return [cell];
  if (seen[cell] <= 0) return [];
  const near = neighbours(puzzle)[cell];
  const flags = near.filter((other) => seen[other] === FLAG).length;
  return flags === seen[cell] ? near.filter((other) => seen[other] === CLOSED) : [];
}

export type Opened = { seen: Seen; hit: number | null };

/** Open squares. When one of them holds a mine, nothing opens and the mine is named. */
export function openCells(puzzle: Puzzle, seen: Seen, cells: readonly number[]): Opened {
  for (const cell of cells) checkCell(seen, cell);
  const hit = cells.find((cell) => puzzle.isMine[cell] && seen[cell] === CLOSED);
  if (hit !== undefined) return { seen, hit };
  const after = [...seen];
  for (const cell of cells) spread(puzzle, puzzle.numbers, after, cell);
  return { seen: after, hit: null };
}

/** Flags are optional: the field is cleared when every square without a mine is open. */
export const isCleared = ({ isMine }: Puzzle, seen: Seen): boolean =>
  isMine.every((mine, cell) => mine || seen[cell] >= 0);

/** The next useful thing to know: a wrong flag first, then the simplest deduction. */
export function hintFor(puzzle: Puzzle, seen: Seen): Hint | null {
  if (isCleared(puzzle, seen)) return null;
  const wrong = wrongFlag(puzzle, seen);
  if (wrong) return wrong;
  const [step] = stepsOf(puzzle, seen);
  return step ?? null;
}

function wrongFlag({ isMine }: Puzzle, seen: Seen): Hint | null {
  const cell = seen.findIndex((value, index) => value === FLAG && !isMine[index]);
  return cell < 0 ? null : { reason: 'wrong', isSafe: true, cells: [cell], because: [] };
}

/** After a mine: what gave it away, or else what could have been opened instead. */
export function explainMine(puzzle: Puzzle, seen: Seen, hit: number): Hint | null {
  const wrong = wrongFlag(puzzle, seen);
  if (wrong) return wrong;
  const steps = [...stepsOf(puzzle, seen)];
  return steps.find(({ cells, isSafe }) => !isSafe && cells.includes(hit)) ?? steps[0] ?? null;
}

/** Do what a hint says: open its squares, or put flags on them. */
export function applyHint(puzzle: Puzzle, seen: Seen, { cells, isSafe }: Hint): Seen {
  const bare = seen.map((value, cell) => (cells.includes(cell) && value === FLAG ? CLOSED : value));
  if (isSafe) return openCells(puzzle, bare, cells).seen;
  return bare.map((value, cell) => (cells.includes(cell) && value === CLOSED ? FLAG : value));
}

export { CLOSED, FLAG };
