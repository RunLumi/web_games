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
      const ruleIndex = rules.indexOf(game.rule);
      if (ruleIndex < 0) throw new RangeError('Unknown rule.');
      return MOVE_PREFIX + encodeLinkState({ r: ruleIndex, m: game.moves });
    },
    /** Read an untrusted fragment. Every move is replayed, so an illegal game gives null. */
    readMoves(fragment: string): G | null {
      if (!fragment.startsWith(MOVE_PREFIX)) return null;
      try {
        const value = decodeLinkState<unknown>(fragment.slice(MOVE_PREFIX.length));
        if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
        if (!Object.hasOwn(value, 'r') || !Object.hasOwn(value, 'm')) return null;
        const { r, m: moves } = value as { r: unknown; m: unknown };
        if (typeof r !== 'number' || !Number.isInteger(r) || r < 0 || r >= rules.length) return null;
        if (!Array.isArray(moves) || !moves.length || moves.length > maxMoves) return null;
        if (!moves.every((move) => Number.isSafeInteger(move) && (move as number) >= 0)) return null;
        return replay(rules[r], moves as number[]);
      } catch {
        return null;
      }
    },
  };
}
