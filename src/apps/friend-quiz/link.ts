import { decodeLinkState, encodeLinkState } from '../../lib/game/link-state.ts';
import {
  checkAnswers,
  checkItems,
  cleanName,
  isId,
  isOwn,
  MAX_NAME,
  type Item,
  type Quiz,
} from './rules.ts';

/** A quiz to answer. */
export const QUIZ_PREFIX = '#q=';
/** One friend's answers, on the way back to the quiz maker. */
export const RESULT_PREFIX = '#r=';

export type Reply = {
  quiz: Quiz;
  friend: string;
  answers: number[];
  /** A number of the friend's browser: two friends with no name and the same answers stay two. */
  from: number;
};

const packItem = (item: Item) =>
  isOwn(item) ? [item.text, item.options, item.answer] : [item.bank, item.answer];

const unpackItem = (value: unknown) => {
  if (!Array.isArray(value)) return null;
  const [first, second, third] = value as unknown[];
  if (value.length === 3) return { text: first, options: second, answer: third };
  return value.length === 2 ? { bank: first, answer: second } : null;
};

const packQuiz = ({ id, name, items }: Quiz) => [id, name, items.map(packItem)];

function unpackQuiz(id: unknown, name: unknown, list: unknown): Quiz | null {
  if (!isId(id) || typeof name !== 'string' || cleanName(name) !== name) return null;
  if (!Array.isArray(list)) return null;
  const items = checkItems(list.map(unpackItem));
  // A quiz too long to be answered by link is not one this page made.
  return items && fitsInLink(id, items) ? { id, name, items } : null;
}

export const quizFragment = (quiz: Quiz): string => QUIZ_PREFIX + encodeLinkState(packQuiz(quiz));

export const resultFragment = ({ quiz, friend, answers, from }: Reply): string =>
  RESULT_PREFIX + encodeLinkState([...packQuiz(quiz), friend, answers, from]);

/** Read an untrusted link. Null when anything in it is not a quiz that this page could have made. */
export function readQuiz(fragment: string): Quiz | null {
  if (!fragment.startsWith(QUIZ_PREFIX)) return null;
  try {
    const value: unknown = decodeLinkState(fragment.slice(QUIZ_PREFIX.length));
    if (!Array.isArray(value) || value.length !== 3) return null;
    const [id, name, items] = value as unknown[];
    return unpackQuiz(id, name, items);
  } catch {
    return null;
  }
}

export function readResult(fragment: string): Reply | null {
  if (!fragment.startsWith(RESULT_PREFIX)) return null;
  try {
    const value: unknown = decodeLinkState(fragment.slice(RESULT_PREFIX.length));
    if (!Array.isArray(value) || value.length !== 6) return null;
    const [id, name, items, friend, given, from] = value as unknown[];
    const quiz = unpackQuiz(id, name, items);
    if (!quiz || !isId(from) || typeof friend !== 'string' || cleanName(friend) !== friend) {
      return null;
    }
    const answers = checkAnswers(quiz.items, given);
    return answers && { quiz, friend, answers, from };
  } catch {
    return null;
  }
}

/**
 * Whether the quiz still fits in a link with the longest answer a friend can send back: four bytes
 * for each letter of the longest name, and the largest answers.
 */
export function fitsInLink(id: number, items: readonly Item[]): boolean {
  const longest = '\u{20000}'.repeat(MAX_NAME);
  const quiz = { id, name: longest, items: [...items] };
  try {
    resultFragment({ quiz, friend: longest, answers: items.map(() => 3), from: 0xffff_ffff });
    return true;
  } catch {
    return false;
  }
}

/**
 * A short name for the questions of a quiz, to know a friend's answers again. It changes when a
 * question does. Not a secret and not a check of trust.
 */
export function quizKey({ id, items }: Quiz): string {
  const text = JSON.stringify([id, items.map(packItem)]);
  let hash = 0x811c9dc5;
  for (let at = 0; at < text.length; at += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(at), 0x01000193) >>> 0;
  }
  return hash.toString(36);
}
