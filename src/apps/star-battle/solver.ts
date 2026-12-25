import type { Board } from './rules.ts';

/** Any row, column or area: its cells, and how many stars it still needs. */
export type Unit = readonly number[];
/** What is known of each cell. */
export const OPEN = 0;
export const OUT = 1;
export const STAR = 2;
export type Known = readonly number[];

export type Step = {
  /**
   * only: without a star here, a row, column or area has too little room for its stars. room: a star here would
   * leave too little room there. group: some rows or columns and some areas share all their stars.
   */
  reason: 'only' | 'room' | 'group';
  /** The cells that the reason is about. */
  cells: readonly number[];
  /** The cells that are settled now, with a star or without one. */
  adds: readonly number[];
  isStar: boolean;
  /** How many rows or columns a group has, else 0. */
  lines: number;
};

/** More lines at once than this are too much to see. */
const MAX_LINES = 3;
/** Five cells always have two that do not touch: at most a square of four touch each other. */
const ALWAYS_TWO = 5;

export const isTouching = (size: number, one: number, two: number): boolean =>
  one !== two &&
  Math.abs(Math.floor(one / size) - Math.floor(two / size)) <= 1 &&
  Math.abs((one % size) - (two % size)) <= 1;

/** Each row, then each column, then each area. */
export function unitsOf({ size, areas }: Pick<Board, 'size' | 'areas'>): readonly Unit[] {
  const units = Array.from({ length: size * 3 }, (): number[] => []);
  areas.forEach((area, cell) => {
    units[Math.floor(cell / size)].push(cell);
    units[size + (cell % size)].push(cell);
    units[size * 2 + area].push(cell);
  });
  return units;
}

type Seen = {
  board: Board;
  known: Known;
  /** For each unit, the stars that are still missing and the open cells. */
  needs: readonly number[];
  opens: readonly Unit[];
};

/** Two open cells that cannot both hold a star. */
function isEither({ board: { size, areas }, needs }: Seen, one: number, two: number): boolean {
  if (one === two) return false;
  const column = one % size;
  const row = (one - column) / size;
  const otherColumn = two % size;
  const otherRow = (two - otherColumn) / size;
  if (row === otherRow && needs[row] === 1) return true;
  if (column === otherColumn && needs[size + column] === 1) return true;
  if (areas[one] === areas[two] && needs[size * 2 + areas[one]] === 1) return true;
  return Math.abs(row - otherRow) <= 1 && Math.abs(column - otherColumn) <= 1;
}

function look(board: Board, units: readonly Unit[], known: Known): Seen {
  const needs = units.map(
    (cells) => board.stars - cells.reduce((sum, cell) => sum + (known[cell] === STAR ? 1 : 0), 0),
  );
  const opens = units.map((cells) => cells.filter((cell) => known[cell] === OPEN));
  return { board, known, needs, opens };
}

/** Whether this many stars, at most two, fit on these cells without touching. */
function hasRoom(size: number, cells: Unit, need: number): boolean {
  if (cells.length < need) return false;
  if (need < 2 || cells.length >= ALWAYS_TWO) return true;
  return cells.some((one, at) => cells.some((two, other) => other > at && !isTouching(size, one, two)));
}

const bySize = (one: Step, two: Step) => one.cells.length - two.cells.length;

/** Rows, columns and areas where some stars can only go to one place. */
function onlySteps({ board, needs, opens }: Seen): Step[] {
  return opens.flatMap((cells, unit): Step[] => {
    const need = needs[unit];
    if (!need || (need === 1 && cells.length > 1)) return [];
    const adds = cells.filter(
      (cell) =>
        !hasRoom(
          board.size,
          cells.filter((other) => other !== cell),
          need,
        ),
    );
    return adds.length ? [{ reason: 'only', cells, adds, isStar: true, lines: 0 }] : [];
  });
}

/** Whether a star on this cell leaves the unit too little room for its own stars. */
function isInTheWay(seen: Seen, cell: number, cells: Unit, need: number): boolean {
  // Plain loops: the generator comes here millions of times.
  const left: number[] = [];
  let isInside = false;
  for (const other of cells) {
    if (other === cell) {
      if (need === 1) return false;
      isInside = true;
    } else if (!isEither(seen, cell, other)) {
      if (need === 1) return false;
      left.push(other);
      if (left.length >= ALWAYS_TWO) return false;
    }
  }
  return need === 1 || !hasRoom(seen.board.size, left, isInside ? need - 1 : need);
}

/** Cells where a star would leave a row, column or area without room for its own stars. */
function roomSteps(seen: Seen, all: Unit): Step[] {
  return seen.opens.flatMap((cells, unit): Step[] => {
    const need = seen.needs[unit];
    if (!need) return [];
    const adds = all.filter((cell) => isInTheWay(seen, cell, cells, need));
    return adds.length ? [{ reason: 'room', cells, adds, isStar: false, lines: 0 }] : [];
  });
}

