import { createRandom } from '../../lib/game/random.ts';

/** A colour, or a digit, as a number from 0. */
export type Code = readonly number[];
export type Draft = readonly (number | null)[];
export type Level = 'easy' | 'medium' | 'hard' | 'digits';
export type KindRules = {
  level: Level;
  places: number;
  symbols: number;
  /** Whether a colour can be in the code more than once. */
  repeats: boolean;
};
/** Links and saves hold positions in this list: only add at its end. */
export const kinds: readonly KindRules[] = [
  { level: 'easy', places: 4, symbols: 6, repeats: false },
  { level: 'medium', places: 4, symbols: 6, repeats: true },
  { level: 'hard', places: 5, symbols: 8, repeats: true },
  { level: 'digits', places: 4, symbols: 10, repeats: false },
];
export const kindOf = (level: Level): number => kinds.findIndex((kind) => kind.level === level);

export type Puzzle = { kind: number; seed: number; code: Code };
/** `placed`: right colour in the right place. `misplaced`: right colour in another place. */
export type Answer = { placed: number; misplaced: number };
export type Marks = { guesses: readonly Code[]; draft: Draft };
/** `clash`: the draft contradicts an answer. `fits`: it does not. `code`: here is one that fits. */
export type Reason = 'clash' | 'fits' | 'code';
export type Hint = { reason: Reason; row: number | null; code: Code | null; after: Marks };

/** Nobody needs this many. It bounds what is stored. */
export const MAX_GUESSES = 99;

const codesByKind = new Map<number, readonly Code[]>();

/** Every code of a kind, always in the same order. Made once, because it takes a few milliseconds. */
export function codesOf(kind: number): readonly Code[] {
  const known = codesByKind.get(kind);
  if (known) return known;
  const { places, symbols, repeats } = kinds[kind];
  const all = Array.from({ length: symbols }, (_, symbol) => symbol);
  let codes: Code[] = [[]];
  for (let place = 0; place < places; place++) {
    codes = codes.flatMap((code) =>
      all.filter((symbol) => repeats || !code.includes(symbol)).map((symbol) => [...code, symbol]),
    );
  }
  codesByKind.set(kind, codes);
  return codes;
}

const codeAt = (kind: number, seed: number): Code => {
  const codes = codesOf(kind);
  return codes[Math.floor(createRandom(seed)() * codes.length)];
};

export function createPuzzle(kind: number, seed: number): Puzzle {
  if (!kinds[kind]) throw new RangeError('Unknown kind of code.');
  return { kind, seed, code: codeAt(kind, seed) };
}

export const isSame = (one: Code, other: Code): boolean =>
  one.length === other.length && one.every((symbol, place) => symbol === other[place]);

/** Whether these symbols can be a code of this kind. */
export function isCode(kind: number, code: Draft): code is Code {
  const { places, symbols, repeats } = kinds[kind];
  return (
    code.length === places &&
    code.every((symbol) => Number.isInteger(symbol) && symbol! >= 0 && symbol! < symbols) &&
    (repeats || new Set(code).size === places)
  );
}

/**
 * A seed that gives this code, looked for from `from` upwards. So a code that a player makes
 * travels in the same kind of link as every other one. There are at most 32,768 codes of a kind,
 * and seeds are spread evenly, so it is found within a few milliseconds.
 */
export function seedFor(kind: number, code: Code, from: number): number {
  if (!isCode(kind, code)) throw new RangeError('This is not a code of this kind.');
  let seed = from >>> 0;
  while (!isSame(codeAt(kind, seed), code)) seed = (seed + 1) >>> 0;
  return seed;
}

/** What the game says about a guess. Each symbol of the code counts once. */
export function answerTo(code: Code, guess: Code): Answer {
  let placed = 0;
  let shared = 0;
  const left = new Array<number>(10).fill(0);
  for (let place = 0; place < code.length; place++) {
    if (code[place] === guess[place]) placed++;
    // Above 0 there are symbols of the code that wait for a match, below 0 symbols of the guess.
    if (left[code[place]]++ < 0) shared++;
    if (left[guess[place]]-- > 0) shared++;
  }
  return { placed, misplaced: shared - placed };
}

const isAnswer = (one: Answer, other: Answer) =>
  one.placed === other.placed && one.misplaced === other.misplaced;

