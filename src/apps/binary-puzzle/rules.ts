import { createRandom } from '../../lib/game/random.ts';
import {
  finishedLines,
  isSolvable,
  linesOf,
  nextStep,
  solve,
  type Bit,
  type Bits,
  type Net,
  type Step,
} from './solver.ts';

export type Level = 'easy' | 'hard';
export type Kind = number;
type Shape = {
  size: number;
  level: Level;
  /** An easy puzzle keeps at least this many cells. */
  clues: number;
  /** A hard puzzle needs at least this many steps that look at a whole row or column. */
  lineSteps: number;
};

/** The order is part of every link already sent: only ever add to the end. */
export const kinds: readonly Shape[] = [
  { size: 6, level: 'easy', clues: 13, lineSteps: 0 },
  { size: 6, level: 'hard', clues: 0, lineSteps: 2 },
  { size: 8, level: 'easy', clues: 22, lineSteps: 0 },
  { size: 8, level: 'hard', clues: 0, lineSteps: 4 },
  { size: 10, level: 'easy', clues: 34, lineSteps: 0 },
  { size: 10, level: 'hard', clues: 0, lineSteps: 6 },
];

export type Puzzle = Net & {
  kind: Kind;
  seed: number;
  /** The cells that are filled from the start, -1 elsewhere. */
  givens: Bits;
  /** The only finished state. */
  solution: Bits;
};
/** What is on the board. */
export type Marks = Bits;
export type Hint = Step | { reason: 'wrong'; cell: number; bit: -1; cells: readonly number[] };

type Random = () => number;

export const isKind = (value: unknown): value is Kind =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < kinds.length;
export const isSeed = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 0xffff_ffff;

/** The kind with this size and level. */
export const kindOf = (size: number, level: Level): Kind =>
  kinds.findIndex((shape) => shape.size === size && shape.level === level);

function shuffled<Item>(items: readonly Item[], random: Random): Item[] {
  const mixed = [...items];
  for (let index = mixed.length - 1; index > 0; index--) {
    const place = Math.floor(random() * (index + 1));
    [mixed[index], mixed[place]] = [mixed[place], mixed[index]];
  }
  return mixed;
}

/** A finished board: every row and every column is a finished line, and no two are the same. */
function makeBoard(size: number, random: Random): Bits {
  const all = finishedLines(size);
  const starts = new Set(all.flatMap((line) => line.map((_, end) => line.slice(0, end + 1).join(''))));
  const rows: Bits[] = [];
  /** Whether each column is still the start of a finished line. */
  const isOpen = () => rows[0].every((_, column) => starts.has(rows.map((row) => row[column]).join('')));
  const visit = (): boolean => {
    if (rows.length === size) {
      const columns = rows[0].map((_, column) => rows.map((row) => row[column]).join(''));
      return new Set(columns).size === size;
    }
    for (const row of shuffled(all, random)) {
      if (rows.includes(row)) continue;
      rows.push(row);
      if (isOpen() && visit()) return true;
      rows.pop();
    }
    return false;
  };
  visit();
  return rows.flat();
}

/** Take cells away, in a mixed order, while a solver that never guesses can finish. */
function thinOut({ size, level, clues, lineSteps }: Shape, solution: Bits, random: Random): Bits | null {
  const net = { size, lines: linesOf(size) };
  const isHard = level === 'hard';
  let givens = solution;
  let count = solution.length;
  for (const cell of shuffled([...solution.keys()], random)) {
    if (count <= clues) break;
    const fewer = givens.with(cell, -1);
    const isEnough = isHard
      ? isSolvable(net, fewer)
      : solve(net, fewer, false).bits.every((bit) => bit >= 0);
    if (!isEnough) continue;
    givens = fewer;
    count--;
  }
  return solve(net, givens, true).lineSteps >= lineSteps ? givens : null;
}

/** The same kind and seed always give the same puzzle. */
export function createPuzzle(kind: Kind, seed: number): Puzzle {
  if (!isKind(kind)) throw new RangeError('Unknown size or level.');
  if (!isSeed(seed)) throw new RangeError('The seed must be a whole number from 0 to 4294967295.');
  const shape = kinds[kind];
  const random = createRandom(seed);
  for (;;) {
    const solution = makeBoard(shape.size, random);
    const givens = thinOut(shape, solution, random);
    if (givens) return { kind, seed, size: shape.size, lines: linesOf(shape.size), solution, givens };
  }
}

export const startMarks = ({ givens }: Pick<Puzzle, 'givens'>): Marks => givens;

export const isSolved = ({ solution }: Puzzle, marks: Marks): boolean =>
  marks.every((bit, cell) => bit === solution[cell]);

/** Write 0 or 1, or empty the cell with -1. A cell of the puzzle itself never changes. */
export const write = (
  { givens }: Pick<Puzzle, 'givens'>,
  marks: Marks,
  cell: number,
  bit: Bit,
): Marks => (givens[cell] >= 0 || marks[cell] === bit ? marks : marks.with(cell, bit));

/** What a tap does: empty, 0, 1 and empty again. */
export const afterTap = (bit: Bit): Bit => (bit < 0 ? 0 : bit === 0 ? 1 : -1);

/** Cells that break a rule for anyone to see: three together, too many in a line, two equal lines. */
export function clashesOf({ size, lines }: Net, marks: Marks): ReadonlySet<number> {
  const together = lines.flatMap((line) =>
    line.slice(2).flatMap((cell, at) => {
      const three = [line[at], line[at + 1], cell];
      return marks[cell] >= 0 && three.every((one) => marks[one] === marks[cell]) ? three : [];
    }),
  );
  const tooMany = lines.flatMap((line) =>
    ([0, 1] as const).flatMap((bit) => {
      const same = line.filter((cell) => marks[cell] === bit);
      return same.length > size / 2 ? same : [];
    }),
  );
  const equal = lines.filter((line, index) =>
    lines.some(
      (twin, at) =>
        at !== index &&
        Math.floor(at / size) === Math.floor(index / size) &&
        line.every((cell, place) => marks[cell] >= 0 && marks[cell] === marks[twin[place]]),
    ),
  );
  return new Set([...together, ...tooMany, ...equal.flat()]);
}

/** A wrong cell comes first, then the easiest certain one. */
export function hintFor(puzzle: Puzzle, marks: Marks): Hint | null {
  const wrong = marks.findIndex((bit, cell) => bit >= 0 && bit !== puzzle.solution[cell]);
  if (wrong >= 0) return { reason: 'wrong', cell: wrong, bit: -1, cells: [] };
  return nextStep(puzzle, marks);
}
