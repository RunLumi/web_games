import { createRandom } from '../../lib/game/random.ts';
import { otherSide, type Side, type Turns } from '../../lib/game/turns.ts';

/**
 * `classic`: backgammon. `long`: long nardy, no hitting and one checker blocks a point.
 * `pin`: plakoto, a lone checker is pinned instead of hit. `quick`: backgammon with three checkers.
 * The order is part of every link: only add to the end.
 */
export const rules = ['classic', 'long', 'pin', 'quick'] as const;
export type Rule = (typeof rules)[number];

/**
 * Each side counts points from its own end: 24 is the furthest, 1 to 6 are home, 0 is off the board
 * and 25 is the bar. The point numbers players see are those of side 1.
 */
export const OFF = 0;
export const HEAD = 24;
export const BAR = 25;
const PLACES = 26;

/** Checkers of side 1 per place, then of side 2, then who is pinned on each point side 1 counts. */
export type Board = readonly number[];

const setups: Record<Rule, Readonly<Record<number, number>>> = {
  classic: { 24: 2, 13: 5, 8: 3, 6: 5 },
  long: { 24: 15 },
  pin: { 24: 15 },
  quick: { 24: 1, 23: 1, 22: 1 },
};
export const checkersPerSide = (rule: Rule): number => (rule === 'quick' ? 3 : 15);

const canHit = (rule: Rule) => rule === 'classic' || rule === 'quick';

/** Where the other side counts the point this side calls `place`. Works both ways. */
export const facing = (rule: Rule, place: number): number =>
  rule === 'long' ? ((place + 11) % 24) + 1 : 25 - place;

/** The number on the board for a point of this side. */
export const pointOf = (rule: Rule, side: Side, place: number): number =>
  side === 1 || place === OFF || place === BAR ? place : facing(rule, place);

export const countAt = (board: Board, side: Side, place: number): number =>
  board[(side - 1) * PLACES + place];

/** The side whose checker is held under the other one on this numbered point, or 0. */
export const pinnedOn = (board: Board, point: number): number => board[2 * PLACES + point];

/** How many steps this side still needs to take every checker off. */
export function stepsLeft(board: Board, side: Side): number {
  let sum = 0;
  for (let place = 1; place <= BAR; place++) sum += place * countAt(board, side, place);
  return sum;
}

function furthest(board: Board, side: Side): number {
  for (let place = BAR; place > 0; place--) if (countAt(board, side, place)) return place;
  return 0;
}

/** Long nardy: six points in a row may be held only when a checker of the other side is past them. */
function isForbiddenWall(board: Board, side: Side): boolean {
  const other = otherSide(side);
  let run = 0;
  let past = countAt(board, other, OFF);
  for (let place = 1; place <= 24; place++) {
    run = countAt(board, side, facing('long', place)) ? run + 1 : 0;
    // `past` counts the others in front of the wall, which starts at `place - 5`.
    if (run >= 6) return past === 0;
    if (run === 0) past += countAt(board, other, place);
  }
  return false;
}

/** The board after one checker moves by one die, or null when that is not allowed. */
export function moveChecker(
  rule: Rule,
  board: Board,
  side: Side,
  from: number,
  die: number,
): Board | null {
  if (!countAt(board, side, from)) return null;
  const other = otherSide(side);
  const own = (side - 1) * PLACES;
  const theirs = (other - 1) * PLACES;
  const pins = 2 * PLACES;
  if (from !== BAR && board[own + BAR]) return null;
  const fromPoint = pointOf(rule, side, from);
  if (from !== BAR && board[pins + fromPoint] === side) return null;

  const to = Math.max(OFF, from - die);
  if (to === OFF) {
    const last = furthest(board, side);
    if (last > 6 || (from < die && from !== last)) return null;
  }
  const next = board.slice();
  if (to !== OFF) {
    const across = theirs + facing(rule, to);
    const toPoint = pointOf(rule, side, to);
    if (rule === 'long') {
      if (board[across]) return null;
    } else if (board[pins + toPoint] !== other) {
      if (board[pins + toPoint] === side || board[across] > 1) return null;
      if (board[across] === 1) {
        if (canHit(rule)) {
          next[across] = 0;
          next[theirs + BAR]++;
        } else next[pins + toPoint] = other;
      }
    }
  }
  next[own + from]--;
  next[own + to]++;
  if (from !== BAR && !next[own + from] && board[pins + fromPoint] === other) next[pins + fromPoint] = 0;
  if (rule === 'long' && to !== OFF && isForbiddenWall(next, side)) return null;
  return next;
}

