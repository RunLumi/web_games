/** The canal basin is this many cells wide and high. */
export const SIZE = 6;
const CELLS = SIZE * SIZE;
/** Piece 0 is the red boat. It lies in this row and leaves to the right. */
export const RED = 0;
export const EXIT_ROW = 2;

/**
 * A boat lies along a row or a column and never turns. `line` is that row or column. How far along
 * it the boat lies is its place, which is the only thing that changes.
 */
export type Boat = { isAcross: boolean; length: number; line: number };
/** The first cell of each boat along its line, in the order of the boats. */
export type Places = readonly number[];
/** One move: this boat left this place. */
export type Step = readonly [boat: number, from: number];
/**
 * `trail` holds the latest moves, so that they can be taken back. `earlier` counts those before.
 * Slides of one boat without another in between are one move.
 */
export type Marks = { places: Places; trail: readonly Step[]; earlier: number };
export type Puzzle = {
  kind: number;
  seed: number;
  boats: readonly Boat[];
  start: Places;
  /** The fewest moves that free the red boat. */
  fewest: number;
};

/** More moves than this are still counted but can no longer be taken back. */
export const MAX_TRAIL = 200;
export const MAX_EARLIER = 99_799;

export const cellOf = ({ isAcross, line }: Boat, along: number): number =>
  isAcross ? line * SIZE + along : along * SIZE + line;

/** The cells that a boat covers from this place. */
export const cellsOf = (boat: Boat, place: number): number[] =>
  Array.from({ length: boat.length }, (_, index) => cellOf(boat, place + index));

/** Which boat lies in each cell, or -1. Null when two lie in the same cell or one sticks out. */
export function boatsIn(boats: readonly Boat[], places: Places): Int8Array | null {
  const found = new Int8Array(CELLS).fill(-1);
  for (const [index, boat] of boats.entries()) {
    const place = places[index];
    if (!Number.isInteger(place) || place < 0 || place + boat.length > SIZE) return null;
    for (const cell of cellsOf(boat, place)) {
      if (found[cell] !== -1) return null;
      found[cell] = index;
    }
  }
  return found;
}

const isOut = (boats: readonly Boat[], places: Places): boolean =>
  places[RED] === SIZE - boats[RED].length;

/** The red boat has reached the gate, so it is free. */
export const isSolved = ({ boats }: Pick<Puzzle, 'boats'>, { places }: Pick<Marks, 'places'>) =>
  isOut(boats, places);

/** The first and the last place that this boat can reach now. */
export function reachOf(boats: readonly Boat[], places: Places, index: number): [number, number] {
  const taken = boatsIn(boats, places);
  const boat = boats[index];
  if (!taken || !boat) return [places[index], places[index]];
  let [first, last] = [places[index], places[index]];
  while (first > 0 && taken[cellOf(boat, first - 1)] === -1) first--;
  while (last + boat.length < SIZE && taken[cellOf(boat, last + boat.length)] === -1) last++;
  return [first, last];
}

export const startMarks = ({ start }: Pick<Puzzle, 'start'>): Marks => ({
  places: start,
  trail: [],
  earlier: 0,
});

export const movesOf = ({ trail, earlier }: Pick<Marks, 'trail' | 'earlier'>): number =>
  earlier + trail.length;

/** Slide a boat to this place. The same marks when it cannot get there. */
export function slide(boats: readonly Boat[], marks: Marks, index: number, place: number): Marks {
  const { places, trail, earlier } = marks;
  const from = places[index];
  if (!Number.isInteger(place) || from === undefined || place === from) return marks;
  const [first, last] = reachOf(boats, places, index);
  if (place < first || place > last) return marks;
  const moved = places.map((old, boat) => (boat === index ? place : old));
  const before = trail.at(-1);
  // The same boat again is still one move, and none at all when it is back where it was.
  if (before?.[0] === index) {
    return { places: moved, trail: before[1] === place ? trail.slice(0, -1) : trail, earlier };
  }
  const longer: Step[] = [...trail, [index, from]];
  const isFull = longer.length > MAX_TRAIL;
  return {
    places: moved,
    trail: isFull ? longer.slice(1) : longer,
    earlier: isFull ? Math.min(MAX_EARLIER, earlier + 1) : earlier,
  };
}

