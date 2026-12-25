import { createTurnLink } from '../../lib/game/turn-link.ts';
import type { Style } from './layout.ts';
import { duelRules, MAX_TURNS, replay, type Duel } from './rules.ts';

export const MAX_LINK_MOVES = 2 * MAX_TURNS;

export const { moveFragment, readMoves } = createTurnLink<Style, Duel>({
  rules: duelRules,
  maxMoves: MAX_LINK_MOVES,
  replay,
});
