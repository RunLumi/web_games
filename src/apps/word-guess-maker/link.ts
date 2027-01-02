import { decodeLinkState, encodeLinkState } from '../../lib/game/link-state.ts';
import { cleanHint, readWord, type Secret } from './rules.ts';

export const WORD_PREFIX = '#w=';

/** A word someone sent. `lang` is the language of the maker's page, which decides the squares. */
export type Puzzle = Secret & { hint: string; lang: string };

const LANG = /^[a-z]{2,3}(-[a-zA-Z0-9]{2,4})?$/;

export const wordFragment = ({ lang, word, hint }: Pick<Puzzle, 'lang' | 'word' | 'hint'>): string =>
  WORD_PREFIX + encodeLinkState([lang, word, hint]);

/** Read an untrusted link. Null when it is not one this page could have made. */
export function readPuzzle(fragment: string): Puzzle | null {
  if (!fragment.startsWith(WORD_PREFIX)) return null;
  try {
    const value: unknown = decodeLinkState(fragment.slice(WORD_PREFIX.length));
    if (!Array.isArray(value) || value.length !== 3) return null;
    const [lang, word, hint] = value as unknown[];
    if (typeof lang !== 'string' || !LANG.test(lang)) return null;
    const secret = readWord(word, lang);
    if (!secret || secret.word !== word || typeof hint !== 'string' || cleanHint(hint) !== hint) {
      return null;
    }
    return { ...secret, hint, lang };
  } catch {
    return null;
  }
}
