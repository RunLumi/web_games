export const WORD_LENGTH = 6;
export const MAX_GUESSES = 6;
const DAY_MS = 86_400_000;
const DAILY_ORDER_VERSION = 1;
const DAILY_ORDER_SEED = 0x51a7c0de;

export type TileMark = 'correct' | 'present' | 'absent';
export type WordBank = {
  version: 1;
  sourceCommit: string;
  license: 'GPL-2.0';
  answers: string[];
  guesses: string[];
};
export type GuessResult = { word: string; marks: TileMark[] };

const MARK_TILES: Record<TileMark, string> = { correct: '🟩', present: '🟨', absent: '⬛' };

/**
 * Rows of coloured squares for a shared result. Letters and the answer are left out.
 * Each row is a left-to-right isolate, so a right-to-left chat does not mirror it.
 */
export function marksGrid(guesses: readonly GuessResult[]): string {
  return guesses
    .map(({ marks }) => `\u2066${marks.map((mark) => MARK_TILES[mark]).join('')}\u2069`)
    .join('\n');
}

export type GameStatus = 'playing' | 'won' | 'lost';
export type GameState = {
  version: 1;
  orderVersion: typeof DAILY_ORDER_VERSION;
  dateKey: string;
  answer: string;
  guesses: GuessResult[];
  status: GameStatus;
};
export type DailySave = { version: 1; dateKey: string; guesses: string[] };
export type GuessError = 'invalid-word' | 'word-not-listed' | 'duplicate-guess' | 'game-finished';

export function splitGraphemes(text: string): string[] {
  const clusters: string[] = [];
  for (const character of text.normalize('NFD')) {
    if (/^\p{M}$/u.test(character) && clusters.length > 0) {
      clusters[clusters.length - 1] += character;
    } else {
      clusters.push(character);
    }
  }
  return clusters.map((cluster) => cluster.normalize('NFC'));
}

export function normalizeGuess(value: string): string {
  return splitGraphemes(value.trim().toLocaleLowerCase('vi-VN')).join('').normalize('NFC');
}

function validateDateKey(dateKey: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(dateKey)) throw new RangeError('Date key must be YYYY-MM-DD.');
  const milliseconds = Date.parse(`${dateKey}T00:00:00.000Z`);
  if (!Number.isFinite(milliseconds) || new Date(milliseconds).toISOString().slice(0, 10) !== dateKey) {
    throw new RangeError('Date key is not a valid UTC date.');
  }
  return Math.floor(milliseconds / DAY_MS);
}

function validWord(word: string): boolean {
  return splitGraphemes(word).length === WORD_LENGTH && /^[\p{L}\p{M}]+$/u.test(word);
}

function validateWordBank(wordBank: WordBank): void {
  if (
    !wordBank ||
    wordBank.version !== 1 ||
    wordBank.license !== 'GPL-2.0' ||
    !Array.isArray(wordBank.answers) ||
    !Array.isArray(wordBank.guesses) ||
    wordBank.answers.length < 1 ||
    wordBank.guesses.length < wordBank.answers.length
  ) {
    throw new RangeError('Vietnamese word bank is invalid.');
  }
}

function shuffledAnswers(answers: readonly string[]): string[] {
  const result = [...answers];
  let seed = DAILY_ORDER_SEED;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x1_0000_0000;
  };
  for (let index = result.length - 1; index > 0; index--) {
    const next = Math.floor(random() * (index + 1));
    [result[index], result[next]] = [result[next], result[index]];
  }
  return result;
}

export function createDailyGame(dateKey: string, wordBank: WordBank): GameState {
  const dayNumber = validateDateKey(dateKey);
  validateWordBank(wordBank);
  if (wordBank.answers.some((word) => !validWord(normalizeGuess(word)))) {
    throw new RangeError('Answer list contains an invalid six-letter Vietnamese word.');
  }
  const answers = shuffledAnswers(wordBank.answers.map(normalizeGuess));
  const answerIndex = ((dayNumber % answers.length) + answers.length) % answers.length;
  return {
    version: 1,
    orderVersion: DAILY_ORDER_VERSION,
    dateKey,
    answer: answers[answerIndex],
    guesses: [],
    status: 'playing',
  };
}

