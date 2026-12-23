import { decodeLinkState, encodeLinkState } from './link-state.ts';
import type { Turns } from './turns.ts';

const MOVE_PREFIX = '#g=';

type TurnLinkOptions<R extends string, G extends Turns<R>> = {
  /** The order is part of every link already sent: only ever add to the end. */
  rules: readonly R[];
  maxMoves: number;
  /** Must throw on the first illegal move. */
  replay: (rule: R, moves: readonly number[]) => G;
};

/** Links that hand a whole game to the other player. The moves stay in the URL fragment. */
export function createTurnLink<R extends string, G extends Turns<R>>({
  rules,
  maxMoves,
  replay,
}: TurnLinkOptions<R, G>) {
  return {
    /** The URL fragment for this game, or '' before the first move. */
    moveFragment(game: G): string {
      if (!game.moves.length) return '';
      return MOVE_PREFIX + encodeLinkState({ r: rules.indexOf(game.rule), m: game.moves });
    },
    /** Read an untrusted fragment. Every move is replayed, so an illegal game gives null. */
    readMoves(fragment: string): G | null {
      if (!fragment.startsWith(MOVE_PREFIX)) return null;
      try {
        const value = decodeLinkState<{ r?: unknown; m?: unknown } | null>(
          fragment.slice(MOVE_PREFIX.length),
        );
        const rule = typeof value?.r === 'number' ? rules[value.r] : undefined;
        const moves = value?.m;
        if (!rule || !Array.isArray(moves) || !moves.length || moves.length > maxMoves) return null;
        return replay(rule, moves as number[]);
      } catch {
        return null;
      }
    },
  };
}