const subsets = new Map<string, readonly number[]>();
/** Every choice of this many of the first `count` things, one bit for each. */
function choicesOf(count: number, many: number): readonly number[] {
  const key = `${count}/${many}`;
  const known = subsets.get(key);
  if (known) return known;
  const bits = (mask: number): number => (mask ? 1 + bits(mask & (mask - 1)) : 0);
  const made = Array.from({ length: 1 << count }, (_, mask) => mask).filter(
    (mask) => bits(mask) === many,
  );
  subsets.set(key, made);
  return made;
}

/**
 * Some rows (or columns) and some areas that need equally many stars, where all open cells of the
 * ones lie in the others: the shared cells hold all these stars, and the others hold none. The
 * fewest rows or columns come first.
 */
function groupStep({ board: { size, areas }, needs, opens }: Seen, maxLines: number): Step | null {
  const sides = [0, size].flatMap((start) => {
    const lineOf = (cell: number) => (start ? cell % size : Math.floor(cell / size));
    return [
      { inner: size * 2, outer: start, outerOf: lineOf },
      { inner: start, outer: size * 2, outerOf: (cell: number) => areas[cell] },
    ].map((side) => ({
      ...side,
      // For each inner unit, the outer ones where it still has open cells.
      masks: Array.from({ length: size }, (_, at) =>
        opens[side.inner + at].reduce((mask, cell) => mask | (1 << side.outerOf(cell)), 0),
      ),
    }));
  });
  for (let lines = 1; lines <= maxLines; lines++) {
    for (const { inner, outer, masks } of sides) {
      for (const choice of choicesOf(size, lines)) {
        let spare = 0;
        for (let at = 0; at < size; at++) {
          if (masks[at] && !(masks[at] & ~choice)) spare += needs[inner + at];
          if (choice & (1 << at)) spare -= needs[outer + at];
        }
        if (spare < 0) continue;
        const cells = masks.flatMap((mask, at) => (mask && !(mask & ~choice) ? opens[inner + at] : []));
        if (!cells.length) continue;
        const isHeld = new Set(cells);
        const adds = opens
          .slice(outer, outer + size)
          .flatMap((own, at) => (choice & (1 << at) ? own.filter((cell) => !isHeld.has(cell)) : []));
        if (adds.length) return { reason: 'group', cells, adds, isStar: false, lines };
      }
    }
  }
  return null;
}

/** Put a star down and rule out what it rules out: what touches it and what is complete. */
export function settle(board: Board, units: readonly Unit[], known: Known): Known {
  const { size, stars } = board;
  const after = [...known];
  known.forEach((state, cell) => {
    if (state !== STAR) return;
    const row = Math.floor(cell / size);
    const column = cell % size;
    for (let y = Math.max(0, row - 1); y <= Math.min(size - 1, row + 1); y++) {
      for (let x = Math.max(0, column - 1); x <= Math.min(size - 1, column + 1); x++) {
        if (after[y * size + x] === OPEN) after[y * size + x] = OUT;
      }
    }
  });
  for (const cells of units) {
    let count = 0;
    for (const cell of cells) if (known[cell] === STAR) count++;
    if (count >= stars) for (const cell of cells) if (after[cell] === OPEN) after[cell] = OUT;
  }
  return after;
}

/** The simplest next deduction from a correct state, or null when only a guess would help. */
export function nextStep(
  board: Board,
  units: readonly Unit[],
  before: Known,
  maxLines = MAX_LINES,
): Step | null {
  const known = settle(board, units, before);
  const seen = look(board, units, known);
  const only = onlySteps(seen).toSorted(bySize)[0];
  if (only) return only;
  const all = known.flatMap((state, cell) => (state === OPEN ? [cell] : []));
  const room = roomSteps(seen, all).toSorted(bySize)[0];
  if (room) return room;
  return groupStep(seen, maxLines);
}

/** Go as far as thinking leads. Every step is certain, so a finished board has one solution. */
export function solve(
  board: Board,
  maxLines = MAX_LINES,
): { known: Known; left: number; groups: number } {
  const units = unitsOf(board);
  let known: Known = new Array<number>(board.areas.length).fill(OPEN);
  let groups = 0;
  for (;;) {
    known = settle(board, units, known);
    const seen = look(board, units, known);
    const all = known.flatMap((state, cell) => (state === OPEN ? [cell] : []));
    if (!all.length) return { known, left: 0, groups };
    // All steps of the easy kinds at once, because the generator does this thousands of times.
    let steps = onlySteps(seen);
    if (!steps.length) steps = roomSteps(seen, all);
    if (!steps.length) {
      const group = groupStep(seen, maxLines);
      if (group) steps = [group];
      if (group && group.lines > 1) groups++;
    }
    if (!steps.length) return { known, left: all.length, groups };
    const after = [...known];
    for (const { adds, isStar } of steps) for (const cell of adds) after[cell] = isStar ? STAR : OUT;
    known = after;
  }
}
