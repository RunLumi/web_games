import type { Side } from '../../lib/game/turns.ts';
import {
  goalOf,
  homeOf,
  hopTarget,
  layouts,
  seatCounts,
  styles,
  type Layout,
  type Seat,
  type SeatCount,
  type Style,
} from './layout.ts';

export { layouts, seatCounts, styles, type Seat, type SeatCount, type Style } from './layout.ts';

/** One name fixes the board, the hop and the number of players. Without a number it is for two. */
export type Rule = Style | `${Style}-${3 | 4 | 6}`;

/** The rules for two players, in the order that shared links use. */
export const duelRules: readonly Style[] = styles;
export const rules: readonly Rule[] = seatCounts.flatMap((seats) =>
  styles.map((style) => ruleFor(style, seats)),
);

export function ruleFor(style: Style, seats: SeatCount): Rule {
  return seats === 2 ? style : `${style}-${seats}`;
}
export function readRule(rule: Rule): { style: Style; seats: SeatCount } {
  const [style, seats = '2'] = rule.split('-');
  return { style: style as Style, seats: Number(seats) as SeatCount };
}

/** A game that nobody has won after this many moves each is a tie. */
export const MAX_TURNS = 200;
/** From this turn on, a marble someone left in your goal no longer stops you from winning. */
export const lateTurn = (style: Style): number => (style === 'quick' ? 20 : 30);

/** A move in the list is `from` × 128 + `to`. */
const HOLES = 128;
export type Step = { from: number; to: number };
export const moveOf = ({ from, to }: Step): number => from * HOLES + to;
export const readMove = (move: number): Step => ({ from: Math.floor(move / HOLES), to: move % HOLES });

/** With two players the seats are the two sides of the shared turn games. */
export type GameState<S extends Seat = Seat, R extends Rule = Rule> = {
  rule: R;
  moves: readonly number[];
  movers: readonly S[];
  status: 'playing' | 'won' | 'draw';
  turn: S;
  /** Per hole, the seat whose marble is in it, or 0. */
  holes: readonly number[];
  /** Set once the game is won. */
  winner: S | null;
};
export type Duel = GameState<Side, Style>;

const seatsOf = (seats: SeatCount): Seat[] =>
  Array.from({ length: seats }, (_, index) => (index + 1) as Seat);

export function createGame<R extends Rule>(rule: R): GameState<R extends Style ? Side : Seat, R> {
  if (!rules.includes(rule)) throw new RangeError(`The rules must be one of: ${rules.join(', ')}.`);
  const { style, seats } = readRule(rule);
  const { holes, corners } = layouts[style];
  const start = holes.map(() => 0);
  for (const seat of seatsOf(seats)) {
    for (const hole of corners[homeOf(seats, seat)]) start[hole] = seat;
  }
  return { rule, moves: [], movers: [], status: 'playing', turn: 1, holes: start, winner: null };
}

/**
 * Every hole a marble can reach, with the hole it came from on the shortest way there. A marble takes
 * one step, or hops as often as it can; it never mixes the two in a turn.
 */
export function reachFrom(
  layout: Layout,
  isLeap: boolean,
  holes: ArrayLike<number>,
  from: number,
): Map<number, number> {
  const cameFrom = new Map<number, number>();
  for (const ray of layout.rays[from]) {
    if (ray.length && !holes[ray[0]]) cameFrom.set(ray[0], from);
  }
  // The hole it left is empty while it hops, so it can cross that hole again.
  const isTaken = (hole: number) => hole !== from && holes[hole] !== 0;
  const seen = new Set([from]);
  const queue = [from];
  for (const at of queue) {
    for (const ray of layout.rays[at]) {
      const landing = hopTarget(ray, isLeap, isTaken);
      if (landing < 0 || seen.has(landing)) continue;
      seen.add(landing);
      queue.push(landing);
      // A single step to the same hole is already the shortest way.
      if (!cameFrom.has(landing)) cameFrom.set(landing, at);
    }
  }
  return cameFrom;
}

function movesFor({ rule, holes }: Pick<GameState, 'rule' | 'holes'>, seat: Seat): number[] {
  const { style } = readRule(rule);
  return holes.flatMap((owner, from) =>
    owner === seat
      ? [...reachFrom(layouts[style], style === 'leap', holes, from).keys()].map((to) =>
          moveOf({ from, to }),
        )
      : [],
  );
}

