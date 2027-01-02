/**
 * The score sheet for a game played with real tiles: one row for each station, one column for each
 * player, and the lowest total wins.
 */
import { plainDigits } from '../../lib/game/plain-digits.ts';
import { lowest, sets, type SetSize } from './rules.ts';

export const SHEET_KEY = 'lumi.webgames.mexican-train.sheet.v1';
export const MIN_NAMES = 2;
export const MAX_NAMES = 8;
export const MAX_NAME = 24;
export const MAX_PIPS = 999;

export type Sheet = {
  set: SetSize;
  names: readonly string[];
  /**
   * `pips[12 - station][player]`, for every station of the larger set, so that choosing the smaller
   * one by mistake loses nothing. Null is not written yet.
   */
  pips: readonly (readonly (number | null)[])[];
};

const LARGEST = 12;
const rowOf = (station: number) => LARGEST - station;

/** The double that starts each row of this set, highest first. */
export const stationsOf = (set: SetSize) => Array.from({ length: set + 1 }, (_, row) => set - row);

/** The rows of the chosen set. The rows of larger stations are kept but not shown or added up. */
export const rowsOf = ({ set, pips }: Sheet) => pips.slice(rowOf(set));
export const cellOf = (sheet: Sheet, station: number, player: number) =>
  sheet.pips[rowOf(station)]?.[player] ?? null;

const blankRow = (players: number) => Array<number | null>(players).fill(null);

export const emptySheet = (set: SetSize = 12, players = 4): Sheet => ({
  set,
  names: Array<string>(players).fill(''),
  pips: stationsOf(LARGEST).map(() => blankRow(players)),
});

export const withSet = (sheet: Sheet, set: SetSize): Sheet => ({ ...sheet, set });

export function withName(sheet: Sheet, player: number, name: string): Sheet {
  return {
    ...sheet,
    names: sheet.names.map((old, at) => (at === player ? name.slice(0, MAX_NAME) : old)),
  };
}

/** Text from a number field: digits of any script, and nothing for an empty one. */
export function withPips(sheet: Sheet, station: number, player: number, text: string): Sheet {
  const row = rowOf(station);
  const digits = plainDigits(text).replace(/\D/g, '').slice(0, 3);
  const value = digits === '' ? null : Math.min(Number(digits), MAX_PIPS);
  return {
    ...sheet,
    pips: sheet.pips.map((cells, at) =>
      at === row ? cells.map((old, column) => (column === player ? value : old)) : cells,
    ),
  };
}

export function withPlayer(sheet: Sheet): Sheet {
  if (sheet.names.length >= MAX_NAMES) return sheet;
  return { ...sheet, names: [...sheet.names, ''], pips: sheet.pips.map((cells) => [...cells, null]) };
}

export function withoutPlayer(sheet: Sheet): Sheet {
  if (sheet.names.length <= MIN_NAMES) return sheet;
  return {
    ...sheet,
    names: sheet.names.slice(0, -1),
    pips: sheet.pips.map((cells) => cells.slice(0, -1)),
  };
}

export const sheetTotals = (sheet: Sheet): number[] =>
  sheet.names.map((_, player) => rowsOf(sheet).reduce((sum, cells) => sum + (cells[player] ?? 0), 0));

/** Whether taking away the last player would lose something written. */
export const lastHasWriting = ({ names, pips }: Sheet) =>
  !!names.at(-1) || pips.some((cells) => cells.at(-1) !== null);

/** Who is ahead, once at least one row is full and none is half written. */
export function leaders(sheet: Sheet): number[] | null {
  const written = rowsOf(sheet).filter((cells) => cells.some((cell) => cell !== null));
  if (!written.length || written.some((cells) => cells.some((cell) => cell === null))) return null;
  return lowest(sheetTotals(sheet));
}

export const isBlank = (sheet: Sheet) =>
  sheet.names.every((name) => !name) &&
  sheet.pips.every((cells) => cells.every((cell) => cell === null));

const isCell = (value: unknown) =>
  value === null || (Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_PIPS);

/** Read untrusted storage. Anything damaged gives a clean sheet. */
export function parseSheet(saved: string | null): Sheet {
  try {
    const value = JSON.parse(saved ?? 'null') as Partial<Sheet> | null;
    const { set, names, pips } = value ?? {};
    if (
      sets.includes(set as SetSize) &&
      Array.isArray(names) &&
      names.length >= MIN_NAMES &&
      names.length <= MAX_NAMES &&
      names.every((name) => typeof name === 'string' && name.length <= MAX_NAME) &&
      Array.isArray(pips) &&
      pips.length === LARGEST + 1 &&
      pips.every((cells) => Array.isArray(cells) && cells.length === names.length && cells.every(isCell))
    ) {
      return { set: set as SetSize, names, pips };
    }
  } catch {
    // Damaged storage is treated as empty.
  }
  return emptySheet();
}
