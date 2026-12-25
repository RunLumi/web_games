import { createRandom } from '../../lib/game/random.ts';
import {
  bitOf,
  candidatesOf,
  digitsIn,
  nextStep,
  restOf,
  solve,
  type Digits,
  type Net,
  type Run,
  type Step,
} from './solver.ts';

export type Level = 'easy' | 'hard';
export type Kind = number;
type Shape = {
  /** With the row and the column of clues at the edge. */
  width: number;
  height: number;
  level: Level;
  /** No sum is longer than this. */
  longest: number;
  /** The smallest number of cells to fill in. */
  cells: number;
  /** A hard puzzle needs at least this many steps that look at a whole sum. */
  runSteps: number;
};

/** The order is part of every link already sent: only ever add to the end. */
export const kinds: readonly Shape[] = [
  { width: 6, height: 6, level: 'easy', longest: 4, cells: 16, runSteps: 0 },
  { width: 6, height: 6, level: 'hard', longest: 4, cells: 16, runSteps: 1 },
  { width: 8, height: 10, level: 'easy', longest: 5, cells: 36, runSteps: 0 },
  { width: 8, height: 10, level: 'hard', longest: 5, cells: 36, runSteps: 3 },
  { width: 9, height: 12, level: 'easy', longest: 5, cells: 52, runSteps: 0 },
  { width: 9, height: 12, level: 'hard', longest: 5, cells: 52, runSteps: 4 },
];

export type Place = { row: number; column: number };
export type Puzzle = Net & {
  kind: Kind;
  seed: number;
  width: number;
  height: number;
  /** The cells to fill in, row by row. */
  cells: readonly Place[];
  /** The only finished state. */
  solution: Digits;
};
/** What the player has written: a digit for each cell, and small notes as a set of digits. */
export type Marks = { digits: Digits; notes: readonly number[] };
export type Hint = Step | { reason: 'wrong'; cell: number; digit: 0; run: number };

type Random = () => number;

const LAYOUT_TRIES = 400;
/** Changes that do not help before another layout is made. */
const PATIENCE = 120;

export const isKind = (value: unknown): value is Kind =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < kinds.length;
export const isSeed = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 0xffff_ffff;

/** The kind with this size and level. */
export const kindOf = (width: number, level: Level): Kind =>
  kinds.findIndex((shape) => shape.width === width && shape.level === level);

const pick = (random: Random, count: number) => Math.floor(random() * count);

/** The stretches of open cells in one row or column. */
function stretchesOf(line: readonly number[], isOpen: readonly boolean[]): number[][] {
  const found: number[][] = [[]];
  for (const at of line) {
    if (isOpen[at]) found.at(-1)!.push(at);
    else if (found.at(-1)!.length) found.push([]);
  }
  return found.filter((stretch) => stretch.length);
}

/** Every row, then every column, without the clues at the edge. */
function linesOf({ width, height }: Shape): number[][] {
  const [rows, columns] = [height - 1, width - 1].map((count) =>
    Array.from({ length: count }, (_, index) => index + 1),
  );
  return [
    ...rows.map((row) => columns.map((column) => row * width + column)),
    ...columns.map((column) => rows.map((row) => row * width + column)),
  ];
}

function isJoined(isOpen: readonly boolean[], width: number): boolean {
  const first = isOpen.indexOf(true);
  const seen = new Set([first]);
  for (const at of seen) {
    for (const next of [at - 1, at + 1, at - width, at + width]) if (isOpen[next]) seen.add(next);
  }
  return seen.size === isOpen.filter(Boolean).length;
}

