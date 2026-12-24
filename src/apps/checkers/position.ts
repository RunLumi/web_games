import type { Side } from '../../lib/game/turns.ts';

/**
 * The rule sets, each under the country or federation it is known by.
 * The order is part of every link: only add to the end.
 */
export const rules = [
  'american',
  'international',
  'brazilian',
  'russian',
  'spanish',
  'turkish',
] as const;
export type Rule = (typeof rules)[number];

/** 0 is empty, 1 and 2 are plain pieces, 3 and 4 are the kings of side 1 and side 2. */
export type Square = 0 | 1 | 2 | 3 | 4;

type RuleSet = {
  size: 8 | 10;
  /** Full rows of pieces per side, and empty rows behind them. */
  filledRows: number;
  emptyRowsBehind: number;
  /** Turkish pieces use every square and move in straight lines. */
  straight: boolean;
  /** Which squares are used: those where row + column is odd (1) or even (0). */
  parity: 0 | 1;
  capturesBackward: boolean;
  /** Kings cross any number of empty squares. */
  flyingKings: boolean;
  /** A piece that reaches the far row while capturing carries on as a king. */
  crownedMidCapture: boolean;
  /** `most`: take as many as possible. `mostThenKings`: of those, the most kings. */
  priority: 'any' | 'most' | 'mostThenKings';
  /** Taken pieces leave the board at once, not at the end of the move. */
  clearsAtOnce: boolean;
};

const base: RuleSet = {
  size: 8,
  filledRows: 3,
  emptyRowsBehind: 0,
  straight: false,
  parity: 1,
  capturesBackward: true,
  flyingKings: true,
  crownedMidCapture: false,
  priority: 'most',
  clearsAtOnce: false,
};

export const ruleSets: Record<Rule, RuleSet> = {
  american: { ...base, capturesBackward: false, flyingKings: false, priority: 'any' },
  international: { ...base, size: 10, filledRows: 4 },
  brazilian: base,
  russian: { ...base, crownedMidCapture: true, priority: 'any' },
  spanish: { ...base, parity: 0, capturesBackward: false, priority: 'mostThenKings' },
  turkish: {
    ...base,
    filledRows: 2,
    emptyRowsBehind: 1,
    straight: true,
    capturesBackward: false,
    clearsAtOnce: true,
  },
};

/** One whole move: every square the piece stops on after `from`, and everything it takes. */
export type Path = {
  from: number;
  stops: readonly number[];
  taken: readonly number[];
  /** What stands on the last square afterwards. */
  piece: Square;
};

const DIAGONAL = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
] as const;
const STRAIGHT = [
  [-1, 0],
  [0, -1],
  [0, 1],
  [1, 0],
] as const;

export const sideOf = (square: Square): Side | null => (square === 0 ? null : square % 2 === 1 ? 1 : 2);
export const isKing = (square: Square): boolean => square > 2;
export const kingOf = (side: Side): Square => (side === 1 ? 3 : 4);

type Geometry = {
  /** `rays[direction][cell]` lists the cells in that direction, the nearest first. */
  rays: readonly (readonly (readonly number[])[])[];
  /** Directions a plain piece moves in, and those it captures in, for side 1 and side 2. */
  steps: Record<Side, readonly number[]>;
  captures: Record<Side, readonly number[]>;
  cells: readonly number[];
};

function buildGeometry(rule: Rule): Geometry {
  const { size, straight, capturesBackward } = ruleSets[rule];
  const directions = straight ? STRAIGHT : DIAGONAL;
  const cells = Array.from({ length: size * size }, (_, cell) => cell);
  const rays = directions.map(([rowStep, columnStep]) =>
    cells.map((cell) => {
      const ray: number[] = [];
      let row = Math.floor(cell / size) + rowStep;
      let column = (cell % size) + columnStep;
      while (row >= 0 && row < size && column >= 0 && column < size) {
        ray.push(row * size + column);
        row += rowStep;
        column += columnStep;
      }
      return ray;
    }),
  );
  // Side 1 starts at the bottom, so its pieces move towards row 0.
  const forward = (side: Side) =>
    directions.flatMap(([rowStep], index) =>
      rowStep === 0 || rowStep === (side === 1 ? -1 : 1) ? [index] : [],
    );
  const every = directions.map((_, index) => index);
  const steps = { 1: forward(1), 2: forward(2) };
  return {
    rays,
    steps,
    captures: capturesBackward ? { 1: every, 2: every } : steps,
    cells: cells.filter((cell) => isUsed(rule, cell)),
  };
}

/** Whether pieces can ever stand on this square. */
export function isUsed(rule: Rule, cell: number): boolean {
  const { size, straight, parity } = ruleSets[rule];
  return straight || (Math.floor(cell / size) + (cell % size)) % 2 === parity;
}

const geometries = Object.fromEntries(rules.map((rule) => [rule, buildGeometry(rule)])) as Record<
  Rule,
  Geometry
>;
const EVERY_DIRECTION = [0, 1, 2, 3];
/** Both direction lists are in an order where opposite directions add up to this. */
const OPPOSITE_SUM = 3;

export const isFarRow = (rule: Rule, cell: number, side: Side): boolean => {
  const { size } = ruleSets[rule];
  return Math.floor(cell / size) === (side === 1 ? 0 : size - 1);
};

export function startingBoard(rule: Rule): Square[] {
  const { size, filledRows, emptyRowsBehind } = ruleSets[rule];
  return Array.from({ length: size * size }, (_, cell) => {
    if (!isUsed(rule, cell)) return 0;
    const row = Math.floor(cell / size);
    const isFilled = (fromBack: number) =>
      fromBack >= emptyRowsBehind && fromBack < emptyRowsBehind + filledRows;
    if (isFilled(row)) return 2;
    return isFilled(size - 1 - row) ? 1 : 0;
  });
}

