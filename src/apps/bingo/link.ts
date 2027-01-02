import { decodeLinkState, encodeLinkState, pickAt } from '../../lib/game/link-state.ts';
import {
  cleanText,
  cleanWord,
  isId,
  kinds,
  MAX_TITLE,
  MAX_WORDS,
  MIN_WORDS,
  type Deck,
} from './rules.ts';

export const LINK_PREFIX = '#g=';

/**
 * The link holds the set of cards and nothing else: not the order of the calls, which stays with the
 * caller, and no card code, so that everyone who opens it draws a card of their own.
 */
export const deckFragment = ({ kind, id, title, words }: Deck): string =>
  LINK_PREFIX + encodeLinkState([kinds.indexOf(kind), id, title, words]);

/** A title as it is kept. It may be left out. */
export const cleanTitle = (text: unknown): string | null =>
  text === '' ? '' : cleanText(text, MAX_TITLE);

/** Read an untrusted link. Null when anything in it is not a set that this page could have made. */
export function readDeck(fragment: string): Deck | null {
  if (!fragment.startsWith(LINK_PREFIX)) return null;
  try {
    const value: unknown = decodeLinkState(fragment.slice(LINK_PREFIX.length));
    if (!Array.isArray(value) || value.length !== 4) return null;
    const [kindAt, id, title, list] = value as unknown[];
    const kind = pickAt(kinds, kindAt);
    if (!kind || !isId(id) || !Array.isArray(list)) return null;
    if (typeof title !== 'string' || cleanTitle(title) !== title) return null;
    if (kind !== 'words') return list.length ? null : { kind, id, title, words: [] };
    if (list.length < MIN_WORDS || list.length > MAX_WORDS) return null;
    if (!list.every((word): word is string => cleanWord(word) === word)) return null;
    if (new Set(list.map((word) => (word as string).toLocaleLowerCase())).size !== list.length) {
      return null;
    }
    const deck = { kind, id, title, words: list as string[] };
    // Damaged letters can take more room than they came in, and then the set could not be sent on.
    deckFragment(deck);
    return deck;
  } catch {
    return null;
  }
}
