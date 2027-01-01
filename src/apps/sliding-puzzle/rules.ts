import { createRandom } from '../../lib/game/random.ts';

/** The sizes of the board. The classic one comes first, because every first visit opens it. */
export const sizes = [4, 3, 5] as const;
/** The place of a size in `sizes`, or -1. */
export const kindOf = (size: number): number => sizes.findIndex((one) => one === size);

/** The tile in each cell, row by row from the top left. 0 is the gap. */
export type Tiles = readonly number[];
/** `moves` counts every tile that moved, so a row of three counts three. */
export type Marks = { tiles: Tiles; moves: number };
export type Puzzle = { kind: number; seed: number; size: number; start: Tiles };

export const MAX_MOVES = 99_999;
const GAP = 0;
/** A new board is at least this far from finished: the sum of the distances of all tiles. */
const LEAST_DISTANCE: Record<number, number> = { 3: 12, 4: 32, 5: 68 };

/** The tile that belongs in this cell of the finished board. */
export const goalTile = (size: number, cell: number): number => (cell + 1) % (size * size);
/** The cell where this tile belongs. */
export const goalCell = (size: number, tile: number): number => (tile + size * size - 1) % (size * size);

export function distance(size: number, one: number, two: number): number {
  return (
    Math.abs(Math.floor(one / size) - Math.floor(two / size)) + Math.abs((one % size) - (two % size))
  );
}

const distanceLeft = (size: number, tiles: Tiles): number =>
  tiles.reduce((sum, tile, cell) => sum + (tile ? distance(size, cell, goalCell(size, tile)) : 0), 0);

/**
 * Half of all orders can never be finished. Each slide swaps the gap with a tile and moves the gap
 * by one, so the order is odd exactly when the gap is an odd number of steps from its corner.
 */
export function canBeSolved(size: number, tiles: Tiles): boolean {
  const order = tiles.map((tile) => goalCell(size, tile));
  let swaps = 0;
  for (let cell = 0; cell < order.length; cell++) {
    while (order[cell] !== cell) {
      const other = order[cell];
      [order[cell], order[other]] = [order[other], other];
      swaps++;
    }
  }
  return swaps % 2 === distance(size, tiles.indexOf(GAP), size * size - 1) % 2;
}

/** The same seed always gives the same board. Changing this changes every link already sent. */
export function createPuzzle(kind: number, seed: number): Puzzle {
  const size = sizes[kind];
  if (!size) throw new RangeError('This size does not exist.');
  const random = createRandom(seed);
  for (;;) {
    const tiles = Array.from({ length: size * size - 1 }, (_, index) => index + 1);
    for (let last = tiles.length - 1; last > 0; last--) {
      const other = Math.floor(random() * (last + 1));
      [tiles[last], tiles[other]] = [tiles[other], tiles[last]];
    }
    tiles.push(GAP);
    if (!canBeSolved(size, tiles)) [tiles[0], tiles[1]] = [tiles[1], tiles[0]];
    if (distanceLeft(size, tiles) >= LEAST_DISTANCE[size]) return { kind, seed, size, start: tiles };
  }
}

export const startMarks = ({ start }: Puzzle): Marks => ({ tiles: start, moves: 0 });

export const isSolved = ({ size }: Pick<Puzzle, 'size'>, { tiles }: Pick<Marks, 'tiles'>): boolean =>
  tiles.every((tile, cell) => tile === goalTile(size, cell));

/**
 * The cells whose tiles move when this one is pressed, the one beside the gap first. There are none
 * when the cell is not in the row or column of the gap.
 */
export function lineTo(size: number, tiles: Tiles, cell: number): number[] {
  const gap = tiles.indexOf(GAP);
  const isRow = Math.floor(gap / size) === Math.floor(cell / size);
  if (cell === gap || (!isRow && gap % size !== cell % size)) return [];
  const step = Math.sign(cell - gap) * (isRow ? 1 : size);
  return Array.from({ length: distance(size, gap, cell) }, (_, index) => gap + step * (index + 1));
}

/** Slide the tile in this cell, with all between it and the gap. The same marks when it cannot. */
export function slide(size: number, marks: Marks, cell: number): Marks {
  const line = lineTo(size, marks.tiles, cell);
  if (!line.length) return marks;
  const tiles = [...marks.tiles];
  let gap = tiles.indexOf(GAP);
  for (const from of line) {
    tiles[gap] = tiles[from];
    gap = from;
  }
  tiles[gap] = GAP;
  return { tiles, moves: Math.min(MAX_MOVES, marks.moves + line.length) };
}

/** The cells beside this one. */
function besides(size: number, cell: number): number[] {
  const [row, column] = [Math.floor(cell / size), cell % size];
  return [
    ...(row > 0 ? [cell - size] : []),
    ...(column > 0 ? [cell - 1] : []),
    ...(column < size - 1 ? [cell + 1] : []),
    ...(row < size - 1 ? [cell + size] : []),
  ];
}

