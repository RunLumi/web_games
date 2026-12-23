import { createTurnLink } from '../../lib/game/turn-link.ts';
import { MAX_LINES, replay, rules } from './match.ts';

export const { moveFragment, readMoves } = createTurnLink({ rules, maxMoves: MAX_LINES, replay });
