import { createRandom } from '../../lib/game/random.ts';
import {
  cellsOf,
  edgeBetween,
  isInOrder,
  isWithinRooms,
  roomsOf,
  viewOf,
  waysOf,
  type Lines,
  type Shape,
} from './grid.ts';
import { nextStep, solve, type Reason, type Step } from './solver.ts';

export type Level = 'easy' | 'hard';
export type Kind = number;
export type Puzzle = Shape & {
  kind: Kind;
  seed: number;
  /** The cells of the finished line, from 1 to the last number. */
  path: readonly number[];
};
export type Hint = Omit<Step, 'reason'> & { reason: Reason | 'wrong' };

/** `numbers`: how many there are. `traps`: how often a hard puzzle needs a look ahead, at least. */
export const kinds = [
  { size: 6, level: 'easy', numbers: 8, traps: 0 },
  { size: 6, level: 'hard', numbers: 5, traps: 2 },
  { size: 7, level: 'easy', numbers: 10, traps: 0 },
  { size: 7, level: 'hard', numbers: 6, traps: 3 },
  { size: 8, level: 'easy', numbers: 12, traps: 0 },
  { size: 8, level: 'hard', numbers: 8, traps: 4 },
] as const satisfies readonly { size: number; level: Level; numbers: number; traps: number }[];

export const kindOf = (size: number, level: Level): Kind =>
  kinds.findIndex((kind) => kind.size === size && kind.level === level);

export const noLines = ({ size }: Pick<Shape, 'size'>): Lines =>
  Array.from({ length: 2 * size * size }, () => false);

/** The edges along a list of cells side by side. */
export function linesAlong(size: number, path: readonly number[]): Lines {
  const lines = [...noLines({ size })];
  for (let index = 1; index < path.length; index++) {
    lines[edgeBetween(size, path[index - 1], path[index])!] = true;
  }
  return lines;
}

function shuffle<T>(list: readonly T[], random: () => number): T[] {
  const mixed = [...list];
  for (let index = mixed.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [mixed[index], mixed[other]] = [mixed[other], mixed[index]];
  }
  return mixed;
}

/** A line through every cell: one that goes to and fro, with its ends tied anew many times. */
function wander(size: number, random: () => number): number[] {
  let path = Array.from({ length: size * size }, (_, index) => {
    const row = Math.floor(index / size);
    return row % 2 ? (row + 1) * size - 1 - (index % size) : index;
  });
  const ways = waysOf(size);
  for (let turn = 0; turn < size * size * 12; turn++) {
    if (random() < 0.5) path.reverse();
    const end = path.at(-1)!;
    const beside = ways[end].filter(({ to }) => to !== path.at(-2));
    const at = path.indexOf(beside[Math.floor(random() * beside.length)].to);
    path = [...path.slice(0, at + 1), ...path.slice(at + 1).reverse()];
  }
  return path;
}

/** Numbers on both ends and between them, never on two cells in a row. */
function numbersOn(path: readonly number[], count: number, random: () => number): number[] {
  const places = [0, path.length - 1];
  for (const place of shuffle([...path.keys()], random)) {
    if (places.length === count) break;
    if (places.every((other) => Math.abs(other - place) > 1)) places.push(place);
  }
  const numbers = path.map(() => 0);
  places.sort((one, other) => one - other);
  for (const [index, place] of places.entries()) numbers[path[place]] = index + 1;
  return numbers;
}

const count = (lines: Lines) => lines.filter(Boolean).length;

/** After these, one look ahead is enough. */
const MAX_ATTEMPTS = 12;
/** Never reached in tests. It only makes sure that there is an end. */
const LAST_ATTEMPT = 500;

/** The same seed always gives the same puzzle. Certain steps finish it, so it has one solution. */
export function createPuzzle(kind: Kind, seed: number): Puzzle {
  const { size, level, numbers: amount, traps } = kinds[kind];
  const isHard = level === 'hard';
  const random = createRandom(seed);
  const length = size * size - 1;
  let best: { traps: number; puzzle: Puzzle } | null = null;
  for (let attempt = 0; ; attempt++) {
    const path = wander(size, random);
    const numbers = numbersOn(path, amount, random);
    const answer = linesAlong(size, path);
    const walls = new Set<number>();
    const shape: Shape = { size, numbers, walls };
    const spare = shuffle(
      [...answer.keys()].filter((edge) => !answer[edge] && cellsOf(size, edge)),
      random,
    );
    // Add walls where the steps come to a stop, then take away those that are not needed.
    for (let { lines } = solve(shape, noLines(shape), isHard); count(lines) < length;) {
      const { degrees } = viewOf(shape, lines);
      const rooms = roomsOf(shape);
      const isOpen = (cell: number) => degrees[cell] < rooms[cell];
      const wall = spare.find((edge) => !walls.has(edge) && cellsOf(size, edge)!.every(isOpen));
      if (wall === undefined) break;
      walls.add(wall);
      ({ lines } = solve(shape, lines, isHard));
    }
    for (const wall of shuffle([...walls], random)) {
      walls.delete(wall);
      if (count(solve(shape, noLines(shape), isHard).lines) < length) walls.add(wall);
    }
    const result = solve(shape, noLines(shape), isHard);
    if (count(result.lines) < length) continue;
    // Most boards turn out easy, so the hardest one is kept.
    if (!best || result.traps > best.traps) {
      best = { traps: result.traps, puzzle: { kind, seed, size, numbers, walls, path } };
    }
    const isEnough = best.traps >= (attempt < MAX_ATTEMPTS ? traps : Math.min(traps, 1));
    if (isEnough || attempt >= LAST_ATTEMPT) return best.puzzle;
  }
}

