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

const tidy = (part: string, most: number) => part.replace(/\s+/gu, ' ').trim().slice(0, most);
/** The lines of a list without their numbers, as in "1. dog". */
const linesOf = (text: string) =>
  text
    .split(/\r?\n/u)
    .map((line) => line.replace(/^\s*\d{1,2}[.)]\s+/u, ''))
    .filter((line) => line.trim());

/** Words and clues from a list: one pair on each line, with a tab, a colon, a dash or a comma between. */
export function readList(text: string): Row[] {
  return linesOf(text).map((line) => {
    const [, word, clue] = /^([^\t]*)\t+(.*)$/u.exec(line) ??
      /^(.*?)\s*[:：=;]\s*(.*)$/u.exec(line) ??
      /^(.*?)\s+[-–—]\s+(.*)$/u.exec(line) ??
      /^(.*?)\s*[,،，、]\s*(.*)$/u.exec(line) ?? [line, line, ''];
    return { word: tidy(word, MAX_TEXT), clue: tidy(clue, MAX_CLUE) };
  });
}

/** Put a pasted list in from this row on. What stood below it stays below it. */
export function pasteInto(rows: readonly Row[], at: number, list: readonly Row[]): Row[] {
  const after = rows.slice(at).filter((row) => !isEmpty(row));
  return withRoom([...rows.slice(0, at), ...list, ...after]);
}

/** A list of clues alone goes down the clue fields from this row on, beside the words that are there. */
export function pasteClues(rows: readonly Row[], at: number, text: string): Row[] {
  const clues = linesOf(text).map((line) => tidy(line, MAX_CLUE));
  return withRoom(
    Array.from({ length: Math.max(rows.length, at + clues.length) }, (_, index) => {
      const row = rows[index] ?? emptyRow;
      return { ...row, clue: clues[index - at] ?? row.clue };
    }),
  );
}

/** The form lasts as long as the browser tab, so a reload does not lose twenty words. */
const DRAFT_KEY = 'lumi.webgames.crossword-maker.draft.v1';
export function keepDraft(draft: Draft): void {
  try {
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // The form then lasts only as long as this page.
  }
}
export function readDraft(text: string | null): Draft {
  try {
    const { title, rows } = JSON.parse(text ?? 'null') as Draft;
    if (typeof title !== 'string' || !Array.isArray(rows)) return emptyDraft;
    const isRow = (row: Row) => typeof row?.word === 'string' && typeof row.clue === 'string';
    return rows.every(isRow)
      ? { title: title.slice(0, 60), rows: withRoom(rows.slice(0, 200)) }
      : emptyDraft;
  } catch {
    return emptyDraft;
  }
}
export function storedDraft(): Draft {
  try {
    return readDraft(window.sessionStorage.getItem(DRAFT_KEY));
  } catch {
    return emptyDraft;
  }
}
