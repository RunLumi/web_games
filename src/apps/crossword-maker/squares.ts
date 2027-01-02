import { capitals, lettersOf } from '../../lib/game/letters.ts';

/** Crosswords of these languages leave accents out, so É and E can share a square. */
const PLAIN_LETTERS = new Set(['en', 'es', 'fr', 'pt', 'it', 'ca', 'gl', 'nl']);
/** There a tilde and a cedilla go as well. Spanish Ñ and Catalan Ç are letters of their own. */
const PLAINEST = new Set(['en', 'fr', 'pt']);

const SMALL_KANA = 'ァィゥェォッャュョヮヵヶ';
const LARGE_KANA = 'アイウエオツヤユヨワカケ';
const FINAL_HEBREW = 'ךםןףץ';
const PLAIN_HEBREW = 'כמנפצ';

/** One letter as it stands in a square, so that every word that should cross there can. */
function plain(letter: string, language: string): string {
  if (/^[\u3041-\u3096\u30A1-\u30F6]/u.test(letter)) {
    // Japanese crosswords use katakana, and small signs fill a square like large ones.
    const katakana = letter.replace(/[\u3041-\u3096]/gu, (sign) =>
      String.fromCodePoint(sign.codePointAt(0)! + 0x60),
    );
    const at = SMALL_KANA.indexOf(katakana);
    return at < 0 ? katakana : LARGE_KANA[at];
  }
  const final = FINAL_HEBREW.indexOf(letter);
  if (final >= 0) return PLAIN_HEBREW[final];
  if (/^[أإآٱ]/u.test(letter)) return 'ا';
  if (!PLAIN_LETTERS.has(language) || !/^\p{Script=Latin}/u.test(letter)) return letter;
  const marks = PLAINEST.has(language) ? /[\u0300-\u0303\u0308\u0327]/gu : /[\u0300-\u0302\u0308]/gu;
  return letter.normalize('NFD').replace(marks, '').normalize('NFC');
}

/** Arabic vowel marks and the line that stretches a word, and Hebrew points. Crosswords leave them out. */
const POINTS = /[\u0640\u064B-\u065F\u0670\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/gu;

/** The language of a page without its region, which decides how letters fill squares. */
export const languageOf = (lang: string): string => lang.split('-')[0].toLowerCase();

/** The squares that a word fills. Spaces and hyphens fill none. */
export function squaresOf(text: string, lang: string): string[] {
  const language = languageOf(lang);
  return lettersOf(capitals(text, language).replace(POINTS, '')).map((letter) =>
    plain(letter, language),
  );
}
