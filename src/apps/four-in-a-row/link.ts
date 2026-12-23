import { createTurnLink } from '../../lib/game/turn-link.ts';
import { MAX_CELLS, replay, rules } from './rules.ts';

export const MAX_LINK_MOVES = MAX_CELLS;

export const { moveFragment, readMoves } = createTurnLink({ rules, maxMoves: MAX_LINK_MOVES, replay });
