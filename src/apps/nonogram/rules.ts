import { createRandom } from '../../lib/game/random.ts';
import { draw, pictureCount, type Colour, type Random } from './pictures.ts';
import {
  CROSSED,
  cluesOf,
  FILLED,
  nextStep,
  OPEN,
  solveByLines,
  withDoneLines,
  type Clues,
  type Mark,
  type Marks,
  type Step,
} from './solver.ts';

/** The order is part of every link already sent: only ever add to the end. */
export const sizes = [5, 10, 15, 20] as const;
export type Size = (typeof sizes)[number];
export type Puzzle = {
  size: Size;
  seed: number;
  clues: Clues;
  /** The finished picture, with a glaze for each filled square and 0 for the others. */
  picture: readonly Colour[];
};
export type Hint = Omit<Step, 'reason' | 'line'> & {
  reason: Step['reason'] | 'wrong';
  line: Step['line'] | null;
};

/** Squares changed so that thinking is enough, before a drawing is given up for another one. */
const MAX_CHANGES: Readonly<Record<Size, number>> = { 5: 0, 10: 4, 15: 8, 20: 14 };

export const isSize = (value: unknown): value is Size => sizes.includes(value as Size);
export const isSeed = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 0xffff_ffff;

const openCount = (size: number, picture: readonly Colour[]) => {
  const isFilled = picture.map((colour) => colour > 0);
  const known = solveByLines(size, cluesOf(size, isFilled)) ?? [];
  return known.flatMap((mark, cell) => (mark === OPEN ? [cell] : []));
};

/** Change a few squares that would need a guess, or give up. */
function settle(size: Size, drawn: readonly Colour[], random: Random): readonly Colour[] | null {
  let picture = drawn;
  let open = openCount(size, picture);
  for (let changes = 0; open.length; changes++) {
    if (changes >= MAX_CHANGES[size]) return null;
    let best = { picture, open };
    const from = Math.floor(random() * open.length);
    for (let at = 0; at < open.length && best.open.length; at++) {
      const cell = open[(from + at) % open.length];
      const near = [cell - size, cell + size, cell - 1, cell + 1].map((other) => picture[other] ?? 0);
      const colour = picture[cell] ? 0 : (near.find((other) => other > 0) ?? 1);
      const changed = picture.with(cell, colour);
      const left = openCount(size, changed);
      if (left.length < best.open.length) best = { picture: changed, open: left };
    }
    if (best.picture === picture) return null;
    ({ picture, open } = best);
  }
  return picture;
}

/** Which picture a seed draws first. */
const pictureOf = (size: Size, seed: number): number =>
  Math.floor(createRandom(seed)() * pictureCount(size));

/** No size has a number of pictures that shares a factor with this, so every picture gets a turn. */
const TURN_STEP = 5;

/** A seed for turn 0, 1, 2 and so on: every picture is shown once before one comes back. */
export function seedForTurn(size: Size, turn: number, from: number): number {
  const wanted = (turn * TURN_STEP) % pictureCount(size);
  let seed = from >>> 0;
  while (pictureOf(size, seed) !== wanted) seed = (seed + 1) >>> 0;
  return seed;
}

/** The same size and seed always give the same picture, which never needs a guess. */
export function createPuzzle(size: Size, seed: number): Puzzle {
  if (!isSize(size)) throw new RangeError(`The size must be one of ${sizes.join(', ')}.`);
  if (!isSeed(seed)) throw new RangeError('The seed must be an unsigned 32-bit integer.');
  const random = createRandom(seed);
  const count = pictureCount(size);
  for (;;) {
    const which = Math.floor(random() * count);
    const picture = settle(size, draw(which, size, random), random);
    if (picture) {
      const isFilled = picture.map((colour) => colour > 0);
      return { size, seed, picture, clues: cluesOf(size, isFilled) };
    }
  }
}

export const startMarks = ({ size }: Puzzle): Marks => new Array<Mark>(size * size).fill(OPEN);

/** A press with a tool marks an open square and clears a marked one. */
export const markAfter = (old: Mark, tool: Mark): Mark => (old === OPEN ? tool : OPEN);

/** Mark squares in one move. Only squares that look like the first one change. */
export function paintCells(marks: Marks, cells: readonly number[], tool: Mark): Marks {
  for (const cell of cells) if (!(cell in marks)) throw new RangeError('No such square.');
  if (!cells.length) return marks;
  const old = marks[cells[0]];
  const next = markAfter(old, tool);
  return marks.map((mark, cell) => (mark === old && cells.includes(cell) ? next : mark));
}

/** The squares from one to another, along the row or column in which the finger went further. */
export function strokeCells(size: number, from: number, to: number): readonly number[] {
  const rows = Math.floor(to / size) - Math.floor(from / size);
  const columns = (to % size) - (from % size);
  const [length, step] =
    Math.abs(columns) >= Math.abs(rows)
      ? [Math.abs(columns), Math.sign(columns)]
      : [Math.abs(rows), Math.sign(rows) * size];
  return Array.from({ length: length + 1 }, (_, at) => from + at * step);
}

/** Crosses are optional: the picture is finished when the right squares are filled. */
export const isSolved = ({ picture }: Puzzle, marks: Marks): boolean =>
  picture.every((colour, cell) => colour > 0 === (marks[cell] === FILLED));

/** What the player sees: finished lines have crosses in their open squares. */
export const seenMarks = ({ size, clues }: Puzzle, marks: Marks): Marks =>
  withDoneLines(size, clues, marks);

/** The next useful thing to know: a wrong mark first, then the simplest deduction. */
export function hintFor(puzzle: Puzzle, marks: Marks): Hint | null {
  if (isSolved(puzzle, marks)) return null;
  const { size, clues, picture } = puzzle;
  const wrong = marks.findIndex(
    (mark, cell) => mark !== OPEN && (mark === FILLED) !== picture[cell] > 0,
  );
  if (wrong >= 0) return { reason: 'wrong', line: null, cells: [wrong], isFilled: false };
  return nextStep(size, clues, seenMarks(puzzle, marks));
}

/** Do what a hint says. A wrong mark is taken away. */
export function applyHint(marks: Marks, { reason, cells, isFilled }: Hint): Marks {
  const next = reason === 'wrong' ? OPEN : isFilled ? FILLED : CROSSED;
  return marks.map((mark, cell) => (cells.includes(cell) ? next : mark));
}

export { CROSSED, FILLED, OPEN };
export type { Mark, Marks };
