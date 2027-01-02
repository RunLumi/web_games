import {
  BANK_SIZE,
  checkItems,
  cleanName,
  isId,
  MAX_QUESTIONS,
  optionCount,
  type Item,
  type Quiz,
} from './rules.ts';

export const STORAGE_KEY = 'lumi.webgames.friend-quiz.v1';
/** The friends' scores have their own key, so that a tab that writes the quiz cannot drop them. */
export const SCORES_KEY = 'lumi.webgames.friend-quiz.scores.v1';
/** The quizzes of other people that this browser answered. */
export const ANSWERED_KEY = 'lumi.webgames.friend-quiz.answered.v1';

const MAX_BOARDS = 20;
const MAX_SCORES = 30;
const MAX_ANSWERED = 50;

/** The maker's own quiz. */
export type Draft = Quiz & {
  /** Ready questions the maker did not want, the newest last. */
  passed: number[];
  /** Set when the maker has finished asking. */
  isDone: boolean;
};

/** One friend's score, as the scoreboard shows it. */
export type Score = { from: number; friend: string; answers: string; right: number; total: number };
/** The scores of one of the maker's quizzes. */
export type Board = { key: string; scores: Score[] };
/** `from` is this browser's number for one quiz, sent along with the score. */
export type Answered = { key: string; answers: number[]; from: number };

/** The maker can change the questions of a quiz, and the scores already in stay with it. */
export const boardKey = (id: number) => id.toString(36);

const parse = (text: string | null): unknown => {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const isKey = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-z]{1,7}$/.test(value);

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_QUESTIONS;

export const packDraft = (draft: Draft) => JSON.stringify(draft);

export function unpackDraft(text: string | null): Draft | null {
  const value = parse(text);
  if (!isRecord(value)) return null;
  const { id, name, items, passed, isDone } = value;
  if (!isId(id) || typeof name !== 'string') return null;
  const kept = checkItems(items, 0);
  if (!kept || !Array.isArray(passed) || passed.length > BANK_SIZE) return null;
  if (!passed.every((bank): bank is number => Number.isInteger(bank) && bank >= 0 && bank < BANK_SIZE)) {
    return null;
  }
  if (typeof isDone !== 'boolean') return null;
  // A name still being typed can end in a space: it is kept as typed, and cleaned when sent.
  return { id, name: cleanName(name.trim()) === null ? '' : name, items: kept, passed, isDone };
}

const isScore = (score: unknown): score is Score =>
  isRecord(score) &&
  isId(score.from) &&
  typeof score.friend === 'string' &&
  cleanName(score.friend) === score.friend &&
  typeof score.answers === 'string' &&
  /^[0-3]{1,10}$/.test(score.answers) &&
  isCount(score.right) &&
  isCount(score.total) &&
  score.total >= 1 &&
  score.right <= score.total &&
  score.answers.length === score.total;

export function readBoards(text: string | null): Board[] {
  const value = parse(text);
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_BOARDS).flatMap((board) => {
    if (!isRecord(board) || !isKey(board.key) || !Array.isArray(board.scores)) return [];
    return [{ key: board.key, scores: board.scores.slice(0, MAX_SCORES).filter(isScore) }];
  });
}

export const scoresOf = (boards: readonly Board[], key: string) =>
  boards.find((board) => board.key === key)?.scores ?? [];

/**
 * The boards with one more score on the board of its quiz. A friend has one line: what they send
 * again takes its place. The board used last comes first, and the oldest are let go.
 */
export function addScore(boards: readonly Board[], key: string, score: Score): Board[] {
  const old = scoresOf(boards, key);
  const scores = old.some((other) => other.from === score.from)
    ? old.map((other) => (other.from === score.from ? score : other))
    : [...old, score].slice(-MAX_SCORES);
  return [{ key, scores }, ...boards.filter((board) => board.key !== key)].slice(0, MAX_BOARDS);
}

/** Best first; friends with the same score stay in the order they came in. */
export const ranked = (scores: readonly Score[]) =>
  [...scores].sort((a, b) => b.right / b.total - a.right / a.total);

export function readAnswered(text: string | null): Answered[] {
  const value = parse(text);
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, MAX_ANSWERED)
    .filter(
      (entry): entry is Answered =>
        isRecord(entry) &&
        isKey(entry.key) &&
        isId(entry.from) &&
        Array.isArray(entry.answers) &&
        entry.answers.length <= MAX_QUESTIONS &&
        entry.answers.every((a: unknown) => a === 0 || a === 1 || a === 2 || a === 3),
    );
}

/** The answers given so far to one quiz, as far as they fit its questions. */
export function answersOf(answered: readonly Answered[], key: string, items: readonly Item[]) {
  const answers = answered.find((entry) => entry.key === key)?.answers ?? [];
  const isFitting =
    answers.length <= items.length && answers.every((a, at) => a < optionCount(items[at]));
  return isFitting ? answers : [];
}

export const keepAnswers = (answered: readonly Answered[], entry: Answered): Answered[] =>
  [entry, ...answered.filter((other) => other.key !== entry.key)].slice(0, MAX_ANSWERED);