/** Numbers that do not follow each other on their line. */
export function clashesOf(shape: Shape, lines: Lines): ReadonlySet<number> {
  const { pieceOf } = viewOf(shape, lines);
  const found = new Set<number>();
  for (const { cells, numbers } of new Set(pieceOf)) {
    if (isInOrder(numbers)) continue;
    const places = cells.filter((cell) => shape.numbers[cell]);
    for (const [index, cell] of places.entries()) {
      const before = places[index - 1];
      if (before === undefined) continue;
      const step = Math.abs(shape.numbers[cell] - shape.numbers[before]);
      const turned = index > 1 && places[index - 2];
      const isBack = turned !== false && shape.numbers[turned] === shape.numbers[cell];
      if (step !== 1 || isBack) found.add(before).add(cell);
    }
  }
  return found;
}

/** Take away the part of a line behind a cell that has no room left. */
function cutBehind(shape: Shape, lines: Lines, cell: number): Lines {
  const { cells } = viewOf(shape, lines).pieceOf[cell];
  const last = Math.max(...shape.numbers);
  const at = cells.indexOf(cell);
  const ends = [cells[0], cells.at(-1)!].map((end) => shape.numbers[end]);
  // The part that comes from the first number stays, or from the last one, or the longer part.
  const isTurned =
    at === 0
      ? false
      : at === cells.length - 1
        ? true
        : ends.includes(1)
          ? ends[1] === 1
          : ends.includes(last)
            ? ends[1] === last
            : at < cells.length - 1 - at;
  const lost = isTurned ? cells.slice(0, at + 1) : cells.slice(at);
  const left = [...lines];
  for (let index = 1; index < lost.length; index++) {
    left[edgeBetween(shape.size, lost[index - 1], lost[index])!] = false;
  }
  return left;
}

/** Draw a line from one cell to the next one, or null when none can be there. */
export function draw(shape: Shape, lines: Lines, from: number, to: number): Lines | null {
  const edge = edgeBetween(shape.size, from, to);
  if (edge === null || shape.walls.has(edge)) return null;
  if (lines[edge]) return lines;
  const rooms = roomsOf(shape);
  const isFull = viewOf(shape, lines).degrees[from] >= rooms[from];
  const before = isFull ? cutBehind(shape, lines, from) : lines;
  const { degrees, pieceOf } = viewOf(shape, before);
  if (degrees[to] >= rooms[to] || pieceOf[from] === pieceOf[to]) return null;
  return before.with(edge, true);
}

export const erase = (lines: Lines, edge: number): Lines => lines.with(edge, false);

/** Squares that the line goes through so far. */
export const reached = (shape: Shape, lines: Lines): number =>
  viewOf(shape, lines).degrees.filter(Boolean).length;

export function isSolved(shape: Shape, lines: Lines): boolean {
  const [{ cells, numbers }] = viewOf(shape, lines).pieceOf;
  return (
    cells.length === shape.numbers.length &&
    numbers.length === Math.max(...shape.numbers) &&
    isInOrder(numbers)
  );
}

/** The next certain step and its reason. A wrong line always comes first. */
export function hintFor(puzzle: Puzzle, lines: Lines): Hint | null {
  const answer = linesAlong(puzzle.size, puzzle.path);
  const wrong = lines.findIndex((isDrawn, edge) => isDrawn && !answer[edge]);
  if (wrong >= 0) {
    return { reason: 'wrong', cell: wrong >> 1, edges: [wrong], because: [] };
  }
  return nextStep(puzzle, lines, true);
}

export const applyHint = (lines: Lines, { reason, edges }: Hint): Lines =>
  lines.map((isDrawn, edge) => (edges.includes(edge) ? reason !== 'wrong' : isDrawn));

/** One digit for each cell: 1 for a line to the right, 2 for one down, 3 for both. */
export const packLines = (lines: Lines): string =>
  Array.from({ length: lines.length / 2 }, (_, cell) =>
    String(Number(lines[2 * cell]) + 2 * Number(lines[2 * cell + 1])),
  ).join('');

/** The stored lines, or null when they cannot be on this board. */
export function unpackLines(shape: Shape, text: string): Lines | null {
  const { size, walls } = shape;
  if (text.length !== size * size || !/^[0-3]*$/.test(text)) return null;
  const lines = [...text].flatMap((digit) => [Number(digit) % 2 > 0, Number(digit) > 1]);
  const isLoose = lines.some((isDrawn, edge) => isDrawn && (walls.has(edge) || !cellsOf(size, edge)));
  if (isLoose) return null;
  // Lines that branch cannot be followed, so they must be ruled out first.
  if (!isWithinRooms(shape, lines)) return null;
  // A ring has no end, so nothing leads to its cells.
  const { pieceOf } = viewOf(shape, lines);
  return lines.every((_, edge) => pieceOf[edge >> 1]) ? lines : null;
}
