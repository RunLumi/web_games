import { createTurnLink } from '../../lib/game/turn-link.ts';
import { replay, rules } from './rules.ts';

/** Far above the longest games seen in tests. Stones only move forward, so no game goes on for ever. */
export const MAX_LINK_MOVES = 400;

export const { moveFragment, readMoves } = createTurnLink({ rules, maxMoves: MAX_LINK_MOVES, replay });
