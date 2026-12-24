import { createRandom } from '../../lib/game/random.ts';
import {
  cornersOf,
  deduce,
  isFull,
  missingShips,
  nextStep,
  pieceIn,
  runsOf,
  SHIP,
  sidesOf,
  startMarks,
  UNKNOWN,
  WATER,
  type Clues,
  type Given,
  type Mark,
  type Reach,
  type Reason,
  type Step,
} from './solver.ts';

/** The order of both lists is part of every link already sent: only ever add to the end. */
export const sizes = [6, 8, 10] as const;
export type Size = (typeof sizes)[number];
export const levels = ['easy', 'medium', 'hard'] as const;
export type Level = (typeof levels)[number];
export type Setup = { size: Size; level: Level };

export const fleets: Readonly<Record<Size, readonly number[]>> = {
  6: [3, 2, 2, 1, 1, 1],
  8: [4, 3, 3, 2, 2, 1, 1, 1],
  10: [4, 3, 3, 2, 2, 2, 1, 1, 1, 1],
};

export type Puzzle = Clues & Setup & { seed: number; answer: readonly Mark[] };
export type Hint = Omit<Step, 'reason'> & { reason: Reason | 'wrong' };

const reachOf: Readonly<Record<Level, Reach>> = { easy: 1, medium: 2, hard: 3 };
/** After this many seas the last one is used, even when it is easier than asked. */
const MAX_TRIES = 40;

export const isSize = (value: unknown): value is Size => sizes.includes(value as Size);
export const isLevel = (value: unknown): value is Level => levels.includes(value as Level);
export const isSeed = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 0xffff_ffff;

type Random = () => number;

function shuffled(count: number, random: Random): number[] {
  const order = Array.from({ length: count }, (_, index) => index);
  for (let last = count - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1));
    [order[last], order[other]] = [order[other], order[last]];
  }
  return order;
}

/** Ships that never touch, not even at a corner. */
function placeFleet(size: Size, random: Random): number[][] {
  for (;;) {
    const taken = new Set<number>();
    const ships: number[][] = [];
    for (const length of fleets[size]) {
      const places: number[][] = [];
      for (let start = 0; start < size * size; start++) {
        for (const isDown of length === 1 ? [false] : [false, true]) {
          const from = isDown ? Math.floor(start / size) : start % size;
          if (from + length > size) continue;
          const ship = Array.from({ length }, (_, step) => start + step * (isDown ? size : 1));
          if (!ship.some((cell) => taken.has(cell))) places.push(ship);
        }
      }
      if (!places.length) break;
      const ship = places[Math.floor(random() * places.length)];
      ships.push(ship);
      for (const cell of ship) {
        for (const other of [cell, ...cornersOf(size, cell), ...sidesOf(size, cell)]) taken.add(other);
      }
    }
    if (ships.length === fleets[size].length) return ships;
  }
}

function hideFleet({ size, level }: Setup, random: Random): Clues & { answer: Mark[] } {
  const reach = reachOf[level];
  const ships = placeFleet(size, random);
  const answer = Array.from({ length: size * size }, (): Mark => WATER);
  for (const cell of ships.flat()) answer[cell] = SHIP;
  const countShips = (cells: number[]) => cells.filter((cell) => answer[cell] === SHIP).length;
  const indexes = Array.from({ length: size }, (_, index) => index);
  const clues = {
    size,
    fleet: fleets[size],
    rows: indexes.map((row) => countShips(indexes.map((column) => row * size + column))),
    columns: indexes.map((column) => countShips(indexes.map((row) => row * size + column))),
  };
  const givenAt = (cell: number): Given => {
    const ship = ships.find((cells) => cells.includes(cell));
    return { cell, piece: ship ? pieceIn(size, ship, cell) : 'water' };
  };

  // Show a square only where the deductions stop, so each one opens the way.
  let givens: Given[] = [];
  let marks = deduce({ ...clues, givens }, reach);
  for (const cell of shuffled(size * size, random)) {
    if (isFull(marks)) break;
    if (marks[cell] !== UNKNOWN) continue;
    givens = [...givens, givenAt(cell)];
    marks = deduce({ ...clues, givens }, reach, marks.with(cell, answer[cell]));
  }
  // Later squares can make earlier ones needless.
  for (const given of givens) {
    const fewer = givens.filter((other) => other !== given);
    if (isFull(deduce({ ...clues, givens: fewer }, reach))) givens = fewer;
  }
  return { ...clues, givens: givens.sort((a, b) => a.cell - b.cell), answer };
}

