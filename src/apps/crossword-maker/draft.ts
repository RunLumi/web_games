import { MAX_CLUE, MAX_TEXT, MAX_WORDS } from './rules.ts';

export type Row = { word: string; clue: string };
export type Draft = { title: string; rows: readonly Row[] };

const emptyRow: Row = { word: '', clue: '' };
const FIRST_ROWS = 4;
const isEmpty = ({ word, clue }: Row) => !word.trim() && !clue.trim();

/** Always one empty row at the end, until there are as many as a puzzle can have. */
export function withRoom(rows: readonly Row[]): Row[] {
  const filled = rows.slice(0, rows.findLastIndex((row) => !isEmpty(row)) + 1);
  const count = Math.max(FIRST_ROWS, Math.min(Math.max(MAX_WORDS, filled.length), filled.length + 1));
  return Array.from(
    { length: Math.max(count, Math.min(rows.length, MAX_WORDS)) },
    (_, at) => rows[at] ?? emptyRow,
  );
}

export const emptyDraft: Draft = { title: '', rows: withRoom([]) };

/** Words and clues from a list: one pair on each line, with a tab, a colon or a dash between. */
export function readList(text: string): Row[] {
  return text
    .split(/\r?\n/u)
    .filter((line) => line.trim())
    .map((line) => {
      const [, word, clue] = /^([^\t]*)\t+(.*)$/u.exec(line) ??
        /^(.*?)\s*[:：=;]\s*(.*)$/u.exec(line) ??
        /^(.*?)\s+[-–—]\s+(.*)$/u.exec(line) ?? [line, line, ''];
      const tidy = (part: string, most: number) => part.replace(/\s+/gu, ' ').trim().slice(0, most);
      return { word: tidy(word, MAX_TEXT), clue: tidy(clue, MAX_CLUE) };
    });
}

/** Put a pasted list in from this row on. What stood below it stays below it. */
export function pasteInto(rows: readonly Row[], at: number, list: readonly Row[]): Row[] {
  const after = rows.slice(at).filter((row) => !isEmpty(row));
  return withRoom([...rows.slice(0, at), ...list, ...after]);
}
