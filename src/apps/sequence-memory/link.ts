import { decodeLinkState, encodeLinkState, pickAt } from '../../lib/game/link-state.ts';
import { boards, isBoard, isOrder, isScore, isSeed, orders, type Setup } from './rules.ts';

/** A friend's sequence and how many steps of it they repeated. */
export type Challenge = Setup & { seed: number; score: number };

const PREFIX = '#s=';

export const isChallengeLink = (fragment: string): boolean => fragment.startsWith(PREFIX);

/** The URL fragment for "the same sequence, beat my score". */
export function challengeFragment({ board, order, seed, score }: Challenge): string {
  if (!isScore(score)) return '';
  return PREFIX + encodeLinkState([boards.indexOf(board), orders.indexOf(order), seed, score]);
}

/** Read an untrusted fragment. Anything but a whole, possible challenge gives null. */
export function readChallenge(fragment: string): Challenge | null {
  if (!isChallengeLink(fragment)) return null;
  try {
    const value = decodeLinkState(fragment.slice(PREFIX.length));
    if (!Array.isArray(value) || value.length !== 4 || !value.every(Number.isInteger)) return null;
    const [boardIndex, orderIndex, seed, score] = value as number[];
    const board = pickAt(boards, boardIndex);
    const order = pickAt(orders, orderIndex);
    if (!isBoard(board) || !isOrder(order) || !isSeed(seed) || !isScore(score)) return null;
    return { board, order, seed, score };
  } catch {
    return null;
  }
}
