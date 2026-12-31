import { createRandom } from '../../lib/game/random.ts';
import {
  bitOf,
  candidatesOf,
  linesOf,
  nextStep,
  solve,
  type Digits,
  type Net,
  type Sign,
  type Step,
} from './solver.ts';

export type Level = 'easy' | 'hard';
export type Kind = number;
type Shape = {
  size: number;
  level: Level;
  /** An easy puzzle keeps at least this many signs and digits together. */
  clues: number;
  /** A hard puzzle needs at least this many steps that compare a whole row or column. */
  lineSteps: number;
};

/** The order is part of every link already sent: only ever add to the end. */
export const kinds: readonly Shape[] = [
  { size: 4, level: 'easy', clues: 8, lineSteps: 0 },
  { size: 4, level: 'hard', clues: 0, lineSteps: 1 },
  { size: 5, level: 'easy', clues: 14, lineSteps: 0 },
  { size: 5, level: 'hard', clues: 0, lineSteps: 3 },
  { size: 6, level: 'easy', clues: 22, lineSteps: 0 },
  { size: 6, level: 'hard', clues: 0, lineSteps: 5 },
  { size: 7, level: 'easy', clues: 32, lineSteps: 0 },
  { size: 7, level: 'hard', clues: 0, lineSteps: 7 },
];

export type Puzzle = Net & {
  kind: Kind;
  seed: number;
  /** The digits that are there from the start, 0 elsewhere. */
  givens: Digits;
  /** The only finished state. */
  solution: Digits;
};
/** What is on the board: a digit for each cell, and small notes as a set of digits. */
export type Marks = { digits: Digits; notes: readonly number[] };
export type Hint = Step | { reason: 'wrong'; cell: number; digit: 0; cells: readonly number[] };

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
    const other = Math.floor(random() * (index + 1));
    [mixed[index], mixed[other]] = [mixed[other], mixed[index]];
  }
  return mixed;
}

/** Every digit once in each row and column. */
function makeSquare(size: number, random: Random): number[] {
  const digits = Array.from({ length: size * size }, () => 0);
  const all = Array.from({ length: size }, (_, index) => index + 1);
  const visit = (cell: number): boolean => {
    if (cell === digits.length) return true;
    const [row, column] = [Math.floor(cell / size), cell % size];
    for (const digit of shuffled(all, random)) {
      let isFree = true;
      for (let at = 0; at < column; at++) isFree &&= digits[row * size + at] !== digit;
      for (let at = 0; at < row; at++) isFree &&= digits[at * size + column] !== digit;
      if (!isFree) continue;
      digits[cell] = digit;
      if (visit(cell + 1)) return true;
    }
    digits[cell] = 0;
    return false;
  };
  visit(0);
  return digits;
}

/** A sign between every two neighbours. */
function everySign(size: number, solution: Digits): Sign[] {
  return solution.flatMap((digit, cell) => {
    const next = [...(cell % size < size - 1 ? [cell + 1] : []), cell + size];
    return next
      .filter((other) => other < solution.length)
      .map((other) =>
        digit < solution[other] ? { low: cell, high: other } : { low: other, high: cell },
      );
  });
}

type Clues = { signs: readonly Sign[]; givens: Digits };

/** Take signs and digits away, in a mixed order, while a solver that never guesses can finish. */
function thinOut(shape: Shape, solution: Digits, random: Random): Clues | null {
  const { size, level, clues: least, lineSteps } = shape;
  const lines = linesOf(size);
  const isHard = level === 'hard';
  const run = ({ signs, givens }: Clues) => solve({ size, lines, signs }, givens, isHard);
  const isEnough = (clues: Clues) => run(clues).digits.every(Boolean);
  const signs = everySign(size, solution);
  // Digits go first as a rule: the signs are what makes this puzzle.
  const digitsLast = Math.floor(size / 2);
  const cells = shuffled([...solution.keys()], random);
  let clues: Clues = { signs, givens: solution };
  const without: ((clues: Clues) => Clues)[] = [
    ...cells.slice(digitsLast).map((cell) => (now: Clues) => ({
      ...now,
      givens: now.givens.with(cell, 0),
    })),
    ...shuffled(
      [
        ...signs.map((sign) => (now: Clues) => ({
          ...now,
          signs: now.signs.filter((other) => other !== sign),
        })),
        ...cells.slice(0, digitsLast).map((cell) => (now: Clues) => ({
          ...now,
          givens: now.givens.with(cell, 0),
        })),
      ],
      random,
    ),
  ];
  for (const take of without) {
    if (clues.signs.length + clues.givens.filter(Boolean).length <= least) break;
    const fewer = take(clues);
    if (isEnough(fewer)) clues = fewer;
  }
  return run(clues).lineSteps >= lineSteps ? clues : null;
}

