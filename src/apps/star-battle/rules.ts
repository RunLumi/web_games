import { createRandom } from '../../lib/game/random.ts';
import {
  isTouching,
  nextStep,
  OPEN,
  OUT,
  settle,
  solve,
  STAR,
  unitsOf,
  type Step,
  type Unit,
} from './solver.ts';

export type Level = 'easy' | 'hard';
export type Kind = number;
type Shape = {
  size: number;
  /** Stars in each row, each column and each area. */
  stars: number;
  level: Level;
  /** A hard puzzle needs at least this many steps that compare several rows with several areas. */
  groups: number;
};

/** The order is part of every link already sent: only ever add to the end. */
export const kinds: readonly Shape[] = [
  { size: 6, stars: 1, level: 'easy', groups: 0 },
  { size: 6, stars: 1, level: 'hard', groups: 1 },
  { size: 8, stars: 1, level: 'easy', groups: 0 },
  { size: 8, stars: 1, level: 'hard', groups: 2 },
  { size: 9, stars: 1, level: 'easy', groups: 0 },
  { size: 9, stars: 1, level: 'hard', groups: 2 },
  { size: 10, stars: 2, level: 'easy', groups: 0 },
  { size: 10, stars: 2, level: 'hard', groups: 1 },
];

/** Cells are numbered row by row. */
export type Board = {
  size: number;
  stars: number;
  /** The area of each cell. */
  areas: readonly number[];
};
export type Puzzle = Board & {
  kind: Kind;
  seed: number;
  /** The cells with a star, in order. There is no other way. */
  solution: readonly number[];
};
/** For each cell: nothing, a cross or a star. */
export type Marks = readonly number[];
export const EMPTY = OPEN;
export const CROSS = OUT;
export { STAR };
export type Hint =
  Step | { reason: 'wrong'; cells: readonly number[]; adds: readonly number[]; isStar: false; lines: 0 };

type Random = () => number;
const MAX_CHANGES = 1_000;
const SIDES = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;

export const isKind = (value: unknown): value is Kind =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < kinds.length;
export const isSeed = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 0xffff_ffff;

/** The kind with this size and level. */
export const kindOf = (size: number, level: Level): Kind =>
  kinds.findIndex((shape) => shape.size === size && shape.level === level);

const pick = (random: Random, count: number) => Math.floor(random() * count);

function shuffled<Item>(items: readonly Item[], random: Random): Item[] {
  return items
    .map((item) => ({ item, by: random() }))
    .toSorted((one, two) => one.by - two.by)
    .map(({ item }) => item);
}

const neighbours = Array.from({ length: 11 }, (_, size) =>
  Array.from({ length: size * size }, (_cell, cell) =>
    SIDES.flatMap(([down, right]) => {
      const row = Math.floor(cell / size) + down;
      const column = (cell % size) + right;
      const isInside = row >= 0 && column >= 0 && row < size && column < size;
      return isInside ? [row * size + column] : [];
    }),
  ),
);

/** Stars that never touch, with the right number in each row and column. */
function placeStars({ size, stars }: Shape, random: Random): readonly number[] {
  const columns = new Array<number>(size).fill(0);
  const placed: number[] = [];
  const visit = (row: number): boolean => {
    if (row === size) return true;
    const all = Array.from({ length: size }, (_, column) => column);
    const ways =
      stars === 1
        ? all.map((column) => [column])
        : all.flatMap((one) => all.filter((two) => two > one + 1).map((two) => [one, two]));
    for (const way of shuffled(ways, random)) {
      const cells = way.map((column) => row * size + column);
      const isLegal =
        way.every((column) => columns[column] < stars) &&
        cells.every((cell) => placed.slice(-stars).every((other) => !isTouching(size, cell, other)));
      if (!isLegal) continue;
      for (const column of way) columns[column]++;
      placed.push(...cells);
      if (visit(row + 1)) return true;
      placed.length -= cells.length;
      for (const column of way) columns[column]--;
    }
    return false;
  };
  visit(0);
  return placed;
}