export const legalMoves = (game: GameState): readonly number[] =>
  game.status === 'playing' ? movesFor(game, game.turn) : [];

/** The holes a marble goes through from `from` to `to`, both included, on the board before the move. */
export function pathOf(
  { rule, holes }: Pick<GameState, 'rule' | 'holes'>,
  { from, to }: Step,
): number[] {
  const { style } = readRule(rule);
  const layout = layouts[style];
  if (layout.rays[from].some((ray) => ray[0] === to)) return [from, to];
  const cameFrom = reachFrom(layout, style === 'leap', holes, from);
  const path = [to];
  while (path[0] !== from) {
    const before = cameFrom.get(path[0]);
    if (before === undefined) throw new Error('That move is not possible.');
    path.unshift(before);
  }
  return path;
}

export type Track = { seat: Seat; path: number[] };

/** The paths of the last `count` moves, newest first, by taking them back one at a time. */
export function recentTracks(game: GameState, count: number): Track[] {
  const tracks: Track[] = [];
  let holes = game.holes;
  for (const move of game.moves.slice(-count).toReversed()) {
    const { from, to } = readMove(move);
    const seat = holes[to];
    holes = holes.map((owner, hole) => (hole === to ? 0 : hole === from ? seat : owner));
    tracks.push({ seat: seat as Seat, path: pathOf({ rule: game.rule, holes }, { from, to }) });
  }
  return tracks;
}

/** How many marbles each seat has in its goal corner. */
export function scoreOf({ rule, holes }: Pick<GameState, 'rule' | 'holes'>): number[] {
  const { style, seats } = readRule(rule);
  const { corners } = layouts[style];
  return seatsOf(seats).map(
    (seat) => corners[goalOf(seats, seat)].filter((hole) => holes[hole] === seat).length,
  );
}

/** All of its marbles are home, or, late in the game, the corner is full and some are its own. */
function hasWon(
  { rule, holes }: Pick<GameState, 'rule' | 'holes'>,
  seat: Seat,
  isLate: boolean,
): boolean {
  const { style, seats } = readRule(rule);
  const goal = layouts[style].corners[goalOf(seats, seat)];
  const own = goal.filter((hole) => holes[hole] === seat).length;
  return own === goal.length || (isLate && own > 0 && goal.every((hole) => holes[hole] !== 0));
}

/** Whether the move with this number, counted from 1, belongs to the late turns. */
export function isLateMove(rule: Rule, moveNumber: number): boolean {
  const { style, seats } = readRule(rule);
  return moveNumber > lateTurn(style) * seats;
}

export function playMove<S extends Seat, R extends Rule>(
  game: GameState<S, R>,
  move: number,
): GameState<S, R> {
  if (game.status !== 'playing') throw new Error('The game is finished.');
  if (!Number.isInteger(move) || !movesFor(game, game.turn).includes(move)) {
    throw new Error('That move is not possible.');
  }
  const { seats } = readRule(game.rule);
  const { from, to } = readMove(move);
  const mover = game.turn;
  const holes = game.holes.map((owner, hole) => (hole === to ? mover : hole === from ? 0 : owner));
  const played = {
    ...game,
    holes,
    moves: [...game.moves, move],
    movers: [...game.movers, mover],
  };
  // In turn order from the mover, who wins if a move completes two corners at once.
  const order = seatsOf(seats).map((_, index) => (((mover - 1 + index) % seats) + 1) as S);
  const winner = order.find((seat) => hasWon(played, seat, isLateMove(game.rule, played.moves.length)));
  if (winner) return { ...played, status: 'won', winner };
  // A player whose marbles are all shut in misses the turn.
  const turn = [...order.slice(1), mover].find((seat) => movesFor(played, seat).length > 0);
  if (!turn || played.moves.length >= MAX_TURNS * seats) return { ...played, status: 'draw' };
  return { ...played, turn };
}

/** Rebuild a game from its moves. Throws on the first illegal one. */
export function replay<R extends Rule>(rule: R, moves: readonly number[]) {
  let game = createGame(rule);
  for (const move of moves) game = playMove(game, move);
  return game;
}
