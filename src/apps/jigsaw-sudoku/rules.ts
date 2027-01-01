import { emptyMarks, writeDigit, type Marks } from '../../lib/game/digit-marks.ts';
import { createRandom } from '../../lib/game/random.ts';
import { fillGrid, isJoined, neighboursOf, pick, shuffled } from '../../lib/game/sudoku.ts';
import { netOf, nextStep, solve, type Digits, type Net, type Step } from './solver.ts';

export type Level = 'easy' | 'hard';
export type Kind = number;
type Shape = {
  size: 6 | 7 | 9;
  level: Level;
  /** Stop taking digits away when this many are left. */
  givens: number;
  /** A hard puzzle needs at least this many steps that compare several groups. */
  hardSteps: number;
};

/** The order is part of every link already sent: only ever add to the end. */
export const kinds: readonly Shape[] = [
  { size: 6, level: 'easy', givens: 12, hardSteps: 0 },
  { size: 6, level: 'hard', givens: 6, hardSteps: 1 },
  { size: 7, level: 'easy', givens: 17, hardSteps: 0 },
  { size: 7, level: 'hard', givens: 9, hardSteps: 1 },
  { size: 9, level: 'easy', givens: 31, hardSteps: 0 },
  { size: 9, level: 'hard', givens: 21, hardSteps: 3 },
];

export type Puzzle = Net & {
  kind: Kind;
  seed: number;
  /** The digits that are there at the start, 0 for the cells to fill. */
  givens: Digits;
  /** The only finished state. */
  solution: Digits;
};
export type Hint = Step | { reason: 'wrong'; cell: number; digit: 0; because: readonly number[] };

type Random = () => number;

/** Tries to swap two cells, for each cell of the board: first, and when these areas do not work. */
const SWAPS = { first: 50, more: 1 };
/** How often a swap that makes the areas more ragged is made all the same. */
const RAGGED = 0.35;
/** Digits tried before areas that hardly have a full board are given up. */
const MOST_TRIES = 400;
/** Full boards tried with the same areas. */
const CHANCES = 20;

export const isKind = (value: unknown): value is Kind =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < kinds.length;
export const isSeed = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 0xffff_ffff;

/** The kind with this size and level. */
export const kindOf = (size: number, level: Level): Kind =>
  kinds.findIndex((shape) => shape.size === size && shape.level === level);

/** Let cells of neighbouring areas change places, so that every area keeps its size and one piece. */
function stir(size: number, before: readonly number[], swaps: number, random: Random): number[] {
  const areas = [...before];
  const near = before.map((_, cell) => neighboursOf(size, cell));
  const members = Array.from({ length: size }, (_, area) =>
    [...before.keys()].filter((cell) => before[cell] === area),
  );
  const borders = (cell: number) => near[cell].filter((next) => areas[next] !== areas[cell]).length;
  for (let swap = 0; swap < swaps; swap++) {
    const one = Math.floor(random() * areas.length);
    const mine = areas[one];
    const across = near[one].filter((cell) => areas[cell] !== mine);
    if (!across.length) continue;
    const theirs = areas[pick(random, across)];
    const back = members[theirs].filter((cell) =>
      near[cell].some((next) => next !== one && areas[next] === mine),
    );
    if (!back.length) continue;
    const two = pick(random, back);
    const ragged = borders(one) + borders(two);
    [areas[one], areas[two]] = [theirs, mine];
    const ours = [...members[mine].filter((cell) => cell !== one), two];
    const others = [...members[theirs].filter((cell) => cell !== two), one];
    const isRight =
      (borders(one) + borders(two) <= ragged || random() < RAGGED) &&
      isJoined(size, ours) &&
      isJoined(size, others);
    if (isRight) [members[mine], members[theirs]] = [ours, others];
    else [areas[one], areas[two]] = [mine, theirs];
  }
  return areas;
}

/** Areas numbered in reading order, as a player would count them. */
function inOrder(areas: readonly number[]): number[] {
  const order = [...new Set(areas)];
  return areas.map((area) => order.indexOf(area));
}

/** An area that is a whole row or column says nothing new. */
const hasPlainArea = ({ size, houses }: Net) =>
  houses.slice(2 * size).some((cells) => {
    const isLine = (of: (cell: number) => number) => new Set(cells.map(of)).size === 1;
    return isLine((cell) => cell % size) || isLine((cell) => Math.floor(cell / size));
  });

