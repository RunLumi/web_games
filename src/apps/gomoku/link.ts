import { decodeLinkState, encodeLinkState } from '../../lib/game/link-state.ts';
import { CELLS, replay, type GameState, type Rule } from './rules.ts';

export const MAX_LINK_MOVES = CELLS;

const MOVE_PREFIX = '#g=';
const rules: readonly Rule[] = ['free', 'blocked'];

/** The URL fragment that hands the whole game to the other player, or '' before the first move. */
export function moveFragment(state: GameState): string {
  if (!state.moves.length) return '';
  return MOVE_PREFIX + encodeLinkState({ r: rules.indexOf(state.rule), m: state.moves });
}

/** Read an untrusted fragment. Every move is replayed, so an illegal game gives null. */
export function readMoves(fragment: string): GameState | null {
  if (!fragment.startsWith(MOVE_PREFIX)) return null;
  try {
    const value = decodeLinkState<{ r?: unknown; m?: unknown } | null>(
      fragment.slice(MOVE_PREFIX.length),
    );
    const rule = typeof value?.r === 'number' ? rules[value.r] : undefined;
    const moves = value?.m;
    if (!rule || !Array.isArray(moves) || !moves.length || moves.length > MAX_LINK_MOVES) return null;
    return replay(rule, moves as number[]);
  } catch {
    return null;
  }
}
