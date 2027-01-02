import { cleanText } from '../../lib/game/clean-text.ts';
import { createRandom } from '../../lib/game/random.ts';

/**
 * The ready questions. A link names one by its number, so never remove, reorder or change the
 * meaning of a question or of one of its answers: every quiz already sent would change.
 */
export const BANK_SIZE = 20;
export const BANK_OPTIONS = 4;
export const MIN_QUESTIONS = 3;
export const MAX_QUESTIONS = 10;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 4;
export const MAX_NAME = 20;
export const MAX_TEXT = 80;
export const MAX_OPTION = 40;

/** A ready question, and the answer that is true for the quiz maker. */
export type BankItem = { bank: number; answer: number };
/** A question the quiz maker wrote. */
export type OwnItem = { text: string; options: string[]; answer: number };
export type Item = BankItem | OwnItem;

export type Quiz = {
  /** Orders the ready questions for the maker, and keeps two alike quizzes apart. */
  id: number;
  /** What the maker calls themselves, or empty. */
  name: string;
  items: Item[];
};

export const isOwn = (item: Item): item is OwnItem => 'text' in item;
export const optionCount = (item: Item) => (isOwn(item) ? item.options.length : BANK_OPTIONS);

export const isId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0xffff_ffff;

const isIndex = (value: unknown, length: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < length;

/** A name as it is kept. It may be left out. */
export const cleanName = (text: unknown): string | null =>
  text === '' ? '' : cleanText(text, MAX_NAME);

export type OwnProblem = 'text' | 'options' | 'answer';

/** A typed question with its answers, ready to keep, or what is wrong with it. */
export function readOwn(
  text: string,
  options: readonly string[],
  answer: number,
): { item: OwnItem } | { problem: OwnProblem } {
  const question = cleanText(text, MAX_TEXT);
  if (question === null) return { problem: 'text' };
  const kept: string[] = [];
  let truth = -1;
  for (let place = 0; place < options.length; place += 1) {
    if (!options[place].trim()) continue;
    const option = cleanText(options[place], MAX_OPTION);
    if (option === null) return { problem: 'options' };
    if (place === answer) truth = kept.length;
    kept.push(option);
  }
  if (kept.length < MIN_OPTIONS || kept.length > MAX_OPTIONS) return { problem: 'options' };
  if (new Set(kept.map((option) => option.toLocaleLowerCase())).size !== kept.length) {
    return { problem: 'options' };
  }
  if (truth < 0) return { problem: 'answer' };
  return { item: { text: question, options: kept, answer: truth } };
}

/** An untrusted item, from a link or from storage. Null when this page could not have made it. */
export function checkItem(value: unknown): Item | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Record<string, unknown>;
  if ('text' in item) {
    const { text, options, answer } = item;
    if (!Array.isArray(options) || options.length > MAX_OPTIONS) return null;
    if (!options.every((option): option is string => typeof option === 'string')) return null;
    if (typeof text !== 'string' || !isIndex(answer, options.length)) return null;
    const read = readOwn(text, options, answer);
    if (!('item' in read)) return null;
    const same =
      read.item.text === text &&
      read.item.options.length === options.length &&
      read.item.options.every((option, place) => option === options[place]);
    return same ? read.item : null;
  }
  const { bank, answer } = item;
  if (!isIndex(bank, BANK_SIZE) || !isIndex(answer, BANK_OPTIONS)) return null;
  return { bank, answer };
}

/** An untrusted list of questions: never longer than a quiz, and no ready question twice. */
export function checkItems(value: unknown, least = MIN_QUESTIONS): Item[] | null {
  if (!Array.isArray(value) || value.length < least || value.length > MAX_QUESTIONS) return null;
  const items = value.map(checkItem);
  if (!items.every((item): item is Item => item !== null)) return null;
  const banks = items.filter((item): item is BankItem => !isOwn(item)).map((item) => item.bank);
  return new Set(banks).size === banks.length ? items : null;
}

/** The order in which one maker is offered the ready questions. */
export function bankOrder(id: number): number[] {
  const random = createRandom(id);
  const order = Array.from({ length: BANK_SIZE }, (_, at) => at);
  for (let at = order.length - 1; at > 0; at -= 1) {
    const other = Math.floor(random() * (at + 1));
    [order[at], order[other]] = [order[other], order[at]];
  }
  return order;
}

/**
 * The ready question to offer next: the first that is neither in the quiz nor passed over. When all
 * are used up the passed ones come back, the longest ago first.
 */
export function nextBank(id: number, items: readonly Item[], passed: readonly number[]): number | null {
  const used = new Set(items.flatMap((item) => (isOwn(item) ? [] : [item.bank])));
  const fresh = bankOrder(id).find((bank) => !used.has(bank) && !passed.includes(bank));
  return fresh ?? passed.find((bank) => !used.has(bank)) ?? null;
}

/** The list of passed questions after one more, each kept once and the newest last. */
export const pass = (passed: readonly number[], bank: number) => [
  ...passed.filter((other) => other !== bank),
  bank,
];

/** How many of a friend's answers are the true ones. */
export const countRight = (items: readonly Item[], answers: readonly number[]) =>
  items.reduce((right, item, at) => right + Number(answers[at] === item.answer), 0);

/** A friend's answers to the whole quiz, or null. */
export function checkAnswers(items: readonly Item[], value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length !== items.length) return null;
  return value.every((answer, at) => isIndex(answer, optionCount(items[at])))
    ? (value as number[])
    : null;
}

export type Verdict = 'high' | 'middle' | 'low';

export function verdict(right: number, total: number): Verdict {
  if (right * 5 >= total * 4) return 'high';
  return right * 2 >= total ? 'middle' : 'low';
}
