export const GROUP_COUNT = 4;
export const WORDS_PER_GROUP = 4;
export const MAX_MISTAKES = 4;
export const MAX_GROUP_LABEL_LENGTH = 40;
export const MAX_WORD_LENGTH = 48;

export type WordGroup = { label: string; words: [string, string, string, string] };
export type Puzzle = { version: 1; seed: number; groups: [WordGroup, WordGroup, WordGroup, WordGroup] };
export type GameStatus = 'playing' | 'won' | 'lost';
export type GameState = {
  puzzle: Puzzle;
  wordOrder: number[];
  selected: number[];
  solvedGroups: number[];
  mistakes: number;
  status: GameStatus;
};
export type GuessResult = { state: GameState; correct: boolean; groupIndex?: number };

function normalize(value: string) {
  return value.normalize('NFKC').trim().toLowerCase();
}

function cleanText(value: unknown, limit: number, label: string) {
  if (typeof value !== 'string') throw new TypeError(`${label} must be text.`);
  const cleaned = value.normalize('NFC').trim();
  if (!cleaned || cleaned.length > limit || /[\u0000-\u001f\u007f]/u.test(cleaned)) {
    throw new RangeError(`${label} is empty or too long.`);
  }
  return cleaned;
}

function randomSource(seed: number) {
  let state = seed >>> 0 || 0x6d2b79f5;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

function shuffledWordOrder(seed: number) {
  const random = randomSource(seed);
  const order = Array.from({ length: GROUP_COUNT * WORDS_PER_GROUP }, (_, index) => index);
  for (let index = order.length - 1; index > 0; index--) {
    const next = Math.floor(random() * (index + 1));
    [order[index], order[next]] = [order[next], order[index]];
  }
  return order;
}

export function createPuzzle(
  seed: number,
  input: readonly { label: string; words: readonly string[] }[],
): Puzzle {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffff_ffff) {
    throw new RangeError('Seed must be an unsigned 32-bit integer.');
  }
  if (!Array.isArray(input) || input.length !== GROUP_COUNT) {
    throw new RangeError(`A puzzle needs exactly ${GROUP_COUNT} groups.`);
  }

  const labels = new Set<string>();
  const words = new Set<string>();
  const groups = input.map((group, groupIndex) => {
    if (!group || typeof group !== 'object' || !Array.isArray(group.words)) {
      throw new TypeError(`Group ${groupIndex + 1} is invalid.`);
    }
    if (group.words.length !== WORDS_PER_GROUP) {
      throw new RangeError(`Group ${groupIndex + 1} needs exactly ${WORDS_PER_GROUP} words.`);
    }

    const label = cleanText(group.label, MAX_GROUP_LABEL_LENGTH, `Group ${groupIndex + 1}`);
    const normalizedLabel = normalize(label);
    if (labels.has(normalizedLabel)) throw new RangeError('Group labels must be unique.');
    labels.add(normalizedLabel);

    const cleanedWords = group.words.map((word: unknown, wordIndex: number) => {
      const cleaned = cleanText(word, MAX_WORD_LENGTH, `Word ${groupIndex + 1}.${wordIndex + 1}`);
      const normalizedWord = normalize(cleaned);
      if (words.has(normalizedWord)) throw new RangeError('Puzzle words must be unique.');
      words.add(normalizedWord);
      return cleaned;
    });

    return { label, words: cleanedWords as WordGroup['words'] };
  });

  return { version: 1, seed, groups: groups as Puzzle['groups'] };
}

export function validatePuzzle(value: unknown): Puzzle {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Puzzle data must be an object.');
  }
  const candidate = value as { version?: unknown; seed?: unknown; groups?: unknown };
  if (candidate.version !== 1 || !Array.isArray(candidate.groups)) {
    throw new RangeError('Puzzle version or groups are invalid.');
  }
  return createPuzzle(candidate.seed as number, candidate.groups as WordGroup[]);
}

export function createGame(puzzleInput: unknown): GameState {
  const puzzle = validatePuzzle(puzzleInput);
  return {
    puzzle,
    wordOrder: shuffledWordOrder(puzzle.seed),
    selected: [],
    solvedGroups: [],
    mistakes: 0,
    status: 'playing',
  };
}

export function wordAt(state: GameState, position: number) {
  if (!Number.isInteger(position) || position < 0 || position >= state.wordOrder.length) {
    throw new RangeError('Word position is out of range.');
  }
  const wordIndex = state.wordOrder[position];
  const groupIndex = Math.floor(wordIndex / WORDS_PER_GROUP);
  const text = state.puzzle.groups[groupIndex].words[wordIndex % WORDS_PER_GROUP];
  return { text, groupIndex, solved: state.solvedGroups.includes(groupIndex) };
}

export function toggleWord(state: GameState, position: number): GameState {
  if (state.status !== 'playing') return state;
  const word = wordAt(state, position);
  if (word.solved) return state;
  if (state.selected.includes(position)) {
    return { ...state, selected: state.selected.filter((item) => item !== position) };
  }
  if (state.selected.length >= WORDS_PER_GROUP) return state;
  return { ...state, selected: [...state.selected, position] };
}

export function clearSelection(state: GameState): GameState {
  return state.status === 'playing' && state.selected.length > 0 ? { ...state, selected: [] } : state;
}

export function checkSelection(state: GameState): GuessResult {
  if (state.status !== 'playing') throw new Error('The puzzle is no longer active.');
  if (state.selected.length !== WORDS_PER_GROUP) {
    throw new RangeError(`Select exactly ${WORDS_PER_GROUP} words.`);
  }

  const groupIndexes = state.selected.map((position) => wordAt(state, position).groupIndex);
  const groupIndex = groupIndexes[0];
  const correct = groupIndexes.every((index) => index === groupIndex);
  if (correct) {
    const solvedGroups = [...state.solvedGroups, groupIndex];
    return {
      correct,
      groupIndex,
      state: {
        ...state,
        selected: [],
        solvedGroups,
        status: solvedGroups.length === GROUP_COUNT ? 'won' : 'playing',
      },
    };
  }

  const mistakes = state.mistakes + 1;
  return {
    correct,
    state: { ...state, selected: [], mistakes, status: mistakes >= MAX_MISTAKES ? 'lost' : 'playing' },
  };
}

export function checkGroupGuess(puzzleInput: unknown, guessInput: unknown) {
  const puzzle = validatePuzzle(puzzleInput);
  if (!Array.isArray(guessInput) || guessInput.length !== WORDS_PER_GROUP) {
    throw new RangeError(`A group guess needs exactly ${WORDS_PER_GROUP} words.`);
  }
  const guess = guessInput.map((word: unknown, index: number) =>
    cleanText(word, MAX_WORD_LENGTH, `Guess word ${index + 1}`),
  );
  const normalizedGuess = guess.map(normalize);
  if (new Set(normalizedGuess).size !== WORDS_PER_GROUP) {
    throw new RangeError('A group guess cannot repeat a word.');
  }
  return puzzle.groups.some((group) => {
    const answer = new Set(group.words.map(normalize));
    return normalizedGuess.every((word) => answer.has(word));
  });
}
