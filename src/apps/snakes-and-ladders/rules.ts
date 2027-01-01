import { createRandom } from '../../lib/game/random.ts';

/** Squares count from 1, bottom left, in rows that turn at each end. 0 is the place before the board. */
export const sizes = [6, 8, 10] as const;
export type Size = (typeof sizes)[number];

/** From one square to another: up is a ladder, down is a snake. */
export type Jump = readonly [from: number, to: number];
export type Note = { square: number; text: string; answer: string };
export type Board = {
  size: Size;
  jumps: readonly Jump[];
  title: string;
  notes: readonly Note[];
};
/** exact: a throw that is too high bounces back from the last square. again: a six throws once more. */
export type Options = { exact: boolean; again: boolean };

export const MAX_JUMPS = 24;
export const MAX_NOTES = 40;
export const MAX_NOTE = 100;
export const MAX_ANSWER = 60;
export const MAX_TITLE = 60;
export const MIN_SEATS = 2;
export const MAX_SEATS = 6;

export const squaresOf = (size: number): number => size * size;
export const isSize = (size: unknown): size is Size => sizes.includes(size as Size);

/** Column from the left and row from the top. */
export function placeOf(size: number, square: number): { column: number; row: number } {
  const up = Math.floor((square - 1) / size);
  const along = (square - 1) % size;
  return { column: up % 2 === 0 ? along : size - 1 - along, row: size - 1 - up };
}

export const jumpFrom = (board: Pick<Board, 'jumps'>, square: number): Jump | undefined =>
  board.jumps.find(([from]) => from === square);

export type Move = {
  /** Every square the piece stands on, one step at a time, without the ladder or snake. */
  steps: number[];
  /** Where the throw ends, before a ladder or snake. */
  landed: number;
  to: number;
  jump: 'ladder' | 'snake' | null;
};

export function moveFrom(
  board: Pick<Board, 'size' | 'jumps'>,
  from: number,
  roll: number,
  exact: boolean,
): Move {
  const last = squaresOf(board.size);
  if (!Number.isInteger(roll) || roll < 1 || roll > 6) throw new RangeError('A throw is 1 to 6.');
  if (!Number.isInteger(from) || from < 0 || from >= last) {
    throw new RangeError(`A piece that moves stands on 0 to ${last - 1}.`);
  }
  const steps: number[] = [];
  let at = from;
  let way = 1;
  for (let step = 0; step < roll; step++) {
    if (at === last) {
      if (!exact) break;
      way = -1;
    }
    at += way;
    steps.push(at);
  }
  const jump = jumpFrom(board, at);
  return {
    steps,
    landed: at,
    to: jump?.[1] ?? at,
    jump: !jump ? null : jump[1] > jump[0] ? 'ladder' : 'snake',
  };
}

/**
 * How many throws one player needs on average, or null when a board can trap a piece for good. Every
 * square gives one linear equation; they are solved together.
 */
export function averageThrows(board: Pick<Board, 'size' | 'jumps'>, exact: boolean): number | null {
  const last = squaresOf(board.size);
  const next = Array.from({ length: last }, (_, from) =>
    [1, 2, 3, 4, 5, 6].map((roll) => moveFrom(board, from, roll, exact).to),
  );
  // Squares from which the last one can be reached.
  const reaches = new Set([last]);
  for (let grown = true; grown;) {
    grown = false;
    next.forEach((targets, from) => {
      if (reaches.has(from) || !targets.some((to) => reaches.has(to))) return;
      reaches.add(from);
      grown = true;
    });
  }
  const seen = new Set([0]);
  for (const from of seen) if (from !== last) next[from].forEach((to) => seen.add(to));
  if ([...seen].some((square) => !reaches.has(square))) return null;

  const used = [...seen].filter((square) => square !== last);
  const indexOf = new Map(used.map((square, index) => [square, index]));
  const rows = used.map((from, index) => {
    const row = new Float64Array(used.length + 1);
    row[index] = 1;
    row[used.length] = 1;
    for (const to of next[from]) if (to !== last) row[indexOf.get(to)!] -= 1 / 6;
    return row;
  });
  for (let pivot = 0; pivot < rows.length; pivot++) {
    let best = pivot;
    for (let row = pivot + 1; row < rows.length; row++) {
      if (Math.abs(rows[row][pivot]) > Math.abs(rows[best][pivot])) best = row;
    }
    [rows[pivot], rows[best]] = [rows[best], rows[pivot]];
    for (let row = pivot + 1; row < rows.length; row++) {
      const factor = rows[row][pivot] / rows[pivot][pivot];
      if (!factor) continue;
      for (let column = pivot; column <= used.length; column++) {
        rows[row][column] -= factor * rows[pivot][column];
      }
    }
  }
  const throws = new Float64Array(used.length);
  for (let row = rows.length - 1; row >= 0; row--) {
    let sum = rows[row][used.length];
    for (let column = row + 1; column < used.length; column++) sum -= rows[row][column] * throws[column];
    throws[row] = sum / rows[row][row];
  }
  return throws[indexOf.get(0)!];
}

export type JumpProblem = { reason: 'jumps' | 'stuck'; at?: string };