/** The shortest way between two stars over cells that belong to no area yet. */
function wayBetween(size: number, areas: readonly number[], from: number, to: number) {
  const cameFrom = new Map([[from, from]]);
  for (const [cell] of cameFrom) {
    if (cell === to) break;
    for (const next of neighbours[size][cell]) {
      if (!cameFrom.has(next) && (areas[next] < 0 || next === to)) cameFrom.set(next, cell);
    }
  }
  if (!cameFrom.has(to)) return null;
  const way = [to];
  while (way[0] !== from) way.unshift(cameFrom.get(way[0])!);
  return way;
}

/** Areas that each hold their stars and together fill the board, or null when two are cut apart. */
function growAreas({ size, stars }: Shape, solution: readonly number[], random: Random) {
  const areas = new Array<number>(size * size).fill(-1);
  const distance = (one: number, two: number) =>
    Math.abs(Math.floor(one / size) - Math.floor(two / size)) + Math.abs((one % size) - (two % size));
  let left = shuffled(solution, random);
  if (stars > 1) for (const star of solution) areas[star] = size;
  for (let area = 0; left.length; area++) {
    const [star, ...others] = left;
    if (stars === 1) {
      areas[star] = area;
      left = others;
      continue;
    }
    const mate = others.toSorted((one, two) => distance(star, one) - distance(star, two))[0];
    const way = wayBetween(size, areas, star, mate);
    if (!way) return null;
    for (const cell of way) areas[cell] = area;
    left = others.filter((other) => other !== mate);
  }
  // Areas that grow at different speeds: the small ones are where a player begins.
  const speed = Array.from({ length: size }, () => 0.08 + random() ** 2);
  let edge = areas.flatMap((area, cell) => (area < 0 ? [cell] : []));
  while (edge.length) {
    for (const cell of shuffled(edge, random)) {
      const near = neighbours[size][cell].filter((other) => areas[other] >= 0);
      if (!near.length) continue;
      const area = areas[near[pick(random, near.length)]];
      if (random() < speed[area]) areas[cell] = area;
    }
    edge = edge.filter((cell) => areas[cell] < 0);
  }
  return areas;
}

/** Whether an area stays in one piece without this cell. */
function isWholeWithout(size: number, areas: readonly number[], gone: number): boolean {
  const cells = areas.flatMap((area, cell) => (area === areas[gone] && cell !== gone ? [cell] : []));
  if (!cells.length) return false;
  const group = new Set([cells[0]]);
  for (const cell of group) {
    for (const next of neighbours[size][cell]) {
      if (next !== gone && areas[next] === areas[gone]) group.add(next);
    }
  }
  return group.size === cells.length;
}

/** Move the borders a little until thinking is enough, or give up. */
function reshape(
  shape: Shape,
  solution: readonly number[],
  grown: readonly number[],
  random: Random,
): readonly number[] | null {
  const { size, stars, level, groups } = shape;
  const isStar = new Set(solution);
  const tryOut = (areas: readonly number[]) => ({
    areas,
    ...solve({ size, stars, areas }, level === 'easy' ? 1 : undefined),
  });
  let best = tryOut(grown);
  for (let changes = 0; best.left || best.groups < groups; changes++) {
    if (changes >= MAX_CHANGES) return null;
    // A border of what is still open, or any border when the puzzle is only too easy.
    const open = best.known.flatMap((state, cell) => (state === OPEN ? [cell] : []));
    const from = open.length ? open[pick(random, open.length)] : pick(random, size * size);
    const near = neighbours[size][from];
    const to = near[pick(random, near.length)];
    const [cell, area] = random() < 0.5 ? [from, best.areas[to]] : [to, best.areas[from]];
    if (area === best.areas[cell] || isStar.has(cell)) continue;
    if (!isWholeWithout(size, best.areas, cell)) continue;
    const next = tryOut(best.areas.with(cell, area));
    const isBetter = next.left < best.left || (next.left === best.left && next.groups >= best.groups);
    if (isBetter) best = next;
  }
  return best.areas;
}

