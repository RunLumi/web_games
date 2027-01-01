import { emptyMarks, writeDigit, type Marks } from '../../lib/game/digit-marks.ts';
import { bitOf, digitsIn } from '../../lib/game/digit-sets.ts';
import { createRandom } from '../../lib/game/random.ts';
import {
  makeGrid,
  nextStep,
  restOf,
  restsOf,
  solve,
  type Cage,
  type Digits,
  type Grid,
  type Net,
  type Step,
} from './solver.ts';

export type Level = 'easy' | 'hard';
export type Kind = number;
type Shape = {
  size: 6 | 9;
  level: Level;
  /** The sizes of cages to make, as often as they stand here. */
  cages: readonly number[];
  /** At most this many cages of one cell, which give a digit away. */
  singles: number;
  /** A hard puzzle needs at least this many steps that look at whole cages. */
  hardSteps: number;
};

/** The order is part of every link already sent: only ever add to the end. */
export const kinds: readonly Shape[] = [
  { size: 6, level: 'easy', cages: [2, 3], singles: 2, hardSteps: 0 },
  { size: 6, level: 'hard', cages: [2, 3, 4], singles: 0, hardSteps: 1 },
  { size: 9, level: 'easy', cages: [2, 2, 3, 3, 4], singles: 4, hardSteps: 0 },
  { size: 9, level: 'hard', cages: [2, 2, 2, 3, 3, 3, 4, 4, 5], singles: 2, hardSteps: 3 },
];

export type Puzzle = Net & {
  kind: Kind;
  seed: number;
  /** The only finished state. */
  solution: Digits;
};
export type Hint = Step | { reason: 'wrong'; cell: number; digit: 0; because: readonly number[] };

type Random = () => number;

/** Changes to the cages that do not help before all of them are made anew. */
const PATIENCE = 30;

export const isKind = (value: unknown): value is Kind =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < kinds.length;
export const isSeed = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 0xffff_ffff;

/** The kind with this size and level. */
export const kindOf = (size: number, level: Level): Kind =>
  kinds.findIndex((shape) => shape.size === size && shape.level === level);

const pick = <Item>(random: Random, items: readonly Item[]): Item =>
  items[Math.floor(random() * items.length)];

function shuffled<Item>(items: readonly Item[], random: Random): Item[] {
  const mixed = [...items];
  for (let last = mixed.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1));
    [mixed[last], mixed[other]] = [mixed[other], mixed[last]];
  }
  return mixed;
}

/** A full board without cages: the emptiest choice first, so it hardly ever has to go back. */
function makeSolution({ size, houses, housesOf }: Grid, random: Random): number[] {
  const digits = housesOf.map(() => 0);
  const every = (1 << size) - 1;
  const used = houses.map(() => 0);
  const visit = (): boolean => {
    let [best, open, fewest] = [-1, 0, size + 1];
    for (const [cell, mine] of housesOf.entries()) {
      if (digits[cell]) continue;
      const free = every & ~mine.reduce((all, house) => all | used[house], 0);
      const count = digitsIn(free).length;
      if (count < fewest) [best, open, fewest] = [cell, free, count];
    }
    if (best < 0) return true;
    for (const digit of shuffled(digitsIn(open), random)) {
      digits[best] = digit;
      for (const house of housesOf[best]) used[house] |= bitOf(digit);
      if (visit()) return true;
      for (const house of housesOf[best]) used[house] &= ~bitOf(digit);
    }
    digits[best] = 0;
    return false;
  };
  visit();
  return digits;
}

export function neighboursOf(size: number, cell: number): number[] {
  const column = cell % size;
  return [
    ...(cell >= size ? [cell - size] : []),
    ...(column > 0 ? [cell - 1] : []),
    ...(column < size - 1 ? [cell + 1] : []),
    ...(cell < size * (size - 1) ? [cell + size] : []),
  ];
}

function isJoined(size: number, cells: readonly number[]): boolean {
  const seen = new Set(cells.slice(0, 1));
  for (const cell of seen) {
    for (const next of neighboursOf(size, cell)) if (cells.includes(next)) seen.add(next);
  }
  return seen.size === cells.length;
}

type Cages = readonly (readonly number[])[];

/** Whether these cells can be one cage: not too many, in one piece and without a digit twice. */
const isCage = ({ size, cages }: Shape, solution: Digits, cells: readonly number[]) =>
  cells.length <= cages.at(-1)! &&
  new Set(cells.map((cell) => solution[cell])).size === cells.length &&
  isJoined(size, cells);

function makeCages(shape: Shape, solution: Digits, random: Random): Cages {
  const free = new Set(solution.keys());
  const cages: number[][] = [];
  for (const start of shuffled([...solution.keys()], random)) {
    if (!free.delete(start)) continue;
    const cage = [start];
    const wanted = pick(random, shape.cages);
    while (cage.length < wanted) {
      const next = cage
        .flatMap((cell) => neighboursOf(shape.size, cell))
        .filter((cell) => free.has(cell) && isCage(shape, solution, [...cage, cell]));
      if (!next.length) break;
      const cell = pick(random, next);
      free.delete(cell);
      cage.push(cell);
    }
    cages.push(cage);
  }
  return cages;
}

/** Move one cell to a neighbouring cage, or some cells of its cage to a new one. */
function changeCages(shape: Shape, solution: Digits, cages: Cages, cell: number, random: Random) {
  const from = cages.findIndex((cage) => cage.includes(cell));
  const near = neighboursOf(shape.size, cell)
    .map((next) => cages.findIndex((cage) => cage.includes(next)))
    .filter((cage) => cage !== from);
  const to = pick(random, [...near, cages.length]);
  const isNew = to === cages.length;
  const moved = isNew ? cages[from].filter((other) => other === cell || random() < 0.5) : [cell];
  const changed = [...cages, []].map((cage, index) =>
    index === from
      ? cage.filter((other) => !moved.includes(other))
      : index === to
        ? [...cage, ...moved]
        : cage,
  );
  const isRight = [changed[from], changed[to]].every((cage) => isCage(shape, solution, cage));
  return isRight ? changed.filter((cage) => cage.length) : null;
}

