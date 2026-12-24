import { createRandom } from '../../lib/game/random.ts';
import { otherSide, type Level, type Side } from '../../lib/game/turns.ts';
import {
  BAR,
  countAt,
  END_TURN,
  facing,
  HEAD,
  OFF,
  pinnedOn,
  pointOf,
  startPins,
  stepsLeft,
  turnEnds,
  type Board,
  type GameState,
  type Rule,
} from './rules.ts';

/** How far each level's judgment may be off, in steps. */
const blur: Record<Level, number> = { easy: 26, medium: 5, hard: 0.4 };
/** Hard weighs every reply of the other side to this many of its best turns. */
const LOOKED_AT = 5;

const WON = 1_000;
const homeWeight = [0, 0.5, 2, 3.5, 5, 6, 5] as const;

/** All 21 different rolls and how often each comes in 36 throws. */
const rolls = Array.from({ length: 6 }, (_, high) =>
  Array.from({ length: high + 1 }, (_, low) => ({
    left: high === low ? Array<number>(4).fill(high + 1) : [high + 1, low + 1],
    weight: high === low ? 1 : 2,
  })),
).flat();

/** In how many of 36 rolls `side` could reach the point it counts as `target`. */
function shotsAt(board: Board, side: Side, target: number): number {
  const isOpen = (place: number) => place > 0 && countAt(board, otherSide(side), 25 - place) < 2;
  const reaches = (steps: number[]) => {
    const total = steps.reduce((sum, step) => sum + step, 0);
    if (target + total > BAR || !countAt(board, side, target + total)) return false;
    let place = target + total;
    return steps.every((step) => isOpen((place -= step)));
  };
  let shots = 0;
  for (const { left, weight } of rolls) {
    const [a, b] = left;
    const ways = left.length === 4 ? [[a], [a, a], [a, a, a], left] : [[a], [b], [a, b], [b, a]];
    if (ways.some(reaches)) shots += weight;
  }
  return shots;
}

function furthest(board: Board, side: Side): number {
  for (let place = BAR; place > 0; place--) if (countAt(board, side, place)) return place;
  return 0;
}

/** Checkers piled on the last points waste the rolls to come. */
const waste = (board: Board, side: Side) =>
  countAt(board, side, 1) * 1.2 + countAt(board, side, 2) * 0.6;

function classicSide(board: Board, side: Side): number {
  const other = otherSide(side);
  let value = -countAt(board, side, HEAD) * 1.2 - countAt(board, other, OFF) * 0.3;
  let closed = 0;
  let run = 0;
  let wall = 0;
  for (let place = 1; place <= 24; place++) {
    const count = countAt(board, side, place);
    run = count > 1 ? run + 1 : 0;
    wall = Math.max(wall, run);
    if (count > 1) {
      if (place <= 6) {
        closed++;
        value += homeWeight[place];
      } else if (place <= 8) value += 3;
      else if (place >= 18) value += place === 20 || place === 21 ? 4 : 2;
      else value += 1;
    }
    if (count > 4) value -= (count - 4) * 1.1;
    if (count === 1) value -= (shotsAt(board, other, 25 - place) / 36) * (9 + (25 - place) * 0.9);
  }
  if (wall > 3) value += (wall - 3) * 5;
  return value + countAt(board, other, BAR) * (4 + closed * closed * 0.7);
}

function longSide(board: Board, side: Side): number {
  const other = otherSide(side);
  const rear = furthest(board, other);
  let value = -countAt(board, side, HEAD) * 1.6;
  let run = 0;
  for (let place = 1; place <= 24; place++) {
    const isHeld = countAt(board, side, facing('long', place)) > 0;
    run = isHeld ? run + 1 : 0;
    // Only what stands in front of the other side's last checkers is in its way.
    if (isHeld && place < rear) value += 1.2 + (run > 2 ? run * 0.9 : 0);
  }
  return value;
}

function pinSide(board: Board, side: Side): number {
  const other = otherSide(side);
  let value = 0;
  for (let place = 1; place <= 24; place++) {
    const count = countAt(board, side, place);
    if (!count) continue;
    const holder = pinnedOn(board, pointOf('pin', side, place));
    // A pinned checker costs more the further it still has to go.
    if (holder === side) value -= place === HEAD ? 80 : 9 + place * 1.3;
    else if (count === 1 && holder !== other) {
      value -= (shotsAt(board, other, 25 - place) / 36) * (place === HEAD ? 60 : 7 + place);
    } else if (place < 20) value += 1.4;
    if (count > 5 && place !== HEAD) value -= (count - 5) * 0.6;
  }
  return value;
}

const sideValue = { classic: classicSide, quick: classicSide, long: longSide, pin: pinSide };

/** How good a board is for `side` when the other side throws next, in steps. */
export function valueOf(rule: Rule, board: Board, side: Side): number {
  const other = otherSide(side);
  const mine = stepsLeft(board, side);
  const theirs = stepsLeft(board, other);
  if (!mine) return WON;
  if (!theirs) return -WON;
  const decided = startPins(rule, board);
  if (decided) return decided.winner === null ? 0 : decided.winner === side ? WON : -WON;
  const race = theirs - mine;
  const isRace = rule !== 'long' && furthest(board, side) + furthest(board, other) <= 25;
  if (isRace) return race + waste(board, other) - waste(board, side);
  const shape = sideValue[rule];
  // The other side is to throw, so its own loose checkers are in less danger than they look.
  const loose = rule === 'long' ? 1 : 0.6;
  return race * (rule === 'long' ? 0.9 : 0.45) + shape(board, side) - shape(board, other) * loose;
}

/** The average over all rolls of what the other side's best answer leaves. */
function valueAfterReplies(rule: Rule, board: Board, side: Side): number {
  const other = otherSide(side);
  if (!stepsLeft(board, side) || startPins(rule, board)) return valueOf(rule, board, side);
  let sum = 0;
  for (const { left, weight } of rolls) {
    let best = -Infinity;
    for (const end of turnEnds({ rule, board, side: other, left, head: 1 })) {
      best = Math.max(best, valueOf(rule, end.board, other));
    }
    sum -= best * weight;
  }
  return sum / 36;
}

/** The same small error for the same board, so a turn of several steps keeps to one plan. */
function errorOf(board: Board, seed: number, level: Level): number {
  const hash = board.reduce((mixed, count) => Math.imul(mixed ^ count, 0x01000193) + 7, seed | 0);
  return createRandom(hash >>> 0)() * blur[level];
}

/**
 * The next step for the side to move, or 0 to end the turn. The computer knows the board and the
 * roll on the table, never a roll to come.
 */
export function chooseMove(game: GameState, level: Level, seed: number): number {
  if (game.status !== 'playing') throw new Error('The game is finished.');
  if (!game.left.length) return END_TURN;
  const { rule, turn, board, left, head } = game;
  const ends = turnEnds({ rule, board, side: turn, left, head });
  if (new Set(ends.map(({ code }) => code)).size === 1) return ends[0].code;
  const ranked = ends
    .map((end) => ({
      ...end,
      value: valueOf(rule, end.board, turn) + errorOf(end.board, seed, level),
    }))
    .sort((a, b) => b.value - a.value);
  if (level !== 'hard') return ranked[0].code;
  let best = { code: ranked[0].code, value: -Infinity };
  for (const { board: end, code } of ranked.slice(0, LOOKED_AT)) {
    const value = valueAfterReplies(rule, end, turn) + errorOf(end, seed, level);
    if (value > best.value) best = { code, value };
  }
  return best.code;
}
