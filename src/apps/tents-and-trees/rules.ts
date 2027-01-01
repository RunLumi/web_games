import { createRandom } from '../../lib/game/random.ts';
import {
  GRASS,
  gridOf,
  homeless,
  nextStep,
  OPEN,
  settle,
  solve,
  TENT,
  type Known,
  type Net,
  type Step,
} from './solver.ts';

export type Level = 'easy' | 'hard';
export type Kind = number;
type Shape = {
  size: number;
  level: Level;
  tents: number;
  /** A hard puzzle needs at least this many steps that look further than one glance. */
  hardSteps: number;
  /** At most this many trees have only one free place beside them from the start. */
  obvious: number;
};

/** The order is part of every link already sent: only ever add to the end. */
export const kinds: readonly Shape[] = [
  { size: 6, level: 'easy', tents: 7, hardSteps: 0, obvious: 2 },
  { size: 6, level: 'hard', tents: 7, hardSteps: 3, obvious: 1 },
  { size: 8, level: 'easy', tents: 12, hardSteps: 0, obvious: 3 },
  { size: 8, level: 'hard', tents: 12, hardSteps: 6, obvious: 1 },
  { size: 10, level: 'easy', tents: 20, hardSteps: 0, obvious: 4 },
  { size: 10, level: 'hard', tents: 20, hardSteps: 9, obvious: 1 },
];

export type Puzzle = Net & {
  kind: Kind;
  seed: number;
  /** The cells with a tent, in order. There is no other way. */
  solution: readonly number[];
};
/** For each cell: nothing, grass or a tent. */
export type Marks = Known;
export const EMPTY = OPEN;
export { GRASS, TENT };
export type Hint =
  | Step
  | { reason: 'wrong'; cells: readonly number[]; adds: readonly number[]; isTent: false; line: null };

type Random = () => number;

export const isKind = (value: unknown): value is Kind =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < kinds.length;
export const isSeed = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 0xffff_ffff;

/** The kind with this size and level. */
export const kindOf = (size: number, level: Level): Kind =>
  kinds.findIndex((shape) => shape.size === size && shape.level === level);

const pick = <Item>(items: readonly Item[], random: Random): Item =>
  items[Math.floor(random() * items.length)];

const countsOf = (size: number, tents: readonly number[]): number[] =>
  gridOf(size).lines.map((line) => line.filter((cell) => tents.includes(cell)).length);

/** Tents that never touch, each with a tree beside it, or null when they do not all fit. */
function pitch(
  { size, tents: count }: Shape,
  random: Random,
): { tents: number[]; trees: number[] } | null {
  const { beside, around } = gridOf(size);
  const tents: number[] = [];
  const trees: number[] = [];
  let free = Array.from({ length: size * size }, (_, cell) => cell);
  while (tents.length < count) {
    if (!free.length) return null;
    const tent = pick(free, random);
    const places = beside[tent].filter((cell) => !trees.includes(cell));
    if (!places.length) {
      free = free.filter((cell) => cell !== tent);
      continue;
    }
    const tree = pick(places, random);
    tents.push(tent);
    trees.push(tree);
    free = free.filter((cell) => cell !== tent && cell !== tree && !around[tent].includes(cell));
  }
  return { tents, trees };
}

/** How many trees have only one free place beside them before anything is marked. */
export function obviousTrees(net: Net): number {
  const { beside } = gridOf(net.size);
  const known = settle(net, startMarks(net));
  return net.trees.filter((tree) => beside[tree].filter((cell) => known[cell] === OPEN).length === 1)
    .length;
}