function netOf(grid: Grid, solution: Digits, cages: Cages): Net {
  const ordered = cages
    .map((cells) => cells.toSorted((one, two) => one - two))
    .toSorted(([one], [two]) => one - two);
  const cageOf = solution.map(() => 0);
  for (const [cage, cells] of ordered.entries()) for (const cell of cells) cageOf[cell] = cage;
  const sumOf = (cells: readonly number[]) => cells.reduce((sum, cell) => sum + solution[cell], 0);
  const summed = ordered.map((cells): Cage => ({ cells, sum: sumOf(cells) }));
  return { ...grid, cages: summed, cageOf, rests: restsOf(grid, summed, cageOf) };
}

/** Change cages until a solver that never guesses can finish. */
function makeSolvable(shape: Shape, grid: Grid, solution: Digits, random: Random): Net | null {
  let best: Net | null = null;
  let cages = makeCages(shape, solution, random);
  let open = [...solution.keys()];
  let fewest = Infinity;
  for (let idle = 0; idle < PATIENCE; idle++) {
    const next: Cages | null = best
      ? changeCages(shape, solution, cages, pick(random, open), random)
      : cages;
    if (!next) continue;
    const net = netOf(grid, solution, next);
    const found = solve(net, shape.level === 'hard');
    const left = solution
      .keys()
      .filter((cell) => !found.digits[cell])
      .toArray();
    const extra = Math.max(0, next.filter(({ length }) => length === 1).length - shape.singles);
    const worth = left.length + 3 * extra;
    if (worth > fewest) continue;
    if (worth < fewest) idle = 0;
    [best, cages, fewest] = [net, next, worth];
    if (!worth) return found.hardSteps >= shape.hardSteps ? net : null;
    open = left.length ? left : next.filter(({ length }) => length === 1).flat();
  }
  return null;
}

/** The same kind and seed always give the same puzzle. */
export function createPuzzle(kind: Kind, seed: number): Puzzle {
  if (!isKind(kind)) throw new RangeError('Unknown size or level.');
  if (!isSeed(seed)) throw new RangeError('The seed must be a whole number from 0 to 4294967295.');
  const shape = kinds[kind];
  const random = createRandom(seed);
  const grid = makeGrid(shape.size);
  for (;;) {
    const solution = makeSolution(grid, random);
    const net = makeSolvable(shape, grid, solution, random);
    if (net) return { ...net, kind, seed, solution };
  }
}

export const startMarks = ({ solution }: Pick<Puzzle, 'solution'>): Marks => emptyMarks(solution.length);

export const isSolved = ({ solution }: Puzzle, { digits }: Marks): boolean =>
  digits.every((digit, cell) => digit === solution[cell]);

/** The cells that cannot have the same digit: the row, column, box and cage of a cell, with itself. */
export const nearOf = (net: Net, cell: number): ReadonlySet<number> =>
  new Set([
    ...net.housesOf[cell].flatMap((house) => net.houses[house]),
    ...net.cages[net.cageOf[cell]].cells,
  ]);

/** Write a digit or take it away; the notes of the cells near it follow. */
export const write = (net: Net, marks: Marks, cell: number, digit: number): Marks =>
  writeDigit(marks, cell, digit, nearOf(net, cell));

/** Every cell whose digit is there again in its row, column, box or cage. */
export function clashesOf(net: Net, { digits }: Marks): ReadonlySet<number> {
  const groups = [...net.houses, ...net.cages.map(({ cells }) => cells)];
  return new Set(
    groups.flatMap((cells) =>
      cells.filter(
        (cell) =>
          digits[cell] && cells.some((other) => other !== cell && digits[other] === digits[cell]),
      ),
    ),
  );
}

export type CageState = 'open' | 'done' | 'wrong';

/** What anyone can work out from this cage alone: it is right, or no digits can make it right. */
export function stateOf(net: Net, { digits }: Marks, cage: number): CageState {
  const written = net.cages[cage].cells.map((cell) => digits[cell]).filter(Boolean);
  if (new Set(written).size < written.length) return 'wrong';
  const { empty, sets } = restOf(net, digits, cage);
  if (!sets.length) return 'wrong';
  return empty.length ? 'open' : 'done';
}

/** Every set of digits that can still fill the empty cells of a cage, the smallest digits first. */
export const waysOf = (net: Net, { digits }: Marks, cage: number): number[][] =>
  restOf(net, digits, cage)
    .sets.map(digitsIn)
    .toSorted((one, two) => Number(one.join('')) - Number(two.join('')));

/** A wrong digit comes first, then the easiest certain one. */
export function hintFor(puzzle: Puzzle, { digits }: Marks): Hint | null {
  const wrong = digits.findIndex((digit, cell) => digit && digit !== puzzle.solution[cell]);
  if (wrong >= 0) return { reason: 'wrong', cell: wrong, digit: 0, because: [wrong] };
  return nextStep(puzzle, digits);
}

/** The digits that still fit, for the empty cells that a hint is about. */
export function fitsIn({ digits }: Marks, hint: Hint): ReadonlyMap<number, number> {
  if (hint.reason === 'wrong' || !hint.fits) return new Map();
  const { because, fits } = hint;
  return new Map(because.filter((cell) => !digits[cell]).map((cell) => [cell, fits[cell]]));
}
