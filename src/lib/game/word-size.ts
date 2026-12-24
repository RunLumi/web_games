const parts = (text: string) => text.split(/[\s-]+/);

/** Letters in the longest part of a text that cannot wrap, to size it in CSS. Marks on a letter take no width. */
export function longestPart(text: string) {
  return Math.max(...parts(text).map((part) => [...part.replace(/\p{M}/gu, '')].length));
}

const WIDE_LETTER =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Malayalam}\p{Script=Myanmar}ー]/u;

/** Like `longestPart`, but for one large word: vowel signs beside a letter count, and wide scripts count more. */
export function widestPart(text: string) {
  return Math.max(
    ...parts(text).map((part) =>
      [...part.replace(/[\p{Mn}\p{Cf}]/gu, '')].reduce(
        (width, letter) => width + (WIDE_LETTER.test(letter) ? 1.5 : 1),
        0,
      ),
    ),
  );
}