/** The same kind and seed always give the same puzzle, which never needs a guess. */
export function createPuzzle(kind: Kind, seed: number): Puzzle {
  if (!isKind(kind)) throw new RangeError('Unknown size or level.');
  if (!isSeed(seed)) throw new RangeError('The seed must be a whole number from 0 to 4294967295.');
  const shape = kinds[kind];
  const { size, level, hardSteps, obvious } = shape;
  const random = createRandom(seed);
  for (;;) {
    const made = pitch(shape, random);
    if (!made) continue;
    const inOrder = (cells: readonly number[]) => cells.toSorted((one, two) => one - two);
    const net = { size, trees: inOrder(made.trees), counts: countsOf(size, made.tents) };
    if (obviousTrees(net) > obvious) continue;
    const found = solve(net, level === 'hard');
    if (found.left || found.hardSteps < hardSteps) continue;
    return { kind, seed, ...net, solution: inOrder(made.tents) };
  }
}

export const startMarks = ({ size }: Pick<Net, 'size'>): Marks =>
  new Array<number>(size * size).fill(EMPTY);

/** The cells that the board already shows as grass, right or wrong. Trees are not among them. */
export function ruledOut(net: Net, marks: Marks): ReadonlySet<number> {
  const tents = marks.map((mark) => (mark === TENT ? TENT : EMPTY));
  const isTree = new Set(net.trees);
  return new Set(
    settle(net, tents).flatMap((state, cell) => (state === GRASS && !isTree.has(cell) ? [cell] : [])),
  );
}

/** What a tap does: a tent, then grass, then nothing. A cell that is grass anyway skips that step. */
export function cycle(net: Net, marks: Marks, cell: number): Marks {
  if (marks[cell] === undefined) throw new RangeError('No such cell.');
  if (net.trees.includes(cell)) return marks;
  if (marks[cell] === EMPTY) return marks.with(cell, TENT);
  if (marks[cell] === GRASS) return marks.with(cell, EMPTY);
  const bare = marks.with(cell, EMPTY);
  return ruledOut(net, bare).has(cell) ? bare : marks.with(cell, GRASS);
}

/** Put the same mark on some cells. Trees stay. */
export function fill(
  { trees }: Pick<Net, 'trees'>,
  marks: Marks,
  cells: readonly number[],
  mark: number,
): Marks {
  const chosen = new Set(cells.filter((cell) => !trees.includes(cell)));
  return marks.map((old, cell) => (chosen.has(cell) ? mark : old));
}

export const tentsOf = (marks: Marks): number[] =>
  marks.flatMap((mark, cell) => (mark === TENT ? [cell] : []));

/** Tents that touch, tents in a row or column with too many, and tents without a tree of their own. */
export function clashesOf(net: Net, marks: Marks): ReadonlySet<number> {
  const { lines, around } = gridOf(net.size);
  const tents = tentsOf(marks);
  const touching = tents.filter((one) => around[one].some((two) => marks[two] === TENT));
  const crowded = lines.flatMap((line, index) => {
    const own = line.filter((cell) => marks[cell] === TENT);
    return own.length > net.counts[index] ? own : [];
  });
  return new Set([...touching, ...crowded, ...homeless(net, tents)]);
}

export const isSolved = ({ solution }: Puzzle, marks: Marks): boolean =>
  tentsOf(marks).length === solution.length && solution.every((cell) => marks[cell] === TENT);

/** A wrong mark comes first, a tent before grass, then the easiest certain step. */
export function hintFor(puzzle: Puzzle, marks: Marks): Hint | null {
  if (isSolved(puzzle, marks)) return null;
  const isTent = new Set(puzzle.solution);
  const wrong =
    tentsOf(marks).find((cell) => !isTent.has(cell)) ??
    puzzle.solution.find((cell) => marks[cell] === GRASS);
  if (wrong !== undefined) {
    return { reason: 'wrong', cells: [wrong], adds: [wrong], isTent: false, line: null };
  }
  return nextStep(puzzle, marks);
}

/** Do what a hint says. A wrong mark is taken away. */
export const applyHint = (marks: Marks, { reason, adds, isTent }: Hint): Marks => {
  const mark = reason === 'wrong' ? EMPTY : isTent ? TENT : GRASS;
  return marks.map((old, cell) => (adds.includes(cell) ? mark : old));
};