/** Close cells, always two that face each other, until no stretch is too long or a single cell. */
function makeLayout(shape: Shape, random: Random): boolean[] | null {
  const { width, height, longest, cells } = shape;
  const lines = linesOf(shape);
  const isOpen = Array.from({ length: width * height }, (_, at) => at >= width && at % width > 0);
  const close = (at: number) => {
    const [row, column] = [Math.floor(at / width), at % width];
    isOpen[at] = false;
    isOpen[(height - row) * width + width - column] = false;
  };
  for (;;) {
    const stretches = lines.flatMap((line) => stretchesOf(line, isOpen));
    const single = stretches.find(({ length }) => length === 1);
    if (single) {
      close(single[0]);
      if (isOpen.filter(Boolean).length < cells) return null;
      continue;
    }
    const long = stretches.filter(({ length }) => length > longest);
    if (!long.length) break;
    const stretch = long[pick(random, long.length)];
    close(stretch[pick(random, stretch.length)]);
  }
  const isEveryLineUsed = lines.every((line) => line.some((at) => isOpen[at]));
  const isLarge = isOpen.filter(Boolean).length >= cells;
  return isLarge && isEveryLineUsed && isJoined(isOpen, width) ? isOpen : null;
}

type Frame = { cells: Place[]; runs: Omit<Run, 'sum'>[]; runsOf: [number, number][] };

function frameOf(shape: Shape, isOpen: readonly boolean[]): Frame {
  const { width, height } = shape;
  const places = [...isOpen.keys()].filter((at) => isOpen[at]);
  const indexOf = new Map(places.map((at, index) => [at, index]));
  const runs = linesOf(shape).flatMap((line, index) =>
    stretchesOf(line, isOpen).map((stretch) => ({
      cells: stretch.map((at) => indexOf.get(at)!),
      isRow: index < height - 1,
    })),
  );
  const runsOf = places.map((_, cell): [number, number] => {
    const [across, down] = [...runs.keys()].filter((run) => runs[run].cells.includes(cell));
    return [across, down];
  });
  return {
    cells: places.map((at) => ({ row: Math.floor(at / width), column: at % width })),
    runs,
    runsOf,
  };
}

/** The digits that this cell can have without one twice in a sum. */
const freeAt = ({ runs, runsOf }: Frame, digits: Digits, cell: number): number[] => {
  const used = runsOf[cell]
    .flatMap((run) => runs[run].cells)
    .reduce((all, other) => (other !== cell && digits[other] ? all | bitOf(digits[other]) : all), 0);
  return digitsIn(~used);
};

function fill(frame: Frame, random: Random): number[] | null {
  const digits = frame.cells.map(() => 0);
  for (const cell of digits.keys()) {
    const free = freeAt(frame, digits, cell);
    if (!free.length) return null;
    digits[cell] = free[pick(random, free.length)];
  }
  return digits;
}

const netOf = ({ runs, runsOf }: Frame, digits: Digits): Net => ({
  runs: runs.map((run) => ({ ...run, sum: run.cells.reduce((sum, cell) => sum + digits[cell], 0) })),
  runsOf,
});

/** Change digits until a solver that never guesses can finish. */
function makeSolvable(shape: Shape, frame: Frame, random: Random): Digits | null {
  const isHard = shape.level === 'hard';
  const first = fill(frame, random);
  if (!first) return null;
  let digits: readonly number[] = first;
  let open: number[] = [];
  let fewest = Infinity;
  for (let idle = 0; idle < PATIENCE; idle++) {
    const next = [...digits];
    if (open.length) {
      for (let count = 1 + pick(random, 2); count > 0; count--) {
        const cell = open[pick(random, open.length)];
        const free = freeAt(frame, next, cell);
        next[cell] = free[pick(random, free.length)];
      }
    }
    const found = solve(netOf(frame, next), isHard);
    const left = [...found.digits.keys()].filter((cell) => !found.digits[cell]);
    if (left.length > fewest) continue;
    if (left.length < fewest) idle = 0;
    [digits, open, fewest] = [next, left, left.length];
    if (!left.length) return found.runSteps >= shape.runSteps ? digits : null;
  }
  return null;
}