/** The same kind and seed always give the same puzzle, which never needs a guess. */
export function createPuzzle(kind: Kind, seed: number): Puzzle {
  if (!isKind(kind)) throw new RangeError(`The kind must be from 0 to ${kinds.length - 1}.`);
  if (!isSeed(seed)) throw new RangeError('The seed must be an unsigned 32-bit integer.');
  const shape = kinds[kind];
  const random = createRandom(seed);
  for (;;) {
    const solution = placeStars(shape, random);
    const grown = growAreas(shape, solution, random);
    const areas = grown && reshape(shape, solution, grown, random);
    if (!areas) continue;
    const { size, stars } = shape;
    return { kind, seed, size, stars, areas, solution };
  }
}

const allUnits = new WeakMap<readonly number[], readonly Unit[]>();
/** Rows, columns and areas, made once for each puzzle. */
export function unitsFor(board: Board): readonly Unit[] {
  const known = allUnits.get(board.areas);
  if (known) return known;
  const made = unitsOf(board);
  allUnits.set(board.areas, made);
  return made;
}

export const startMarks = ({ areas }: Board): Marks => new Array<number>(areas.length).fill(EMPTY);

/** The cells that the stars on the board already rule out, right or wrong. */
export function ruledOut(board: Board, marks: Marks): ReadonlySet<number> {
  const stars = marks.map((mark) => (mark === STAR ? STAR : EMPTY));
  const after = settle(board, unitsFor(board), stars);
  return new Set(after.flatMap((state, cell) => (state === CROSS ? [cell] : [])));
}

/** What a tap does: a cross, then a star, then nothing. A ruled out cell has its cross already. */
export function cycle(board: Board, marks: Marks, cell: number): Marks {
  if (marks[cell] === undefined) throw new RangeError('No such cell.');
  const isOut = marks[cell] === CROSS || ruledOut(board, marks).has(cell);
  return marks.with(cell, marks[cell] === STAR ? EMPTY : isOut ? STAR : CROSS);
}

/** Put the same mark on some cells. */
export const fill = (marks: Marks, cells: readonly number[], mark: number): Marks => {
  const chosen = new Set(cells);
  return marks.map((old, cell) => (chosen.has(cell) ? mark : old));
};

/** Stars that touch, and all stars of a row, column or area with too many. */
export function clashesOf(board: Board, marks: Marks): ReadonlySet<number> {
  const stars = marks.flatMap((mark, cell) => (mark === STAR ? [cell] : []));
  const touching = stars.filter((one) => stars.some((two) => isTouching(board.size, one, two)));
  const crowded = unitsFor(board)
    .map((cells) => cells.filter((cell) => marks[cell] === STAR))
    .filter((own) => own.length > board.stars)
    .flat();
  return new Set([...touching, ...crowded]);
}

export const starCount = (marks: Marks): number => marks.filter((mark) => mark === STAR).length;

export const isSolved = ({ solution }: Puzzle, marks: Marks): boolean =>
  starCount(marks) === solution.length && solution.every((cell) => marks[cell] === STAR);

/** The next useful thing to know: a wrong mark first, then the simplest deduction. */
export function hintFor(puzzle: Puzzle, marks: Marks): Hint | null {
  if (isSolved(puzzle, marks)) return null;
  const isStar = new Set(puzzle.solution);
  const isWrong = (mark: number, cell: number) =>
    mark === STAR ? !isStar.has(cell) : mark === CROSS && isStar.has(cell);
  // A wrong star misleads more than a wrong cross, so it comes first.
  const wrong = marks
    .flatMap((mark, cell) => (isWrong(mark, cell) ? [cell] : []))
    .toSorted((one, two) => marks[two] - marks[one])[0];
  if (wrong !== undefined) {
    return { reason: 'wrong', cells: [wrong], adds: [wrong], isStar: false, lines: 0 };
  }
  return nextStep(puzzle, unitsFor(puzzle), marks);
}

/** Do what a hint says. A wrong mark is taken away. */
export const applyHint = (marks: Marks, { reason, adds, isStar }: Hint): Marks =>
  fill(marks, adds, reason === 'wrong' ? EMPTY : isStar ? STAR : CROSS);