/** Persist only the current day's submitted guesses. The answer is re-derived from the local bank. */
export function serializeDailyGame(state: GameState): string {
  const save: DailySave = {
    version: 1,
    dateKey: state.dateKey,
    guesses: state.guesses.map(({ word }) => word),
  };
  return JSON.stringify(save);
}

/** Restore a current-day round by replaying its guesses through the same rules. */
export function restoreDailyGame(
  dateKey: string,
  wordBank: WordBank,
  serialized: string | null,
): GameState {
  const fresh = createDailyGame(dateKey, wordBank);
  if (!serialized) return fresh;

  let saved: unknown;
  try {
    saved = JSON.parse(serialized);
  } catch {
    return fresh;
  }
  if (
    !saved ||
    typeof saved !== 'object' ||
    !('version' in saved) ||
    saved.version !== 1 ||
    !('dateKey' in saved) ||
    saved.dateKey !== dateKey ||
    !('guesses' in saved) ||
    !Array.isArray(saved.guesses) ||
    saved.guesses.length > MAX_GUESSES ||
    saved.guesses.some((guess) => typeof guess !== 'string')
  ) {
    return fresh;
  }

  let restored = fresh;
  for (const guess of saved.guesses) {
    const next = submitGuess(restored, guess, wordBank);
    if (typeof next === 'string') return fresh;
    restored = next;
  }
  return restored;
}

export function scoreGuess(answerInput: string, guessInput: string): TileMark[] {
  const answer = splitGraphemes(normalizeGuess(answerInput));
  const guess = splitGraphemes(normalizeGuess(guessInput));
  if (answer.length !== WORD_LENGTH || guess.length !== WORD_LENGTH) {
    throw new RangeError(`Words must have exactly ${WORD_LENGTH} Vietnamese letters.`);
  }
  const marks: TileMark[] = Array<TileMark>(WORD_LENGTH).fill('absent');
  const remaining = new Map<string, number>();
  for (let index = 0; index < WORD_LENGTH; index++) {
    if (guess[index] === answer[index]) {
      marks[index] = 'correct';
    } else {
      remaining.set(answer[index], (remaining.get(answer[index]) ?? 0) + 1);
    }
  }
  for (let index = 0; index < WORD_LENGTH; index++) {
    if (marks[index] === 'correct') continue;
    const count = remaining.get(guess[index]) ?? 0;
    if (count > 0) {
      marks[index] = 'present';
      remaining.set(guess[index], count - 1);
    }
  }
  return marks;
}

export function submitGuess(
  state: GameState,
  input: string,
  wordBank: WordBank,
): GameState | GuessError {
  validateWordBank(wordBank);
  if (
    !state ||
    state.version !== 1 ||
    state.orderVersion !== DAILY_ORDER_VERSION ||
    !['playing', 'won', 'lost'].includes(state.status)
  ) {
    throw new RangeError('Game state is invalid.');
  }
  if (state.status !== 'playing' || state.guesses.length >= MAX_GUESSES) return 'game-finished';
  const word = normalizeGuess(input);
  if (!validWord(word)) return 'invalid-word';
  const allowed = new Set([...wordBank.guesses, ...wordBank.answers].map(normalizeGuess));
  if (!allowed.has(word)) return 'word-not-listed';
  if (state.guesses.some((guess) => guess.word === word)) return 'duplicate-guess';

  const guesses = [...state.guesses, { word, marks: scoreGuess(state.answer, word) }];
  const status: GameStatus =
    word === state.answer ? 'won' : guesses.length >= MAX_GUESSES ? 'lost' : 'playing';
  return { ...state, guesses, status };
}

export function visibleGameState(state: GameState): Omit<GameState, 'answer'> & { answer?: string } {
  const { answer, ...publicState } = state;
  return state.status === 'playing' ? publicState : { ...publicState, answer };
}

/** Explicitly requested answer reveal for the MCP solve action. */
export function revealAnswer(state: GameState): string {
  if (!state || state.version !== 1) throw new RangeError('Game state is invalid.');
  return state.answer;
}

export { DAILY_ORDER_VERSION };
