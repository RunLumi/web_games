import { createRandom } from '../../lib/game/random.ts';
import { decodeLinkState, encodeLinkState } from '../../lib/game/link-state.ts';
import {
  isSize,
  jumpFrom,
  MAX_ANSWER,
  MAX_NOTE,
  MAX_NOTES,
  MAX_TITLE,
  problemWith,
  squaresOf,
  type Board,
  type Jump,
  type Note,
  type Size,
} from './rules.ts';

export const LINK_PREFIX = '#b=';

/** The link holds the finished board, so a later change of the rules never changes a board that was sent. */
export const boardFragment = ({ size, jumps, title, notes }: Board): string =>
  LINK_PREFIX +
  encodeLinkState([
    size,
    jumps.flat(),
    title,
    notes.map(({ square, text, answer }) => (answer ? [square, text, answer] : [square, text])),
  ]);

const isText = (text: unknown, most: number): text is string =>
  typeof text === 'string' && text.length <= most;

/** Line breaks and bars mean something in the form, so no question can contain them. */
export const isLine = (text: string, answer: string): boolean =>
  Boolean(text.trim()) && !/[\r\n|｜]/u.test(text) && !/[\r\n]/u.test(answer);

/** Whether a square can hold a question: a piece must be able to end its move there. */
export const canHoldNote = (size: Size, jumps: readonly Jump[], square: number): boolean =>
  Number.isInteger(square) && square >= 1 && square < squaresOf(size) && !jumpFrom({ jumps }, square);

/** Read an untrusted link. Null when anything in it is not a board that this page could have made. */
export function readBoard(fragment: string): Board | null {
  if (!fragment.startsWith(LINK_PREFIX)) return null;
  try {
    const value: unknown = decodeLinkState(fragment.slice(LINK_PREFIX.length));
    if (!Array.isArray(value) || value.length !== 4) return null;
    const [size, flat, title, list] = value as unknown[];
    if (!isSize(size) || !isText(title, MAX_TITLE)) return null;
    if (!Array.isArray(flat) || flat.length % 2 || !Array.isArray(list)) return null;
    const jumps = Array.from({ length: flat.length / 2 }, (_, at): Jump => [
      flat[at * 2],
      flat[at * 2 + 1],
    ]);
    if (problemWith(size, jumps) || list.length > MAX_NOTES) return null;
    const notes: Note[] = [];
    for (const entry of list as unknown[]) {
      if (!Array.isArray(entry) || (entry.length !== 2 && entry.length !== 3)) return null;
      const [square, text, answer = ''] = entry as unknown[];
      if (typeof square !== 'number' || !canHoldNote(size, jumps, square)) return null;
      if (!isText(text, MAX_NOTE) || !isText(answer, MAX_ANSWER) || !isLine(text, answer)) return null;
      if (notes.some((note) => note.square === square)) return null;
      notes.push({ square, text, answer });
    }
    const board = { size, jumps, title, notes };
    // Damaged letters can take more room than they came in, and then the board could not be sent on.
    boardFragment(board);
    return board;
  } catch {
    return null;
  }
}

/** Digits of every script count, because phones in many countries type their own. */
const plainDigits = (text: string) =>
  text.replace(/\p{Nd}/gu, (digit) => {
    // Every set of decimal digits is ten characters in a row, and 0 is a multiple of 10 from its start.
    let zero = digit.codePointAt(0)!;
    while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1)) && digit.codePointAt(0)! - zero < 9) zero--;
    return String(digit.codePointAt(0)! - zero);
  });

export const jumpsText = (jumps: readonly Jump[]): string =>
  jumps.map(([from, to]) => `${from}-${to}`).join(', ');

export class BoardError extends Error {
  readonly reason: 'jumps' | 'stuck' | 'notes' | 'length' | 'square' | 'long';
  readonly at: string;
  constructor(reason: BoardError['reason'], at = '') {
    super(at ? `${reason}: ${at}` : reason);
    this.reason = reason;
    this.at = at;
  }
}

/** "4-25, 27-5": a ladder from 4 up to 25, and a snake from 27 down to 5. */
export function readJumps(size: Size, text: string): Jump[] {
  const parts = plainDigits(text)
    .split(/[\n,;،、，؛]+/u)
    .map((part) => part.trim())
    .filter(Boolean);
  const jumps = parts.map((part): Jump => {
    const match = /^(\d{1,3})\s*[-–—−>→]+\s*(\d{1,3})$/u.exec(part);
    if (!match) throw new BoardError('jumps', part);
    return [Number(match[1]), Number(match[2])];
  });
  const problem = problemWith(size, jumps);
  if (problem) throw new BoardError(problem.reason, problem.at);
  return jumps;
}

