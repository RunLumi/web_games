import { createTurnLink } from '../../lib/game/turn-link.ts';
import { MAX_STEPS, replay, rules } from './rules.ts';

/** The last move of a game can still be a mill and the piece it takes. */
export const MAX_LINK_MOVES = MAX_STEPS + 2;

export const { moveFragment, readMoves } = createTurnLink({ rules, maxMoves: MAX_LINK_MOVES, replay });
