/** Scripts in which a sign for "no vowel" joins the next consonant to this one, as in क्ष. */
const JOINER = /[\u094D\u09CD\u0A4D\u0ACD\u0B4D\u0C4D\u0CCD\u0D4D\u17D2\u1039\u200D]$/u;
const MARK = /^[\p{M}\u200D]$/u;
/** Thai and Lao write this vowel as a letter, but it never stands alone. */
const SARA_AM = /^[\u0E33\u0EB3]$/u;
/** They belong to the letter before them, as in Uzbek oʻ and Hausa 'y. */
const APOSTROPHE = /^[ʻʼ’‘']$/u;
const LETTER = /^[\p{L}\p{N}]$/u;

/** Malayalam letters without a vowel, which older keyboards write as three signs. */
const CHILLU: Record<string, string> = { ണ: 'ൺ', ന: 'ൻ', ര: 'ർ', ല: 'ൽ', ള: 'ൾ', ക: 'ൿ' };

/** The word as it stands in the list: capitals where the script has them in everyday use. */
export function capitals(text: string, lang: string): string {
  const plain = text
    .normalize('NFC')
    .trim()
    .replace(/\s+/gu, ' ')
    .replace(/([ണനരലളക])\u0D4D\u200D/gu, (_, letter: string) => CHILLU[letter]);
  // Georgian capitals are missing in many fonts.
  if (/\p{Script=Georgian}/u.test(plain)) return plain;
  const ready = plain.replace(/և/gu, 'եվ');
  const dotted = lang === 'tr' || lang === 'az' ? ready.replace(/i/gu, 'İ') : ready;
  const large = dotted.toUpperCase();
  // Greek capitals have no accents, but keep the two dots.
  if (!/\p{Script=Greek}/u.test(large)) return large.normalize('NFC');
  return large
    .normalize('NFD')
    .replace(/[\u0301\u0342\u0313\u0314]/gu, '')
    .normalize('NFC');
}

/**
 * The letters of a word, each of which fills one square. This is not left to `Intl.Segmenter`,
 * because browsers disagree about joined consonants, and a link must give everyone the same board.
 */
export function lettersOf(text: string): string[] {
  const letters: string[] = [];
  for (const sign of text.normalize('NFC')) {
    const last = letters.at(-1);
    if (last !== undefined) {
      const isJoined = LETTER.test(sign) && JOINER.test(last);
      if (MARK.test(sign) || SARA_AM.test(sign) || APOSTROPHE.test(sign) || isJoined) {
        letters[letters.length - 1] += sign;
        continue;
      }
    }
    if (LETTER.test(sign)) letters.push(sign);
  }
  return letters.map((letter) => letter.replace(/[’‘']+$/u, 'ʼ'));
}

/** Arabic, Hebrew and their neighbours: this word runs from right to left. */
export const isRightToLeft = (text: string): boolean =>
  /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u.test(
    text,
  );
