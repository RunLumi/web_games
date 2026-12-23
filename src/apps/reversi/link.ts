import { createTurnLink } from '../../lib/game/turn-link.ts';
import { replay, rules, sizes } from './rules.ts';

/** Every square except the four that start with a disc. */
export const MAX_LINK_MOVES = sizes.standard ** 2 - 4;

export const { moveFragment, readMoves } = createTurnLink({ rules, maxMoves: MAX_LINK_MOVES, replay });