/** Take the last move back. It does not count any more. The same marks when there is none. */
export function takeBack(marks: Marks): Marks {
  const last = marks.trail.at(-1);
  if (!last) return marks;
  return {
    ...marks,
    places: marks.places.map((place, boat) => (boat === last[0] ? last[1] : place)),
    trail: marks.trail.slice(0, -1),
  };
}

export type Move = { boat: number; to: number };

/** Places as one number: no boat is shorter than two cells, so a place is at most 4. */
const keyOf = (places: Places): number => places.reduce((sum, place) => sum * 5 + place, 0);

/** Call `visit` with every position that one move makes from here. It may keep the array. */
function eachMove(
  boats: readonly Boat[],
  places: Places,
  visit: (after: number[], boat: number) => void,
) {
  const taken = boatsIn(boats, places)!;
  for (let index = 0; index < boats.length; index++) {
    const boat = boats[index];
    const from = places[index];
    for (let to = from - 1; to >= 0 && taken[cellOf(boat, to)] === -1; to--) {
      const after = [...places];
      after[index] = to;
      visit(after, index);
    }
    for (let to = from + 1; to + boat.length <= SIZE; to++) {
      if (taken[cellOf(boat, to + boat.length - 1)] !== -1) break;
      const after = [...places];
      after[index] = to;
      visit(after, index);
    }
  }
}

/** A shortest way to free the red boat. Empty when it is free, null when there is no way. */
export function shortestWay(boats: readonly Boat[], start: Places): Move[] | null {
  if (!boatsIn(boats, start)) return null;
  if (isOut(boats, start)) return [];
  type Found = { places: Places; before: Found | null; boat: number };
  const seen = new Set([keyOf(start)]);
  const found: Found[] = [{ places: start, before: null, boat: -1 }];
  let end: Found | null = null;
  for (let at = 0; at < found.length && !end; at++) {
    const before = found[at];
    eachMove(boats, before.places, (places, boat) => {
      const key = keyOf(places);
      if (end || seen.has(key)) return;
      seen.add(key);
      const next = { places, before, boat };
      found.push(next);
      if (isOut(boats, places)) end = next;
    });
  }
  if (!end) return null;
  const way: Move[] = [];
  for (let one: Found = end; one.before; one = one.before) {
    way.unshift({ boat: one.boat, to: one.places[one.boat] });
  }
  return way;
}

export type Hint = Move & {
  /** out: the red boat can leave. way: this boat blocks the red one. room: another boat needs it.
   * pass: it must go by before another boat comes between. */
  reason: 'out' | 'way' | 'room' | 'pass';
  /** The boat that gets room, else -1. */
  helps: number;
  /** The fewest moves from here, with this one. */
  left: number;
  /** The marks when the move is made. */
  after: Marks;
};

/** The cells that a boat covers somewhere between two places. */
function swept(boat: Boat, from: number, to: number): number[] {
  const first = Math.min(from, to);
  const last = Math.max(from, to) + boat.length - 1;
  return Array.from({ length: last - first + 1 }, (_, index) => cellOf(boat, first + index));
}

/** The next move of a shortest way from here, and what it is good for. */
export function hintFor({ boats }: Pick<Puzzle, 'boats'>, marks: Marks): Hint | null {
  const { places } = marks;
  const way = shortestWay(boats, places);
  if (!way?.length) return null;
  const [move, ...later] = way;
  const { boat, to } = move;
  const known = { ...move, left: way.length, after: slide(boats, marks, boat, to) };
  if (!later.length) return { ...known, reason: 'out', helps: -1 };
  const now = cellsOf(boats[boat], to);
  const freed = cellsOf(boats[boat], places[boat]).filter((cell) => !now.includes(cell));
  const red = places[RED] + boats[RED].length;
  const isInWay = (cell: number) => Math.floor(cell / SIZE) === EXIT_ROW && cell % SIZE >= red;
  if (boat !== RED && freed.some(isInWay) && !now.some(isInWay)) {
    return { ...known, reason: 'way', helps: RED };
  }
  // Nearly every move of a shortest way leaves cells that another boat needs later.
  const at = [...places];
  at[boat] = to;
  for (const next of later) {
    const cells = swept(boats[next.boat], at[next.boat], next.to);
    if (next.boat !== boat && freed.some((cell) => cells.includes(cell))) {
      return { ...known, reason: 'room', helps: next.boat };
    }
    at[next.boat] = next.to;
  }
  return { ...known, reason: 'pass', helps: -1 };
}