export type Clue = { guess: Code; answer: Answer };
export const cluesOf = ({ code }: Pick<Puzzle, 'code'>, guesses: readonly Code[]): Clue[] =>
  guesses.map((guess) => ({ guess, answer: answerTo(code, guess) }));

/** The first answer that this code contradicts, or -1. */
export const clashOf = (clues: readonly Clue[], code: Code): number =>
  clues.findIndex(({ guess, answer }) => !isAnswer(answerTo(code, guess), answer));

/** Every code that fits all answers so far. */
export const possibleCodes = (kind: number, clues: readonly Clue[]): readonly Code[] =>
  clues.length ? codesOf(kind).filter((code) => clashOf(clues, code) < 0) : codesOf(kind);

const MAX_TRIED = 40;
const MAX_COMPARED = 400;

/** Some of a list, evenly spread. */
function someOf<Item>(items: readonly Item[], most: number, shift = 0): Item[] {
  if (items.length <= most) return [...items];
  const step = items.length / most;
  return Array.from(
    { length: most },
    (_, index) => items[Math.floor((index + shift) * step) % items.length],
  );
}

/**
 * A code that can still be the answer and that splits the others well. It is chosen from what the
 * player can see, never from the secret code; the seed only varies the first guess.
 */
export const suggest = (kind: number, clues: readonly Clue[], seed = 0): Code | null =>
  suggestFrom(possibleCodes(kind, clues), seed);

/** Like `suggest`, for codes that are known to fit every answer. */
export function suggestFrom(possible: readonly Code[], seed = 0): Code | null {
  if (!possible.length) return null;
  const compared = someOf(possible, MAX_COMPARED);
  // Another use of the seed than the one that makes the code.
  const shift = createRandom(~seed)();
  let best: { code: Code; left: number } | null = null;
  for (const code of someOf(possible, MAX_TRIED, shift)) {
    const groups = new Map<number, number>();
    for (const other of compared) {
      const { placed, misplaced } = answerTo(other, code);
      const group = placed * 10 + misplaced;
      groups.set(group, (groups.get(group) ?? 0) + 1);
    }
    const left = [...groups.values()].reduce((sum, count) => sum + count * count, 0);
    if (!best || left < best.left) best = { code, left };
  }
  return best!.code;
}

export const emptyDraft = (kind: number): Draft =>
  Array.from({ length: kinds[kind].places }, () => null);
export const startMarks = ({ kind }: Pick<Puzzle, 'kind'>): Marks => ({
  guesses: [],
  draft: emptyDraft(kind),
});

/** Put a symbol in a place, or null to empty it. Where nothing repeats, a used symbol moves. */
export function put(kind: number, draft: Draft, place: number, symbol: number | null): Draft {
  const { repeats } = kinds[kind];
  return draft.map((now, at) => {
    if (at === place) return symbol;
    return !repeats && symbol !== null && now === symbol ? null : now;
  });
}

/** Give an answer to the draft. An unfinished one changes nothing. */
export function check(kind: number, marks: Marks): Marks {
  const { guesses, draft } = marks;
  if (!isCode(kind, draft) || guesses.length >= MAX_GUESSES) return marks;
  return { guesses: [...guesses, draft], draft: emptyDraft(kind) };
}

export function isSolved({ code }: Pick<Puzzle, 'code'>, { guesses }: Marks): boolean {
  const last = guesses.at(-1);
  return last !== undefined && isSame(code, last);
}

/** Judge the draft if it is complete, or else show a code that fits every answer. */
export function hintFor(puzzle: Puzzle, marks: Marks): Hint | null {
  if (isSolved(puzzle, marks)) return null;
  const { kind, seed } = puzzle;
  const clues = cluesOf(puzzle, marks.guesses);
  const { draft } = marks;
  if (isCode(kind, draft)) {
    const row = clashOf(clues, draft);
    return row < 0
      ? { reason: 'fits', row: null, code: draft, after: check(kind, marks) }
      : { reason: 'clash', row, code: null, after: { ...marks, draft: emptyDraft(kind) } };
  }
  const code = suggest(kind, clues, seed);
  return code && { reason: 'code', row: null, code, after: check(kind, { ...marks, draft: code }) };
}