/** The same kind and seed always give the same puzzle. */
export function createPuzzle(kind: Kind, seed: number): Puzzle {
  if (!isKind(kind)) throw new RangeError('Unknown size or level.');
  if (!isSeed(seed)) throw new RangeError('The seed must be a whole number from 0 to 4294967295.');
  const shape = kinds[kind];
  const random = createRandom(seed);
  for (;;) {
    const solution = makeSquare(shape.size, random);
    const clues = thinOut(shape, solution, random);
    if (clues) {
      return { kind, seed, size: shape.size, lines: linesOf(shape.size), solution, ...clues };
    }
  }
}

export const startMarks = ({ givens }: Pick<Puzzle, 'givens'>): Marks => ({
  digits: givens,
  notes: givens.map(() => 0),
});

export const isSolved = ({ solution }: Puzzle, { digits }: Marks): boolean =>
  digits.every((digit, cell) => digit === solution[cell]);

/**
 * Write a digit, or take it away when it is there already or is 0. The same digit leaves the notes
 * of the other cells in its row and column. A digit of the puzzle itself never changes.
 */
export function write({ size, givens }: Puzzle, marks: Marks, cell: number, digit: number): Marks {
  if (givens[cell]) return marks;
  const old = marks.digits[cell];
  if (!digit && !old) return { ...marks, notes: marks.notes.with(cell, 0) };
  const next = digit === old ? 0 : digit;
  const digits = marks.digits.with(cell, next);
  if (!next) return { ...marks, digits };
  const isNear = (other: number) =>
    other !== cell &&
    (other % size === cell % size || Math.floor(other / size) === Math.floor(cell / size));
  const notes = marks.notes.map((note, other) => (isNear(other) ? note & ~bitOf(next) : note));
  return { digits, notes };
}

/** Add a small note to an empty cell, or take it away. */
export const toggleNote = (marks: Marks, cell: number, digit: number): Marks =>
  marks.digits[cell]
    ? marks
    : { ...marks, notes: marks.notes.with(cell, marks.notes[cell] ^ bitOf(digit)) };

/** What anyone can see: digits that are twice in a line, and signs that no digits can make true. */
export function clashesOf(
  { size, lines, signs }: Net,
  { digits }: Marks,
): { cells: ReadonlySet<number>; signs: ReadonlySet<number> } {
  const twice = lines.flatMap((line) =>
    line.filter((cell) =>
      line.some((other) => other !== cell && digits[cell] && digits[other] === digits[cell]),
    ),
  );
  const broken = [...signs.keys()].filter((index) => {
    const [small, large] = [digits[signs[index].low], digits[signs[index].high]];
    return small && large ? small >= large : small === size || large === 1;
  });
  return { cells: new Set(twice), signs: new Set(broken) };
}

/** A wrong digit comes first, then the easiest certain one. */
export function hintFor(puzzle: Puzzle, { digits }: Marks): Hint | null {
  const wrong = digits.findIndex((digit, cell) => digit && digit !== puzzle.solution[cell]);
  if (wrong >= 0) return { reason: 'wrong', cell: wrong, digit: 0, cells: [] };
  return nextStep(puzzle, digits);
}

/** The small digits that show why a hint is true; for a pair, also those of the hinted cell. */
export function fitsIn(net: Net, { digits }: Marks, hint: Hint): ReadonlyMap<number, number> {
  if (hint.reason === 'wrong' || hint.reason === 'last') return new Map();
  const masks = candidatesOf(net, digits);
  return new Map(
    [...hint.cells, ...(hint.reason === 'pair' ? [hint.cell] : [])]
      .filter((cell) => !digits[cell])
      .map((cell) => [cell, masks[cell]] as const),
  );
}