/** `head` is how many more checkers may leave the start this turn. */
export type Position = { rule: Rule; board: Board; side: Side; left: readonly number[]; head: number };
export type Step = { from: number; die: number; to: number; code: number };
type Reached = Step & { after: Position };

export const END_TURN = 0;
const codeOf = (from: number, die: number) => from * 10 + die;

/** Every way to use one die, before asking whether the rest of the roll can still be used. */
function singleSteps(position: Position): Reached[] {
  const { rule, board, side, left, head } = position;
  const found: Reached[] = [];
  for (const die of new Set(left)) {
    const rest = left.toSpliced(left.indexOf(die), 1);
    for (let from = BAR; from > 0; from--) {
      const isHead = rule === 'long' && from === HEAD;
      if (isHead && !head) continue;
      const next = moveChecker(rule, board, side, from, die);
      if (!next) continue;
      const after = { rule, side, board: next, left: rest, head: isHead ? head - 1 : head };
      found.push({ from, die, to: Math.max(OFF, from - die), code: codeOf(from, die), after });
    }
  }
  return found;
}

function keyOf({ board, left, head }: Position): number {
  let high = left.length * 8 + head;
  let low = left.reduce((sum, die) => sum * 7 + die, 0);
  for (const count of board) {
    high = Math.imul(high ^ count, 0x01000193) + 0x9e37;
    low = Math.imul(low ^ count, 0x5bd1e995) + 0x7f4a;
  }
  return (high >>> 0) * 0x20_0000 + ((low >>> 0) & 0x1f_ffff);
}

/** How many of the dice that are left can be used. */
function mostDice(position: Position, seen = new Map<number, number>()): number {
  if (!position.left.length) return 0;
  const key = keyOf(position);
  const known = seen.get(key);
  if (known !== undefined) return known;
  let most = 0;
  for (const { after } of singleSteps(position)) {
    most = Math.max(most, 1 + mostDice(after, seen));
    if (most === position.left.length) break;
  }
  seen.set(key, most);
  return most;
}

/**
 * The steps a player may take now. As much of the roll as possible must be used, and when only one
 * of two different dice can be, the higher one.
 */
export function legalSteps(position: Position): Reached[] {
  const seen = new Map<number, number>();
  const all = singleSteps(position).map((step) => ({ step, uses: 1 + mostDice(step.after, seen) }));
  const most = Math.max(0, ...all.map(({ uses }) => uses));
  const best = all.filter(({ uses }) => uses === most).map(({ step }) => step);
  if (most !== 1 || position.left.length !== 2) return best;
  const highest = Math.max(...best.map(({ die }) => die));
  return best.filter(({ die }) => die === highest);
}

/**
 * Plakoto: a checker pinned on its start loses the game, unless the other side still has checkers
 * on its own start and may yet be pinned there too. Both pinned is a draw.
 */
export function startPins(
  rule: Rule,
  board: Board,
): { status: 'won'; winner: Side } | { status: 'draw'; winner: null } | null {
  if (rule !== 'pin') return null;
  const isPinned = (side: Side) => pinnedOn(board, pointOf('pin', side, HEAD)) === side;
  if (isPinned(1) && isPinned(2)) return { status: 'draw', winner: null };
  for (const side of [1, 2] as const) {
    const other = otherSide(side);
    if (isPinned(side) && !countAt(board, other, HEAD)) return { status: 'won', winner: other };
  }
  return null;
}

/** Every different board a side can end its turn with, and the step that starts the way there. */
export function turnEnds(position: Position): { board: Board; code: number }[] {
  const ends: { board: Board; code: number }[] = [];
  const seen = new Set<number>();
  const walk = (now: Position, code: number) => {
    const key = keyOf(now);
    if (seen.has(key)) return;
    seen.add(key);
    // A decided game ends in the middle of a turn.
    const steps = now.left.length && !startPins(now.rule, now.board) ? legalSteps(now) : [];
    if (!steps.length) ends.push({ board: now.board, code });
    for (const step of steps) walk(step.after, code || step.code);
  };
  walk(position, END_TURN);
  return ends;
}

export type GameState = Turns<Rule> & {
  /** Every roll of the game follows from this number, so nobody can bend the dice. */
  seed: number;
  turn: Side;
  movers: readonly Side[];
  /** How many turns came before this one, both sides together. */
  turnNumber: number;
  dice: readonly [number, number];
  /** Dice still to be used. */
  left: readonly number[];
  head: number;
  board: Board;
  winner: Side | null;
};