type Hop = { over: number; to: number; direction: number };

/** Every single capture from `at`. The moving piece itself must already be off the board. */
function hopsFrom(
  rule: Rule,
  board: readonly Square[],
  at: number,
  piece: Square,
  taken: readonly number[],
  cameFrom: number,
): Hop[] {
  const { flyingKings, clearsAtOnce } = ruleSets[rule];
  const { rays, captures } = geometries[rule];
  const side = sideOf(piece)!;
  const flies = flyingKings && isKing(piece);
  const hops: Hop[] = [];
  for (const direction of isKing(piece) ? EVERY_DIRECTION : captures[side]) {
    if (cameFrom >= 0 && direction === OPPOSITE_SUM - cameFrom) continue;
    const ray = rays[direction][at];
    const isEmpty = (cell: number) => board[cell] === 0 || (clearsAtOnce && taken.includes(cell));
    let index = 0;
    while (flies && index < ray.length && isEmpty(ray[index])) index++;
    const over = ray[index];
    if (over === undefined || isEmpty(over)) continue;
    // A taken piece that is still on the board blocks the way: it cannot be jumped twice.
    if (sideOf(board[over]) === side || taken.includes(over)) continue;
    for (index++; index < ray.length && isEmpty(ray[index]); index++) {
      hops.push({ over, to: ray[index], direction });
      if (!flies) break;
    }
  }
  return hops;
}

function capturesFrom(rule: Rule, board: Square[], from: number): Path[] {
  const { crownedMidCapture, priority } = ruleSets[rule];
  const start = board[from];
  const side = sideOf(start)!;
  const paths: Path[] = [];

  const crownIfThere = (piece: Square, at: number) =>
    !isKing(piece) && isFarRow(rule, at, side) ? kingOf(side) : piece;

  function follow(at: number, piece: Square, stops: number[], taken: number[], hops: Hop[]) {
    if (!hops.length) {
      if (taken.length) paths.push({ from, stops, taken, piece: crownIfThere(piece, at) });
      return;
    }
    const reached = hops.map(({ over, to, direction }) => {
      const moved = crownedMidCapture ? crownIfThere(piece, to) : piece;
      const nowTaken = [...taken, over];
      return { over, to, moved, nowTaken, next: hopsFrom(rule, board, to, moved, nowTaken, direction) };
    });
    for (const { over, to, moved, nowTaken, next } of reached) {
      // Where the count does not decide, a king must still land where it can carry on.
      const mustLandElsewhere =
        priority === 'any' &&
        !next.length &&
        reached.some((other) => other.over === over && other.next.length > 0);
      if (!mustLandElsewhere) follow(to, moved, [...stops, to], nowTaken, next);
    }
  }

  // The piece has left its first square, so it may cross it again.
  board[from] = 0;
  follow(from, start, [], [], hopsFrom(rule, board, from, start, [], -1));
  board[from] = start;
  return paths;
}

function preferred(rule: Rule, board: readonly Square[], paths: Path[]): Path[] {
  const { priority } = ruleSets[rule];
  if (priority === 'any' || paths.length < 2) return paths;
  const kingsIn = ({ taken }: Path) => taken.filter((cell) => isKing(board[cell])).length;
  const worth = (path: Path) =>
    path.taken.length * 100 + (priority === 'mostThenKings' ? kingsIn(path) : 0);
  const best = Math.max(...paths.map(worth));
  return paths.filter((path) => worth(path) === best);
}

/** Every legal capture for `side`. `board` is used as scratch space and comes back unchanged. */
export function capturePaths(rule: Rule, board: Square[], side: Side): Path[] {
  const paths: Path[] = [];
  for (const cell of geometries[rule].cells) {
    if (sideOf(board[cell]) !== side) continue;
    // Not spread into `push`: a king can have more routes than a call has room for arguments.
    for (const path of capturesFrom(rule, board, cell)) paths.push(path);
  }
  return preferred(rule, board, paths);
}

function quietPaths(rule: Rule, board: readonly Square[], side: Side): Path[] {
  const { rays, steps, cells } = geometries[rule];
  const { flyingKings } = ruleSets[rule];
  const paths: Path[] = [];
  for (const from of cells) {
    const piece = board[from];
    if (sideOf(piece) !== side) continue;
    const king = isKing(piece);
    for (const direction of king ? EVERY_DIRECTION : steps[side]) {
      for (const to of rays[direction][from]) {
        if (board[to] !== 0) break;
        const after = isFarRow(rule, to, side) ? kingOf(side) : piece;
        paths.push({ from, stops: [to], taken: [], piece: after });
        if (!king || !flyingKings) break;
      }
    }
  }
  return paths;
}

/** Every legal move. A capture must be made when there is one. */
export function pathsFor(rule: Rule, board: Square[], side: Side): Path[] {
  const captures = capturePaths(rule, board, side);
  return captures.length ? captures : quietPaths(rule, board, side);
}

/** Play a whole move on `board` in place. Returns what was taken, for `takeBack`. */
export function applyPath(board: Square[], { from, stops, taken, piece }: Path): Square[] {
  const removed = taken.map((cell) => board[cell]);
  board[from] = 0;
  for (const cell of taken) board[cell] = 0;
  board[stops[stops.length - 1]] = piece;
  return removed;
}

export function takeBack(board: Square[], path: Path, moved: Square, removed: readonly Square[]) {
  board[path.stops[path.stops.length - 1]] = 0;
  path.taken.forEach((cell, index) => (board[cell] = removed[index]));
  board[path.from] = moved;
}
