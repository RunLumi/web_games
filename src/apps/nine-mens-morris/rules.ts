import { otherSide, type Side, type Turns } from '../../lib/game/turns.ts';
import {
  allPoints,
  countBits,
  isMill,
  layouts,
  pointsIn,
  reachOf,
  rules,
  takeable,
  type Masks,
  type Rule,
} from './layout.ts';

export { layouts, rules, type Rule } from './layout.ts';

/** The game is a tie when a position comes up this often. */
const REPEATS = 3;
/** It is also a tie after 50 moves each along the lines without a piece being taken. */
const QUIET_TURNS = 100;
/** Up to 20 captures start the quiet count again, so no game can be longer than this. */
export const MAX_STEPS = 2_200;

export type GameState = Turns<Rule> & {
  turn: Side;
  movers: readonly Side[];
  /** The pieces of each side on the board, one bit per point. */
  masks: Masks;
  /** Pieces each side has still to place. */
  hand: Masks;
  /** The side to move has just made a mill and takes a piece now. */
  isTaking: boolean;
  /** Every position since the last placed or taken piece, to find repeats. */
  seen: readonly string[];
};

/**
 * A move in the list is one step. Placing is `to`, taking a piece is 100 + `from`, and moving is
 * 200 + `from` × 24 + `to`. A mill and the piece it takes are two steps by the same side.
 */
export type Step = { from: number | null; to: number | null };
const TAKE = 100;
const MOVE = 200;
const POINTS = 24;

export function stepOf({ from, to }: Step): number {
  if (from === null) return to ?? -1;
  return to === null ? TAKE + from : MOVE + from * POINTS + to;
}
export function readStep(step: number): Step {
  if (step < TAKE) return { from: null, to: step };
  if (step < MOVE) return { from: step - TAKE, to: null };
  return { from: Math.floor((step - MOVE) / POINTS), to: (step - MOVE) % POINTS };
}

export function createGame(rule: Rule): GameState {
  if (!rules.includes(rule)) throw new RangeError(`The rules must be one of: ${rules.join(', ')}.`);
  const { pieces } = layouts[rule];
  return {
    rule,
    moves: [],
    movers: [],
    status: 'playing',
    turn: 1,
    masks: { 1: 0, 2: 0 },
    hand: { 1: pieces, 2: pieces },
    isTaking: false,
    seen: [],
  };
}

export type Phase = 'place' | 'move' | 'fly' | 'take';

/** What the side to move does now. */
export function phaseOf({ rule, turn, masks, hand, isTaking }: GameState): Phase {
  if (isTaking) return 'take';
  if (hand[turn] > 0) return 'place';
  return layouts[rule].canFly && countBits(masks[turn]) <= 3 ? 'fly' : 'move';
}

function stepsFor(game: GameState): number[] {
  const { rule, turn, masks } = game;
  const layout = layouts[rule];
  const empty = allPoints(layout) & ~(masks[1] | masks[2]);
  const phase = phaseOf(game);
  if (phase === 'take') {
    return pointsIn(takeable(layout, masks[otherSide(turn)])).map((from) => stepOf({ from, to: null }));
  }
  if (phase === 'place') return pointsIn(empty).map((to) => stepOf({ from: null, to }));
  return pointsIn(masks[turn]).flatMap((from) =>
    pointsIn(reachOf(layout, masks[turn], empty, from)).map((to) => stepOf({ from, to })),
  );
}

export const legalMoves = (game: GameState): readonly number[] =>
  game.status === 'playing' ? stepsFor(game) : [];

export const ownerOf = ({ masks }: Pick<GameState, 'masks'>, point: number): Side | null =>
  masks[1] & (1 << point) ? 1 : masks[2] & (1 << point) ? 2 : null;

/** Pieces each side has left, on the board and in hand. */
export const scoreOf = ({
  masks,
  hand,
}: Pick<GameState, 'masks' | 'hand'>): readonly [number, number] => [
  countBits(masks[1]) + hand[1],
  countBits(masks[2]) + hand[2],
];

/** Only for a won game: the side to move has too few pieces or no move, so the other has won. */
export const winnerOf = (game: GameState): Side => otherSide(game.turn);

function endTurn(game: GameState, isFresh: boolean): GameState {
  const turn = otherSide(game.turn);
  const next: GameState = { ...game, turn, isTaking: false };
  const key = `${next.masks[1]},${next.masks[2]},${turn}`;
  const seen = isFresh ? [key] : [...game.seen, key];
  // Twelve pieces each can fill the board before anything is taken. Then nobody can move.
  const isFull = (next.masks[1] | next.masks[2]) === allPoints(layouts[next.rule]);
  const isLost = scoreOf(next)[turn - 1] < 3 || (!isFull && !stepsFor(next).length);
  const isDraw =
    isFull ||
    seen.filter((position) => position === key).length >= REPEATS ||
    seen.length > QUIET_TURNS ||
    next.moves.length >= MAX_STEPS;
  return { ...next, seen, status: isLost ? 'won' : isDraw ? 'draw' : 'playing' };
}

export function playMove(game: GameState, step: number): GameState {
  if (game.status !== 'playing') throw new Error('The game is finished.');
  if (!stepsFor(game).includes(step)) {
    throw new Error(
      game.isTaking ? 'Take one of the pieces that may be taken.' : 'That move is not possible.',
    );
  }
  const { turn } = game;
  const { from, to } = readStep(step);
  const moved = { ...game, moves: [...game.moves, step], movers: [...game.movers, turn] };
  if (to === null) {
    const other = otherSide(turn);
    const masks = { ...game.masks, [other]: game.masks[other] & ~(1 << from!) };
    return endTurn({ ...moved, masks }, true);
  }
  const lifted = from === null ? game.masks[turn] : game.masks[turn] & ~(1 << from);
  const own = lifted | (1 << to);
  const placed: GameState = {
    ...moved,
    masks: { ...game.masks, [turn]: own },
    hand: from === null ? { ...game.hand, [turn]: game.hand[turn] - 1 } : game.hand,
  };
  // The other side can have nothing to take only when it has not placed a piece yet.
  const isTaking = isMill(layouts[game.rule], own, to) && placed.masks[otherSide(turn)] !== 0;
  return isTaking ? { ...placed, isTaking } : endTurn(placed, from === null);
}

/** The points of every mill that runs through `point`, for the side that stands on it. */
export function millPoints(game: GameState, point: number): readonly number[] {
  const side = ownerOf(game, point);
  if (side === null) return [];
  const own = game.masks[side];
  const mills = layouts[game.rule].millsAt[point].filter((mill) => (own & mill) === mill);
  return pointsIn(mills.reduce((all, mill) => all | mill, 0));
}

/** Rebuild a game from its moves. Throws on the first illegal one. */
export const replay = (rule: Rule, moves: readonly number[]): GameState =>
  moves.reduce(playMove, createGame(rule));
