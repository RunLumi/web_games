import { createRandom } from '../../lib/game/random.ts';
import { levels, type Level } from '../../lib/game/turns.ts';
import {
  endOf,
  isDouble,
  legalMoves,
  openEnds,
  pipsOf,
  place,
  play,
  playPoints,
  tileOf,
  tiles,
  viewOf,
  type Round,
  type View,
} from './rules.ts';

/** How many ways the hidden tiles may lie that the hard computer plays through. */
const SAMPLES = 32;

const movesOf = (view: View) => legalMoves(view.hand, view.table, view.stock, view.rule);

const best = (moves: readonly number[], score: (move: number) => number) => {
  let choice = moves[0];
  let highest = -Infinity;
  for (const move of moves) {
    const value = score(move);
    if (value > highest) {
      highest = value;
      choice = move;
    }
  }
  return choice;
};

/** A sound quick choice: score in All Fives, get rid of doubles and heavy tiles, keep a follow-up. */
function greedy(view: View): number {
  const moves = movesOf(view);
  if (moves.length === 1) return moves[0];
  return best(moves, (move) => {
    const tile = tileOf(move);
    const open = openEnds(place(view.table, tile, endOf(move), view.rule));
    const follow = view.hand.filter(
      (other) => other !== tile && open.some(({ value }) => tiles[other].includes(value)),
    ).length;
    return (
      pipsOf(tile) + (isDouble(tile) ? 8 : 0) + 3 * playPoints(view.table, move, view.rule) + 2 * follow
    );
  });
}

/**
 * One way the tiles this player cannot see may lie: the others get as many as they hold, without
 * the numbers they passed on where that can be done.
 */
function imagine(view: View, random: () => number): Round {
  const { table, seat, players, counts, voids } = view;
  const seen = new Set([
    ...view.hand,
    ...[...table.main, ...table.up, ...table.down].map(({ tile }) => tile),
  ]);
  const hidden = tiles.map((_, tile) => tile).filter((tile) => !seen.has(tile));
  for (let i = hidden.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [hidden[i], hidden[j]] = [hidden[j], hidden[i]];
  }
  const hands = counts.map((count, other) => {
    if (other === seat) return [...view.hand];
    const lacks = (tile: number) => voids[other].every((value) => !tiles[tile].includes(value));
    const picked = hidden.filter(lacks).slice(0, count);
    for (const tile of hidden) {
      if (picked.length >= count) break;
      if (!picked.includes(tile)) picked.push(tile);
    }
    for (const tile of picked) hidden.splice(hidden.indexOf(tile), 1);
    return picked;
  });
  return {
    rule: view.rule,
    seed: 0,
    players,
    starter: 0,
    hands,
    boneyard: hidden,
    table,
    turn: seat,
    passes: 0,
    voids,
    scored: hands.map(() => 0),
    last: null,
    result: null,
  };
}

/** What this round is worth to a player once the greedy choice has finished it for everyone. */
function playOut(round: Round, seat: number): number {
  let now = round;
  while (!now.result) now = play(now, greedy(viewOf(now)));
  const others = now.scored.filter((_, other) => other !== seat);
  return now.scored[seat] - Math.max(...others);
}

function search(view: View, moves: readonly number[], random: () => number): number {
  const totals = moves.map(() => 0);
  for (let sample = 0; sample < SAMPLES; sample++) {
    const world = imagine(view, random);
    moves.forEach((move, index) => (totals[index] += playOut(play(world, move), view.seat)));
  }
  const usual = greedy(view);
  // The quick choice wins ties, so that equal outcomes still shed the heavier tile.
  return best(moves, (move) => totals[moves.indexOf(move)] + (move === usual ? 0.5 : 0));
}

/** The computer's move. It sees only `view`, never another hand or the boneyard. */
export function chooseMove(view: View, level: Level, seed: number): number {
  const moves = movesOf(view);
  if (moves.length === 1) return moves[0];
  // The same position in the same deal always gets the same answer, so a shared deal is fair.
  const onTable = view.table.main.length + view.table.up.length + view.table.down.length;
  const random = createRandom(
    (seed ^ Math.imul(onTable * 97 + view.seat * 13 + view.hand.length, 0x9e3779b1)) >>> 0,
  );
  if (level === levels[0]) return moves[Math.floor(random() * moves.length)];
  if (level === levels[1]) return greedy(view);
  return search(view, moves, random);
}