/** The same setup and seed always give the same puzzle, which has exactly one answer. */
export function createPuzzle({ size, level }: Setup, seed: number): Puzzle {
  if (!isSize(size)) throw new RangeError('The size must be 6, 8 or 10.');
  if (!isLevel(level)) throw new RangeError('The level must be easy, medium or hard.');
  if (!isSeed(seed)) throw new RangeError('The seed must be an unsigned 32-bit integer.');
  const random = createRandom(seed);
  const easier = (reachOf[level] - 1) as 0 | Reach;
  for (let tries = 1; ; tries++) {
    const puzzle = hideFleet({ size, level }, random);
    const isTooEasy = easier > 0 && isFull(deduce(puzzle, easier as Reach));
    if (!isTooEasy || tries === MAX_TRIES) return { ...puzzle, size, level, seed };
  }
}

export const isGiven = (puzzle: Clues, cell: number): boolean =>
  puzzle.givens.some((given) => given.cell === cell);

/** Put one mark on several squares. Squares shown from the start never change. */
export function mark(
  puzzle: Clues,
  marks: readonly Mark[],
  cells: readonly number[],
  value: Mark,
): readonly Mark[] {
  if (cells.some((cell) => !Number.isInteger(cell) || !(cell in marks))) {
    throw new RangeError('No such square.');
  }
  const open = new Set(cells.filter((cell) => !isGiven(puzzle, cell) && marks[cell] !== value));
  return open.size ? marks.map((old, cell) => (open.has(cell) ? value : old)) : marks;
}

/** Water is optional: the puzzle is solved when exactly the ship squares are marked. */
export const isSolved = ({ answer }: Puzzle, marks: readonly Mark[]): boolean =>
  answer.every((value, cell) => (value === SHIP) === (marks[cell] === SHIP));

/** Ship squares that touch at a corner, which no fleet allows. It uses only what the player can see. */
export function clashes({ size }: Clues, marks: readonly Mark[]): Set<number> {
  return new Set(
    marks.flatMap((value, cell) =>
      value === SHIP && cornersOf(size, cell).some((corner) => marks[corner] === SHIP) ? [cell] : [],
    ),
  );
}

/** Marks with water added where a full row or column leaves no other choice. */
function withFullLines({ size, rows, columns }: Clues, marks: readonly Mark[]): Mark[] {
  const inRow = rows.map(() => 0);
  const inColumn = columns.map(() => 0);
  marks.forEach((value, cell) => {
    if (value !== SHIP) return;
    inRow[Math.floor(cell / size)]++;
    inColumn[cell % size]++;
  });
  return marks.map((value, cell) => {
    const row = Math.floor(cell / size);
    const column = cell % size;
    const isRestWater = inRow[row] >= rows[row] || inColumn[column] >= columns[column];
    return value === UNKNOWN && isRestWater ? WATER : value;
  });
}

/** For each ship of the fleet, whether the player has marked a whole ship of that length. */
export function foundShips(puzzle: Clues, marks: readonly Mark[]): boolean[] {
  const known = withFullLines(puzzle, marks);
  const missing = missingShips(puzzle, known);
  if (!missing) return puzzle.fleet.map(() => false);
  const left = [...missing];
  // Missing ships are matched from the end, so the found ones of a length come first.
  return puzzle.fleet
    .toReversed()
    .map((length) => {
      const index = left.indexOf(length);
      if (index >= 0) left.splice(index, 1);
      return index < 0;
    })
    .toReversed();
}

/** Which part of a ship to draw on each marked square, as far as the marks show it. */
export function piecesOf(puzzle: Clues, marks: readonly Mark[]): Map<number, Given['piece']> {
  const drawn = new Map(
    runsOf(puzzle.size, marks).flatMap((run) =>
      run.map((cell) => [cell, pieceIn(puzzle.size, run, cell)] as const),
    ),
  );
  for (const { cell, piece } of puzzle.givens) drawn.set(cell, piece);
  return drawn;
}

/** The next useful thing to know: a wrong mark first, then the simplest deduction. */
export function hintFor(puzzle: Puzzle, marks: readonly Mark[]): Hint | null {
  if (isSolved(puzzle, marks)) return null;
  const { answer } = puzzle;
  const wrong = marks.findIndex((value, cell) => value !== UNKNOWN && value !== answer[cell]);
  if (wrong >= 0) return { reason: 'wrong', mark: answer[wrong] as Mark, cells: [wrong], because: [] };
  const step = nextStep(puzzle, marks);
  if (step) return step;
  const cell = marks.indexOf(UNKNOWN);
  return { reason: 'try', mark: answer[cell] as Mark, cells: [cell], because: [cell] };
}

export { startMarks };
