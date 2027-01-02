import { cleanText } from '../../lib/game/clean-text.ts';
import { createRandom } from '../../lib/game/random.ts';
import { languageOf, squaresOf } from '../../lib/game/squares.ts';

export const MIN_LETTERS = 2;
export const MAX_LETTERS = 12;
export const MAX_TRIES = 6;
export const MAX_HINT = 60;
/** Longest word as typed: letters of some scripts take several signs. */
export const MAX_TYPED = 72;
/** A ready word longer than this is not a daily word. */
export const MAX_DAILY_LETTERS = 8;

export type Mark = 'correct' | 'present' | 'absent';

/** A word to guess: as it was typed, and the squares it fills. */
export type Secret = { word: string; letters: string[] };

/** A word that fits the game, or null. `lang` decides how letters fill squares. */
export function readWord(text: unknown, lang: string): Secret | null {
  const word = cleanText(text, MAX_TYPED);
  if (!word) return null;
  const letters = squaresOf(word, lang);
  return letters.length >= MIN_LETTERS && letters.length <= MAX_LETTERS ? { word, letters } : null;
}

export const cleanHint = (text: unknown): string | null =>
  text === '' ? '' : cleanText(text, MAX_HINT);

/** Their apostrophe belongs to the word, and is often left out when typing. */
const LOOSE_APOSTROPHE = new Set(['uk', 'be', 'sw']);

/** A letter as it is compared: what people leave out when they type does not count. */
function folded(letter: string, lang: string): string {
  const language = languageOf(lang);
  if (language === 'ru') return letter.replace('Ё', 'Е');
  return LOOSE_APOSTROPHE.has(language) ? letter.replace('ʼ', '') : letter;
}

/** Right squares first, then letters that stand elsewhere, each counted once. */
export function scoreGuess(
  answerLetters: readonly string[],
  guessLetters: readonly string[],
  lang = 'en',
): Mark[] {
  if (answerLetters.length !== guessLetters.length) {
    throw new RangeError('A guess needs as many letters as the word.');
  }
  const answer = answerLetters.map((letter) => folded(letter, lang));
  const guess = guessLetters.map((letter) => folded(letter, lang));
  const left = new Map<string, number>();
  answer.forEach((letter, at) => {
    if (guess[at] !== letter) left.set(letter, (left.get(letter) ?? 0) + 1);
  });
  return guess.map((letter, at) => {
    if (letter === answer[at]) return 'correct';
    const count = left.get(letter) ?? 0;
    if (!count) return 'absent';
    left.set(letter, count - 1);
    return 'present';
  });
}

export type Row = { letters: string[]; marks: Mark[] };
export type Status = 'playing' | 'won' | 'lost';

/** The round after these guesses. Guesses that do not fit, or come after the end, are dropped. */
export function replay(secret: Secret, guesses: readonly unknown[], lang: string) {
  const rows: Row[] = [];
  const kept: string[] = [];
  let status: Status = 'playing';
  for (const guess of guesses) {
    if (status !== 'playing') break;
    const read = readWord(guess, lang);
    if (!read || read.letters.length !== secret.letters.length) continue;
    const marks = scoreGuess(secret.letters, read.letters, lang);
    rows.push({ letters: read.letters, marks });
    kept.push(read.word);
    if (marks.every((mark) => mark === 'correct')) status = 'won';
    else if (rows.length >= MAX_TRIES) status = 'lost';
  }
  return { rows, guesses: kept, status };
}

const RANK: Record<Mark, number> = { absent: 0, present: 1, correct: 2 };

/** The best thing known about each letter tried so far, in the order first tried. */
export function triedLetters(rows: readonly Row[]): [string, Mark][] {
  const best = new Map<string, Mark>();
  for (const { letters, marks } of rows) {
    letters.forEach((letter, at) => {
      const old = best.get(letter);
      if (!old || RANK[marks[at]] > RANK[old]) best.set(letter, marks[at]);
    });
  }
  return [...best];
}

const TILES: Record<Mark, string> = { correct: '🟩', present: '🟨', absent: '⬛' };

/** Coloured squares for a shared result, without letters. A right-to-left chat does not mirror them. */
export const marksGrid = (rows: readonly Row[]): string =>
  rows.map(({ marks }) => `\u2066${marks.map((mark) => TILES[mark]).join('')}\u2069`).join('\n');

const ORDER_SEED = 0x51a7c0de;

export type DailyWord = Secret & { picture: string };

/**
 * The word of a day from a language's ready words, which stand in the order of their pictures.
 * Words repeat only after all have had their day.
 */
export function dailyWord(
  words: readonly string[],
  pictures: readonly string[],
  day: number,
  lang: string,
): DailyWord {
  const usable = words.flatMap((word, at) => {
    const secret = word ? readWord(word, lang) : null;
    return secret && secret.letters.length <= MAX_DAILY_LETTERS
      ? [{ ...secret, picture: pictures[at] }]
      : [];
  });
  if (!usable.length) throw new RangeError('This language has no daily words.');
  const random = createRandom(ORDER_SEED);
  for (let at = usable.length - 1; at > 0; at -= 1) {
    const other = Math.floor(random() * (at + 1));
    [usable[at], usable[other]] = [usable[other], usable[at]];
  }
  return usable[((day % usable.length) + usable.length) % usable.length];
}
