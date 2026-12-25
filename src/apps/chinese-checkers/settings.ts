import { parseRecord } from '../../lib/game/turn-record.ts';
import { levels, type Level } from '../../lib/game/turns.ts';
import { seatCounts, styles, type SeatCount, type Style } from './layout.ts';

/** What the page remembers about the table. Streaks for two players are kept by the shared code. */
export type Table = { seats: SeatCount; people: number; style: Style; level: Level };

/** Written by the shared code for two players. */
export const DUEL_KEY = 'lumi.webgames.chinese-checkers.v1';
const STORAGE_KEY = 'lumi.webgames.chinese-checkers.table.v1';
export const defaultTable: Table = { seats: 2, people: 1, style: 'standard', level: 'easy' };

/** Read untrusted storage. Anything damaged gives the usual table. */
export function parseTable(saved: string | null): Table {
  try {
    const value = JSON.parse(saved ?? 'null') as Partial<Table> | null;
    if (
      value &&
      seatCounts.includes(value.seats as SeatCount) &&
      styles.includes(value.style as Style) &&
      levels.includes(value.level as Level) &&
      Number.isInteger(value.people) &&
      value.people! >= 1 &&
      value.people! <= value.seats!
    ) {
      const { seats, people, style, level } = value as Table;
      return { seats, people, style, level };
    }
  } catch {
    // Damaged storage is treated as empty.
  }
  return defaultTable;
}

export function loadTable(): Table {
  try {
    return parseTable(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return defaultTable;
  }
}

export function saveTable(table: Table) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(table));
  } catch {
    // The choice then lasts only as long as this page.
  }
}

/**
 * The table with another number of players. The rules and the level come along in both directions,
 * although games for two keep theirs beside the streaks.
 */
export function withSeats(table: Table, seats: SeatCount): Table {
  const people = Math.min(table.people, seats);
  try {
    const duel = parseRecord(window.localStorage.getItem(DUEL_KEY), styles, defaultTable.style);
    if (table.seats === 2) return { seats, people, style: duel.rule, level: duel.level };
    if (seats === 2) {
      const changed = { ...duel, rule: table.style, level: table.level };
      window.localStorage.setItem(DUEL_KEY, JSON.stringify(changed));
    }
  } catch {
    // Without storage each kind of table keeps its own choices.
  }
  return { ...table, seats, people };
}