/** Take digits away, always with the one opposite, while a solver that never guesses can finish. */
function takeAway(shape: Shape, net: Net, solution: Digits, random: Random): Digits {
  const isHard = shape.level === 'hard';
  let givens = solution;
  let count = solution.length;
  const half = Math.ceil(solution.length / 2);
  for (const cell of shuffled([...Array(half).keys()], random)) {
    const pair = new Set([cell, solution.length - 1 - cell]);
    if (count - pair.size < shape.givens) continue;
    const fewer = givens.map((digit, other) => (pair.has(other) ? 0 : digit));
    // With these two digits back, the rest follows as it did before.
    const { digits } = solve(net, fewer, isHard, [...pair]);
    if (![...pair].every((other) => digits[other])) continue;
    givens = fewer;
    count -= pair.size;
  }
  return givens;
}

/** The same kind and seed always give the same puzzle. */
export function createPuzzle(kind: Kind, seed: number): Puzzle {
  if (!isKind(kind)) throw new RangeError('Unknown size or level.');
  if (!isSeed(seed)) throw new RangeError('The seed must be a whole number from 0 to 4294967295.');
  const shape = kinds[kind];
  const { size } = shape;
  const random = createRandom(seed);
  /** Every row is an area at first. */
  let areas = Array.from({ length: size * size }, (_, cell) => Math.floor(cell / size));
  for (let swaps = SWAPS.first; ; swaps = SWAPS.more) {
    areas = stir(size, areas, swaps * areas.length, random);
    const net = netOf(size, inOrder(areas));
    // Every hard puzzle has two cells that only a look at the areas shows to be the same.
    if (hasPlainArea(net) || (shape.level === 'hard' && !net.twins.length)) continue;
    // Areas that can be filled are rare, so they get more than one chance.
    for (let chance = 0; chance < CHANCES; chance++) {
      const solution = fillGrid(net, random, MOST_TRIES);
      if (!solution && !chance) break;
      if (!solution) continue;
      const givens = takeAway(shape, net, solution, random);
      const { digits, hardSteps } = solve(net, givens, shape.level === 'hard');
      if (digits.every(Boolean) && hardSteps >= shape.hardSteps) {
        return { ...net, kind, seed, givens, solution };
      }
    }
  }
}

export const startMarks = ({ givens }: Pick<Puzzle, 'givens'>): Marks => ({
  ...emptyMarks(givens.length),
  digits: givens,
});

export const isSolved = ({ solution }: Puzzle, { digits }: Marks): boolean =>
  digits.every((digit, cell) => digit === solution[cell]);

/** The cells that cannot have the same digit: the row, column and area of a cell, with itself. */
export const nearOf = ({ houses, housesOf }: Net, cell: number): ReadonlySet<number> =>
  new Set(housesOf[cell].flatMap((house) => houses[house]));

/** Write a digit or take it away; the notes of the cells near it follow. A given digit stays. */
export const write = (puzzle: Puzzle, marks: Marks, cell: number, digit: number): Marks =>
  puzzle.givens[cell] ? marks : writeDigit(marks, cell, digit, nearOf(puzzle, cell));

/** Every cell whose digit is there again in its row, column or area. */
export function clashesOf({ houses }: Net, { digits }: Marks): ReadonlySet<number> {
  return new Set(
    houses.flatMap((cells) =>
      cells.filter(
        (cell) =>
          digits[cell] && cells.some((other) => other !== cell && digits[other] === digits[cell]),
      ),
    ),
  );
}

/** A wrong digit comes first, then the easiest certain one. */
export function hintFor(puzzle: Puzzle, { digits }: Marks): Hint | null {
  const wrong = digits.findIndex((digit, cell) => digit && digit !== puzzle.solution[cell]);
  if (wrong >= 0) return { reason: 'wrong', cell: wrong, digit: 0, because: [wrong] };
  return nextStep(puzzle, digits);
}

/** The cells whose digit is a part of the reason: they keep it from the other cells, or are the twin. */
export function sameFor({ digits }: Marks, hint: Hint): ReadonlySet<number> {
  if (hint.reason === 'twin') return new Set([hint.twin!]);
  if (hint.reason !== 'place' && hint.reason !== 'kept') return new Set();
  return new Set([...digits.keys()].filter((cell) => digits[cell] === hint.digit));
}