/** A number and a colon choose the square. "12:30" is a time of day and stays in the question. */
const PLACED = /^(\p{Nd}{1,3})\s*[:：](?!\p{Nd}{2}(?!\p{Nd}))\s*(.+)$/u;

/** Takes the squares away from questions that no longer fit there, for other ladders and snakes. */
export function loosenNotes(size: Size, jumps: readonly Jump[], text: string): string {
  return text
    .split('\n')
    .map((line) => {
      const match = PLACED.exec(line.trim());
      return match && !canHoldNote(size, jumps, Number(plainDigits(match[1]))) ? match[2] : line;
    })
    .join('\n');
}

/**
 * One question on each line. "12: text" chooses the square, and "text | answer" adds an answer. The
 * others are spread over the free squares, always in the same way for one seed.
 */
export function readNotes(size: Size, jumps: readonly Jump[], text: string, seed: number): Note[] {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length > MAX_NOTES) throw new BoardError('notes');
  const read = lines.map((line) => {
    const match = PLACED.exec(line);
    const [question, ...rest] = (match?.[2] ?? line).split(/[|｜]/u);
    const note = { text: question.trim(), answer: rest.join('|').trim() };
    if (!note.text || note.text.length > MAX_NOTE || note.answer.length > MAX_ANSWER) {
      throw new BoardError('length', line);
    }
    return {
      ...note,
      line,
      square: match ? Number(plainDigits(match[1])) : 0,
      isPlaced: Boolean(match),
    };
  });
  const taken = new Set<number>();
  for (const { square, isPlaced, line } of read) {
    if (!isPlaced) continue;
    if (!canHoldNote(size, jumps, square) || taken.has(square)) throw new BoardError('square', line);
    taken.add(square);
  }
  const free = Array.from({ length: squaresOf(size) }, (_, index) => index + 1).filter(
    // Nobody lands on square 1 except with the first throw, and the last one ends the game.
    (square) => square > 1 && canHoldNote(size, jumps, square) && !taken.has(square),
  );
  const loose = read.filter(({ isPlaced }) => !isPlaced);
  if (loose.length > free.length) throw new BoardError('notes');
  const random = createRandom(seed);
  // One square from each equal stretch of the board, so that no part is without questions.
  const spread = loose.map((_, index) => {
    const from = Math.floor((index * free.length) / loose.length);
    const to = Math.floor(((index + 1) * free.length) / loose.length);
    return free[from + Math.floor(random() * (to - from))];
  });
  let next = 0;
  return read
    .map(({ text: question, answer, square, isPlaced }) => ({
      square: isPlaced ? square : spread[next++],
      text: question,
      answer,
    }))
    .sort((a, b) => a.square - b.square);
}

/** The questions as they can be typed again, each with its square. */
export const notesText = (notes: readonly Note[]): string =>
  notes
    .map(({ square, text, answer }) => `${square}: ${text}${answer ? ` | ${answer}` : ''}`)
    .join('\n');

export type Draft = { title: string; size: Size; jumps: string; notes: string };

export function createOwn({ title, size, jumps: jumpText, notes }: Draft, seed: number): Board {
  const jumps = readJumps(size, jumpText);
  const board = { size, jumps, title: title.trim(), notes: readNotes(size, jumps, notes, seed) };
  try {
    boardFragment(board);
  } catch {
    throw new BoardError('long');
  }
  return board;
}

/** Ready questions that need no language: products up to 10 × 10, or sums up to 100. */
export function numberNotes(kind: 'times' | 'sums', count: number, seed: number): string {
  const random = createRandom(seed);
  const draw = (from: number, to: number) => from + Math.floor(random() * (to - from + 1));
  const lines = new Set<string>();
  while (lines.size < count) {
    if (kind === 'times') {
      const [a, b] = [draw(2, 10), draw(2, 10)];
      lines.add(`${a} × ${b} = ? | ${a * b}`);
    } else {
      const [a, b] = [draw(5, 60), draw(3, 39)];
      lines.add(`${a} + ${b} = ? | ${a + b}`);
    }
  }
  return [...lines].join('\n');
}
