import { otherSide, type Side, type Turns } from '../../lib/game/turns.ts';
import {
  applyPath,
  isKing,
  pathsFor,
  rules,
  ruleSets,
  sideOf,
  startingBoard,
  type Path,
  type Rule,
  type Square,
} from './position.ts';

export { isKing, isUsed, rules, ruleSets, sideOf, type Rule, type Square } from './position.ts';

/** The game is a tie when a position comes up this often. */
const REPEATS = 3;
/** It is also a tie after 40 moves each without a capture and without moving a plain piece. */
const QUIET_TURNS = 80;
/** Far above real games. It keeps every game short enough for a link. */
export const MAX_STEPS = 1_200;

export type GameState = Turns<Rule> & {
  turn: Side;
  movers: readonly Side[];
  /** Square `row × size + column`; both count from 0 at the top left. Side 1 starts at the bottom. */
  board: readonly Square[];
  /** Where the piece in the middle of a capture stands. It must carry on. */
  chain: number | null;
  /** Pieces already taken in this move that leave the board when it ends. */
  taken: readonly number[];
  /** The whole moves that are still possible, less the stops already made. */
  paths: readonly Path[];
  /** Every position since the last capture or plain move, to find repeats. */
  seen: readonly string[];
};

/** A move in the list is one step: from one square to the next stop. A long capture is several. */
export const stepOf = (rule: Rule, from: number, to: number): number =>
  from * ruleSets[rule].size ** 2 + to;
export function readStep(rule: Rule, step: number): { from: number; to: number } {
  const squares = ruleSets[rule].size ** 2;
  return { from: Math.floor(step / squares), to: step % squares };
}

const keyOf = (board: readonly Square[], turn: Side) => board.join('') + turn;

export function createGame(rule: Rule): GameState {
  if (!rules.includes(rule)) throw new RangeError(`The rules must be one of: ${rules.join(', ')}.`);
  const board = startingBoard(rule);
  return {
    rule,
    moves: [],
    movers: [],
    status: 'playing',
    turn: 1,
    board,
    chain: null,
    taken: [],
    paths: pathsFor(rule, board, 1),
    seen: [keyOf(board, 1)],
  };
}

export const legalMoves = ({ status, rule, paths }: GameState): readonly number[] =>
  status === 'playing' ? [...new Set(paths.map(({ from, stops }) => stepOf(rule, from, stops[0])))] : [];

/** True when the side to move has to capture. */
export const mustCapture = ({ status, paths }: GameState): boolean =>
  status === 'playing' && paths.length > 0 && paths[0].taken.length > 0;

/** Pieces left for side 1 and side 2. A piece already taken in this move no longer counts. */
export function scoreOf({
  board,
  taken,
}: Pick<GameState, 'board' | 'taken'>): readonly [number, number] {
  const left = board.filter((_, cell) => !taken.includes(cell));
  return [
    left.filter((square) => sideOf(square) === 1).length,
    left.filter((square) => sideOf(square) === 2).length,
  ];
}

/** Only for a won game: the side that is to move has no move left, so the other side has won. */
export const winnerOf = (game: GameState): Side => otherSide(game.turn);

/** A capture that goes on: the piece has moved, and what it took waits on the board. */
function carryOn(game: GameState, to: number, chosen: readonly Path[]): GameState {
  const { rule, turn, chain } = game;
  const { from } = chosen[0];
  const { clearsAtOnce, crownedMidCapture, size } = ruleSets[rule];
  const over = chosen[0].taken[0];
  const farRow = turn === 1 ? 0 : size - 1;
  const isCrowned = crownedMidCapture && Math.floor(to / size) === farRow;
  const piece = isCrowned ? ((turn + 2) as Square) : game.board[chain ?? from];
  const board = [...game.board];
  board[from] = 0;
  if (clearsAtOnce) board[over] = 0;
  board[to] = piece;
  return {
    ...game,
    board,
    chain: to,
    taken: clearsAtOnce ? [] : [...game.taken, over],
    paths: chosen.map((path) => ({
      ...path,
      from: to,
      stops: path.stops.slice(1),
      taken: path.taken.slice(1),
    })),
  };
}

/** Turkish rules call it a tie when each side has one piece left and nothing to take. */
const isBareEnding = (rule: Rule, board: readonly Square[], paths: readonly Path[]): boolean =>
  rule === 'turkish' && board.filter((square) => square !== 0).length === 2 && !paths[0]?.taken.length;

function endTurn(game: GameState, path: Path): GameState {
  const { rule, turn } = game;
  const isPlainMove = !isKing(game.board[path.from]);
  const board = [...game.board];
  applyPath(board, path);
  for (const cell of game.taken) board[cell] = 0;
  const next = otherSide(turn);
  const paths = pathsFor(rule, board, next);
  const key = keyOf(board, next);
  const isFresh = isPlainMove || path.taken.length > 0;
  const seen = isFresh ? [key] : [...game.seen, key];
  const isDraw =
    isBareEnding(rule, board, paths) ||
    seen.filter((position) => position === key).length >= REPEATS ||
    seen.length > QUIET_TURNS ||
    game.moves.length >= MAX_STEPS;
  return {
    ...game,
    board,
    chain: null,
    taken: [],
    paths,
    seen,
    turn: next,
    status: !paths.length ? 'won' : isDraw ? 'draw' : 'playing',
  };
}

export function playMove(game: GameState, step: number): GameState {
  if (game.status !== 'playing') throw new Error('The game is finished.');
  const { rule } = game;
  if (!Number.isInteger(step) || step < 0 || step >= ruleSets[rule].size ** 4) {
    throw new RangeError('A move must be a from-square and a to-square on the board.');
  }
  const { from, to } = readStep(rule, step);
  const chosen = game.paths.filter((path) => path.from === from && path.stops[0] === to);
  if (!chosen.length) {
    throw new Error(mustCapture(game) ? 'A capture must be made.' : 'That piece cannot move there.');
  }
  const moved: GameState = {
    ...game,
    moves: [...game.moves, step],
    movers: [...game.movers, game.turn],
  };
  // All chosen paths are equally far along: a capture always goes on for as long as it can.
  return chosen[0].stops.length > 1 ? carryOn(moved, to, chosen) : endTurn(moved, chosen[0]);
}

/** Rebuild a game from its moves. Throws on the first illegal one. */
export const replay = (rule: Rule, moves: readonly number[]): GameState =>
  moves.reduce(playMove, createGame(rule));

/** Dark opens in the American game, light everywhere else. Side 1 always moves first. */
export const isDark = (side: Side, rule: Rule): boolean => (side === 1) === (rule === 'american');