/** The same kind and seed always give the same puzzle. */
export function createPuzzle(kind: Kind, seed: number): Puzzle {
  if (!isKind(kind)) throw new RangeError('Unknown size or level.');
  if (!isSeed(seed)) throw new RangeError('The seed must be a whole number from 0 to 4294967295.');
  const shape = kinds[kind];
  const random = createRandom(seed);
  for (;;) {
    let isOpen: boolean[] | null = null;
    for (let tries = 0; !isOpen && tries < LAYOUT_TRIES; tries++) isOpen = makeLayout(shape, random);
    if (!isOpen) throw new Error('No layout found.');
    const frame = frameOf(shape, isOpen);
    const solution = makeSolvable(shape, frame, random);
    if (!solution) continue;
    const { width, height } = shape;
    return { kind, seed, width, height, cells: frame.cells, solution, ...netOf(frame, solution) };
  }
}

export const startMarks = ({ cells }: Pick<Puzzle, 'cells'>): Marks => ({
  digits: cells.map(() => 0),
  notes: cells.map(() => 0),
});

export const isSolved = ({ solution }: Puzzle, { digits }: Marks): boolean =>
  digits.every((digit, cell) => digit === solution[cell]);

/**
 * Write a digit, or take it away when it is there already or is 0. The same digit leaves the notes
 * of the other cells in both sums.
 */
export function write({ runs, runsOf }: Net, marks: Marks, cell: number, digit: number): Marks {
  const old = marks.digits[cell];
  if (!digit && !old) return { ...marks, notes: marks.notes.with(cell, 0) };
  const next = digit === old ? 0 : digit;
  const digits = marks.digits.with(cell, next);
  if (!next) return { ...marks, digits };
  const near = new Set(runsOf[cell].flatMap((run) => runs[run].cells));
  const notes = marks.notes.map((note, other) =>
    other !== cell && near.has(other) ? note & ~bitOf(next) : note,
  );
  return { digits, notes };
}

/** Add a small note to an empty cell, or take it away. */
export const toggleNote = (marks: Marks, cell: number, digit: number): Marks =>
  marks.digits[cell]
    ? marks
    : { ...marks, notes: marks.notes.with(cell, marks.notes[cell] ^ bitOf(digit)) };

export type RunState = 'open' | 'done' | 'wrong';

/** What anyone can work out from this sum alone: it is right, or no digits can make it right. */
export function stateOf(net: Net, { digits }: Marks, run: number): RunState {
  const { cells, sum } = net.runs[run];
  const written = cells.map((cell) => digits[cell]).filter(Boolean);
  const total = written.reduce((all, digit) => all + digit, 0);
  if (new Set(written).size < written.length || total > sum) return 'wrong';
  if (written.length === cells.length) return total === sum ? 'done' : 'wrong';
  return restOf(net, digits, run).sets.length ? 'open' : 'wrong';
}

/** Every set of digits that can still fill the empty cells of a sum, the smallest digits first. */
export const waysOf = (net: Net, { digits }: Marks, run: number): number[][] =>
  restOf(net, digits, run)
    .sets.map(digitsIn)
    .toSorted((one, two) => Number(one.join('')) - Number(two.join('')));

/** A wrong digit comes first, then the easiest certain one. */
export function hintFor(puzzle: Puzzle, { digits }: Marks): Hint | null {
  const wrong = digits.findIndex((digit, cell) => digit && digit !== puzzle.solution[cell]);
  if (wrong >= 0) return { reason: 'wrong', cell: wrong, digit: 0, run: puzzle.runsOf[wrong][0] };
  return nextStep(puzzle, digits);
}

/** The digits that both sums of each cell allow, for the empty cells of the sum of a hint. */
export function fitsIn(net: Net, { digits }: Marks, { reason, run }: Hint): ReadonlyMap<number, number> {
  if (reason !== 'sum') return new Map();
  const candidates = candidatesOf(net, digits);
  const { cells } = net.runs[run];
  return new Map(cells.filter((cell) => !digits[cell]).map((cell) => [cell, candidates[cell]]));
}