/** The first thing that keeps these ladders and snakes from making a board, or null. */
export function problemWith(size: Size, jumps: readonly Jump[]): JumpProblem | null {
  const last = squaresOf(size);
  const used = new Set<number>();
  if (jumps.length > MAX_JUMPS) return { reason: 'jumps', at: jumps[MAX_JUMPS].join('-') };
  for (const jump of jumps) {
    const [from, to] = jump;
    const isInside = [from, to].every(
      (square) => Number.isInteger(square) && square >= 1 && square <= last,
    );
    // A piece that leaves the last square, or the first one at once, would make no sense.
    if (!isInside || from === to || from === last || used.has(from) || used.has(to)) {
      return { reason: 'jumps', at: jump.join('-') };
    }
    used.add(from).add(to);
  }
  // The harder way to finish decides, because players can change it during a game.
  return averageThrows({ size, jumps }, true) === null ? { reason: 'stuck' } : null;
}

type Point = { x: number; y: number };
export function middleOf(size: number, square: number): Point {
  const { column, row } = placeOf(size, square);
  return { x: column + 0.5, y: row + 0.5 };
}

const turn = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const crosses = (a: Point, b: Point, c: Point, d: Point) =>
  turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
function distance(point: Point, a: Point, b: Point): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const along = ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy);
  const near = Math.min(1, Math.max(0, along));
  return Math.hypot(point.x - a.x - near * dx, point.y - a.y - near * dy);
}

const counts: Record<Size, number> = { 6: 3, 8: 5, 10: 7 };
/** A ready board must not keep one player throwing for longer than this on average. */
export const MOST_THROWS: Record<Size, number> = { 6: 18, 8: 30, 10: 42 };

/** As many ladders as snakes, which do not cross and keep clear of each other's ends. */
export function createJumps(size: Size, seed: number): Jump[] {
  const random = createRandom(seed);
  const last = squaresOf(size);
  const draw = (from: number, to: number) => from + Math.floor(random() * (to - from + 1));
  for (;;) {
    const jumps: Jump[] = [];
    for (let tries = 0; tries < 400 && jumps.length < counts[size] * 2; tries++) {
      const low = draw(2, last - size);
      const high = draw(low + 2, last - 1);
      const [a, b] = [middleOf(size, low), middleOf(size, high)];
      const rows = a.y - b.y;
      if (rows < 1 || rows > size * 0.65 || Math.abs(a.x - b.x) > Math.max(2, rows)) continue;
      const isClear = jumps.every((jump) => {
        const [c, d] = [middleOf(size, jump[0]), middleOf(size, jump[1])];
        return (
          !crosses(a, b, c, d) &&
          Math.min(distance(a, c, d), distance(b, c, d), distance(c, a, b), distance(d, a, b)) > 0.7
        );
      });
      if (isClear) jumps.push(jumps.length % 2 === 0 ? [low, high] : [high, low]);
    }
    if (jumps.length < counts[size] * 2 || problemWith(size, jumps)) continue;
    if (averageThrows({ size, jumps }, true)! <= MOST_THROWS[size]) {
      return jumps.sort(([a], [b]) => a - b);
    }
  }
}

export const createBoard = (size: Size, seed: number): Board => ({
  size,
  jumps: createJumps(size, seed),
  title: '',
  notes: [],
});

export type Game = {
  places: readonly number[];
  throws: readonly number[];
  turn: number;
  /** The seat that reached the last square. */
  winner: number | null;
  last: (Move & { seat: number; from: number; roll: number }) | null;
  /** A square with a question waits for an answer. */
  asked: Note | null;
};

export const createGame = (seats: number, turn = 0): Game => ({
  places: Array.from({ length: seats }, () => 0),
  throws: Array.from({ length: seats }, () => 0),
  turn,
  winner: null,
  last: null,
  asked: null,
});

const replaced = <T>(items: readonly T[], index: number, item: T): T[] =>
  items.map((old, at) => (at === index ? item : old));

const turnAfter = (game: Game, { again }: Options): number =>
  again && game.last?.roll === 6 ? game.turn : (game.turn + 1) % game.places.length;

/** Play one throw. `isAsked` is false for the computer, which reads no questions. */
export function play(board: Board, options: Options, game: Game, roll: number, isAsked = true): Game {
  if (game.winner !== null || game.asked) throw new RangeError('No throw is due.');
  const seat = game.turn;
  const from = game.places[seat];
  const move = moveFrom(board, from, roll, options.exact);
  const after: Game = {
    ...game,
    places: replaced(game.places, seat, move.to),
    throws: replaced(game.throws, seat, game.throws[seat] + 1),
    last: { ...move, seat, from, roll },
  };
  if (move.to === squaresOf(board.size)) return { ...after, winner: seat };
  const asked = (isAsked && board.notes.find(({ square }) => square === move.to)) || null;
  return asked ? { ...after, asked } : { ...after, turn: turnAfter(after, options) };
}

/** After a question: the piece stays, or goes back to where the throw began. */
export function answer(options: Options, game: Game, isRight: boolean): Game {
  if (!game.asked || !game.last) throw new RangeError('No question is open.');
  const places = isRight ? game.places : replaced(game.places, game.turn, game.last.from);
  return { ...game, places, asked: null, turn: turnAfter(game, options) };
}