/**
 * The order in which people finish a board: the upper rows from the left, with the last two tiles
 * of a row together, then the two lowest rows column by column, and three tiles at the end.
 */
export function stagesOf(size: number): number[][] {
  const stages: number[][] = [];
  for (let row = 0; row < size - 2; row++) {
    const first = row * size + 1;
    for (let column = 0; column < size - 2; column++) stages.push([first + column]);
    stages.push([first + size - 2, first + size - 1]);
  }
  for (let column = 0; column < size - 2; column++) {
    const upper = (size - 2) * size + column + 1;
    stages.push([upper, upper + size]);
  }
  const upper = (size - 1) * size - 1;
  stages.push([upper, upper + 1, upper + size]);
  return stages;
}

export type Hint = {
  /** tile: one goes home. pair: two only fit together. end: the last three turn in a circle. */
  reason: 'tile' | 'pair' | 'end';
  /** The tiles that come next. */
  tiles: readonly number[];
  /** Where they belong, in the same order. */
  goals: readonly number[];
  /** The cells to press one after the other. Each moves one tile. */
  path: readonly number[];
};

/** The shortest way to bring these tiles home without moving a fixed cell. */
function wayHome(
  size: number,
  tiles: Tiles,
  wanted: readonly number[],
  fixed: ReadonlySet<number>,
): number[] | null {
  const count = size * size;
  const goals = wanted.map((tile) => goalCell(size, tile));
  // The places of the gap and of the wanted tiles are all that matters, written as one number.
  const write = (places: readonly number[]) => places.reduce((sum, place) => sum * count + place, 0);
  const first = [GAP, ...wanted].map((tile) => tiles.indexOf(tile));
  const cameFrom = new Map<number, number>([[write(first), -1]]);
  let edge: number[][] = [first];
  while (edge.length) {
    const next: number[][] = [];
    for (const places of edge) {
      if (goals.every((goal, index) => places[index + 1] === goal)) {
        const path: number[] = [];
        // The gap goes where the pressed tile was, so its places are the cells to press.
        for (let at = write(places); cameFrom.get(at) !== -1; at = cameFrom.get(at)!) {
          path.unshift(Math.floor(at / count ** wanted.length));
        }
        return path;
      }
      const [gap] = places;
      for (const cell of besides(size, gap)) {
        if (fixed.has(cell)) continue;
        const moved = places.map((place, index) => (index === 0 ? cell : place === cell ? gap : place));
        const key = write(moved);
        if (cameFrom.has(key)) continue;
        cameFrom.set(key, write(places));
        next.push(moved);
      }
    }
    edge = next;
  }
  return null;
}

/** The first tiles that are not home yet, and how to bring them there. */
export function hintFor({ size }: Pick<Puzzle, 'size'>, { tiles }: Pick<Marks, 'tiles'>): Hint | null {
  const fixed = new Set<number>();
  for (const stage of stagesOf(size)) {
    const goals = stage.map((tile) => goalCell(size, tile));
    if (!goals.every((goal, index) => tiles[goal] === stage[index])) {
      const path = wayHome(size, tiles, stage, fixed);
      if (!path) return null;
      const reason = stage.length === 1 ? 'tile' : stage.length === 2 ? 'pair' : 'end';
      return { reason, tiles: stage, goals, path };
    }
    for (const goal of goals) fixed.add(goal);
  }
  // All tiles are home but the gap is not in its corner. That is not possible: it is the last cell.
  return null;
}

/** All slides of a hint at once. */
export const applyHint = (size: number, marks: Marks, { path }: Hint): Marks =>
  path.reduce((after, cell) => slide(size, after, cell), marks);

/**
 * The fewest slides from here to the finished board, only for 3 x 3: larger boards can take far too
 * long. It tries longer and longer ways and leaves each one that cannot arrive in time.
 */
export function fewestMoves(size: number, start: Tiles): number | null {
  if (size !== 3 || !canBeSolved(size, start)) return null;
  const tiles = [...start];
  /** The length of the shortest way that was cut off, or -1 when the board is finished. */
  const search = (gap: number, before: number, done: number, left: number, limit: number): number => {
    if (done + left > limit) return done + left;
    if (left === 0) return -1;
    let least = Infinity;
    for (const cell of besides(size, gap)) {
      if (cell === before) continue;
      const tile = tiles[cell];
      const goal = goalCell(size, tile);
      const change = distance(size, gap, goal) - distance(size, cell, goal);
      [tiles[gap], tiles[cell]] = [tile, GAP];
      const found = search(cell, gap, done + 1, left + change, limit);
      [tiles[gap], tiles[cell]] = [GAP, tile];
      if (found === -1) return -1;
      least = Math.min(least, found);
    }
    return least;
  };
  let limit = distanceLeft(size, tiles);
  for (;;) {
    const found = search(tiles.indexOf(GAP), -1, 0, distanceLeft(size, tiles), limit);
    if (found === -1) return limit;
    limit = found;
  }
}