function rollAt(seed: number, index: number): readonly [number, number] {
  const random = createRandom((seed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0);
  const die = () => 1 + Math.floor(random() * 6);
  return [die(), die()];
}

/** Each side throws one die, again after a tie. The higher one starts. */
export function openingRoll(seed: number): readonly [number, number] {
  for (let attempt = 1; ; attempt++) {
    const roll = rollAt(seed, 1_000_000 + attempt);
    if (roll[0] !== roll[1]) return roll;
  }
}

/** The roll of a turn. It depends on the seed and the number of the turn only, never on the moves. */
export function rollOf(rule: Rule, seed: number, turnNumber: number): readonly [number, number] {
  return turnNumber === 0 && canHit(rule) ? openingRoll(seed) : rollAt(seed, turnNumber);
}

function turnStart(rule: Rule, seed: number, turnNumber: number) {
  const dice = rollOf(rule, seed, turnNumber);
  const [first, second] = dice;
  const isDouble = first === second;
  // On its first turn a side may be blocked by the other start, so these doubles free two checkers.
  const freesTwo = rule === 'long' && turnNumber < 2 && isDouble && [3, 4, 6].includes(first);
  return {
    turnNumber,
    dice,
    left: isDouble ? [first, first, first, first] : [Math.max(first, second), Math.min(first, second)],
    head: freesTwo ? 2 : 1,
  };
}

export function createGame(rule: Rule, seed: number): GameState {
  if (!rules.includes(rule)) throw new RangeError('The rule must be classic, long, pin or quick.');
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffff_ffff) {
    throw new RangeError('The seed must be a whole number from 0 to 4294967295.');
  }
  const side = Array.from({ length: PLACES }, (_, place) => setups[rule][place] ?? 0);
  const [mine, theirs] = openingRoll(seed);
  return {
    rule,
    seed,
    moves: [],
    movers: [],
    status: 'playing',
    winner: null,
    turn: mine > theirs ? 1 : 2,
    board: [...side, ...side, ...Array<number>(PLACES).fill(0)],
    ...turnStart(rule, seed, 0),
  };
}

const known = new WeakMap<GameState, readonly Reached[]>();

/** What the side to move may do now. None means that the turn can only end. */
export function stepsOf(game: GameState): readonly Reached[] {
  if (game.status !== 'playing' || !game.left.length) return [];
  let steps = known.get(game);
  if (!steps) known.set(game, (steps = legalSteps({ ...game, side: game.turn })));
  return steps;
}

/** Take one step (`from` × 10 + die, counted by the side to move) or end the turn with 0. */
export function playMove(game: GameState, code: number): GameState {
  if (game.status !== 'playing') throw new Error('The game is finished.');
  const steps = stepsOf(game);
  const made = { moves: [...game.moves, code], movers: [...game.movers, game.turn] };
  if (code === END_TURN) {
    if (steps.length) throw new Error('The rest of the roll can still be used.');
    return {
      ...game,
      ...made,
      turn: otherSide(game.turn),
      ...turnStart(game.rule, game.seed, game.turnNumber + 1),
    };
  }
  const step = steps.find((candidate) => candidate.code === code);
  if (!step) throw new Error('This step is not allowed.');
  const { board, left, head } = step.after;
  const isWon = countAt(board, game.turn, OFF) === checkersPerSide(game.rule);
  const result = isWon ? ({ status: 'won', winner: game.turn } as const) : startPins(game.rule, board);
  return { ...game, ...made, board, left, head, ...result };
}

/** Rebuild a game from its seed and moves. Throws on the first illegal one. */
export const replay = (rule: Rule, seed: number, moves: readonly number[]): GameState =>
  moves.reduce(playMove, createGame(rule, seed));

export type Route = { to: number; codes: readonly number[] };

/** Where the checker on `from` can go now, with one die or several, and the steps that take it there. */
export function routesFrom(game: GameState, from: number): Route[] {
  const routes = new Map<number, Route>();
  const walk = (now: GameState, place: number, codes: readonly number[]) => {
    if (now.turn !== game.turn || now.status !== 'playing') return;
    // The higher die is listed first, so it also leads where two ways meet.
    for (const step of stepsOf(now)) {
      if (step.from !== place) continue;
      const path = [...codes, step.code];
      if (!routes.has(step.to) || routes.get(step.to)!.codes.length > path.length) {
        routes.set(step.to, { to: step.to, codes: path });
      }
      if (step.to !== OFF) walk(playMove(now, step.code), step.to, path);
    }
  };
  walk(game, from, []);
  return [...routes.values()];
}
