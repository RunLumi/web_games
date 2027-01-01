import { bitOf, EVERY_DIGIT } from './digit-sets.ts';

/** What a player has written: a digit for each cell, 0 while it is empty, and notes as a set of digits. */
export type Marks = { digits: readonly number[]; notes: readonly number[] };

export const emptyMarks = (count: number): Marks => {
  const none = Array.from({ length: count }, () => 0);
  return { digits: none, notes: none };
};

/** One digit for each cell, and after a dot two signs for the notes of each cell, if there are any. */
export function packMarks({ digits, notes }: Marks): string {
  const written = digits.join('');
  if (!notes.some(Boolean)) return written;
  return `${written}.${notes.map((note) => note.toString(36).padStart(2, '0')).join('')}`;
}

/** The stored marks, or null when they do not fit this many cells or have a digit above `highest`. */
export function unpackMarks(count: number, text: string, highest = 9): Marks | null {
  const [written, small, ...more] = text.split('.');
  if (more.length || written.length !== count || !/^\d*$/.test(written)) return null;
  const digits = [...written].map(Number);
  if (digits.some((digit) => digit > highest)) return null;
  if (small === undefined) return { ...emptyMarks(count), digits };
  if (small.length !== count * 2 || !/^[0-9a-z]*$/.test(small)) return null;
  const notes = digits.map((_, cell) => Number.parseInt(small.slice(cell * 2, cell * 2 + 2), 36));
  return notes.every((note) => note <= EVERY_DIGIT >> (9 - highest)) ? { digits, notes } : null;
}

/**
 * Write a digit, or take it away when it is there already or is 0. The same digit leaves the notes
 * of the cells near it.
 */
export function writeDigit(marks: Marks, cell: number, digit: number, near: ReadonlySet<number>): Marks {
  const old = marks.digits[cell];
  if (!digit && !old) return { ...marks, notes: marks.notes.with(cell, 0) };
  const next = digit === old ? 0 : digit;
  const digits = marks.digits.with(cell, next);
  if (!next) return { ...marks, digits };
  const notes = marks.notes.map((note, other) =>
    other !== cell && near.has(other) ? note & ~bitOf(next) : note,
  );
  return { digits, notes };
}

/** Add a small note to an empty cell, or take it away. */
export const toggleNote = (marks: Marks, cell: number, digit: number): Marks =>
  marks.digits[cell]
    ? marks
    : { ...marks, notes: marks.notes.with(cell, marks.notes[cell] ^ bitOf(digit)) };
