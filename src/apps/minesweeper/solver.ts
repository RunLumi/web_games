/** What the player can see on a square: 0 to 8 when it is open, else one of the two below. */
export const CLOSED = -1;
export const FLAG = -2;
export type Seen = readonly number[];

/** The size of a field and the number of mines, which every player is told. */
export type Field = { rows: number; columns: number; mines: number };

/** 1: one number at a time. 2: also two numbers compared. 3: also every way the mines can lie. */
export type Reach = 1 | 2 | 3;
export type Reason = 'full' | 'need' | 'pair' | 'try' | 'count';
export type Step = {
  reason: Reason;
  /** Whether the squares are free of mines or all hold one. */
  isSafe: boolean;
  cells: readonly number[];
  /** The open numbers it follows from. */
  because: readonly number[];
};

const around = new Map<string, readonly (readonly number[])[]>();

/** The up to eight neighbours of every square. */
export function neighbours({ rows, columns }: Field): readonly (readonly number[])[] {
  const key = `${rows}x${columns}`;
  const known = around.get(key);
  if (known) return known;
  const made = Array.from({ length: rows * columns }, (_, cell) => {
    const [row, column] = [Math.floor(cell / columns), cell % columns];
    const near: number[] = [];
    for (let r = Math.max(0, row - 1); r <= Math.min(rows - 1, row + 1); r++)
      for (let c = Math.max(0, column - 1); c <= Math.min(columns - 1, column + 1); c++)
        if (r !== row || c !== column) near.push(r * columns + c);
    return near;
  });
  around.set(key, made);
  return made;
}

type Clue = { at: number; closed: readonly number[]; need: number };

/** Every open number that still has closed squares, with the mines not yet flagged. */
function cluesOf(field: Field, seen: Seen): Clue[] {
  const near = neighbours(field);
  return seen.flatMap((value, at) => {
    if (value < 0) return [];
    const closed = near[at].filter((cell) => seen[cell] === CLOSED);
    const flags = near[at].filter((cell) => seen[cell] === FLAG).length;
    return closed.length ? [{ at, closed, need: value - flags }] : [];
  });
}

function* singleSteps(field: Field, seen: Seen, clues: readonly Clue[]): Generator<Step> {
  for (const { at, closed, need } of clues)
    if (need === 0) yield { reason: 'full', isSafe: true, cells: closed, because: [at] };
  for (const { at, closed, need } of clues)
    if (need === closed.length) yield { reason: 'need', isSafe: false, cells: closed, because: [at] };
  const closed = seen.flatMap((value, cell) => (value === CLOSED ? [cell] : []));
  const left = field.mines - seen.filter((value) => value === FLAG).length;
  if (closed.length && (left === 0 || left === closed.length))
    yield { reason: 'count', isSafe: left === 0, cells: closed, because: [] };
}

/** Two numbers that share squares: when one needs a mine on each square only it has, all is settled. */
function* pairSteps(clues: readonly Clue[]): Generator<Step> {
  const byCell = new Map<number, Clue[]>();
  for (const clue of clues)
    for (const cell of clue.closed) byCell.set(cell, [...(byCell.get(cell) ?? []), clue]);
  for (const one of clues) {
    const others = new Set(one.closed.flatMap((cell) => byCell.get(cell) ?? []));
    for (const other of others) {
      if (other === one) continue;
      const mine = one.closed.filter((cell) => !other.closed.includes(cell));
      if (one.need - other.need !== mine.length) continue;
      const safe = other.closed.filter((cell) => !one.closed.includes(cell));
      const because = [one.at, other.at];
      if (safe.length) yield { reason: 'pair', isSafe: true, cells: safe, because };
      if (mine.length) yield { reason: 'pair', isSafe: false, cells: mine, because };
    }
  }
}

/** Squares that touch exactly the same numbers are alike, so they are counted together. */
type Group = { cells: number[]; clues: number[] };
/** For one number of mines in an area: the fewest and the most mines each group can hold. */
type Range = { low: number[]; high: number[] };
type Area = { groups: Group[]; ranges: Map<number, Range> };

/** An area with more ways than this is left alone; that never makes a wrong step. */
const MAX_VISITS = 30_000;

function areasOf(clues: readonly Clue[]): Area[] {
  const touching = new Map<number, number[]>();
  clues.forEach(({ closed }, index) => {
    for (const cell of closed) touching.set(cell, [...(touching.get(cell) ?? []), index]);
  });
  const byKey = new Map<string, Group>();
  for (const [cell, indexes] of touching) {
    const group = byKey.get(indexes.join()) ?? { cells: [], clues: indexes };
    group.cells.push(cell);
    byKey.set(indexes.join(), group);
  }
  const waiting = new Set(byKey.values());
  const areas: Area[] = [];
  for (const first of waiting) {
    waiting.delete(first);
    const groups = [first];
    // The list grows while it is walked, so neighbours stand close together in it.
    for (const group of groups) {
      for (const other of waiting) {
        if (!other.clues.some((clue) => group.clues.includes(clue))) continue;
        waiting.delete(other);
        groups.push(other);
      }
    }
    areas.push({ groups, ranges: rangesOf(groups, clues) });
  }
  return areas;
}

/** Try every way the mines can lie in one area. Empty when there are too many. */
function rangesOf(groups: readonly Group[], clues: readonly Clue[]): Map<number, Range> {
  const ranges = new Map<number, Range>();
  const need = clues.map((clue) => clue.need);
  const room = clues.map((clue) => clue.closed.length);
  const held = groups.map(() => 0);
  let visits = 0;
  const visit = (index: number, total: number) => {
    if (++visits > MAX_VISITS) return;
    if (index === groups.length) {
      const range = ranges.get(total);
      if (!range) ranges.set(total, { low: [...held], high: [...held] });
      else
        held.forEach((count, group) => {
          range.low[group] = Math.min(range.low[group], count);
          range.high[group] = Math.max(range.high[group], count);
        });
      return;
    }
    const { cells, clues: touched } = groups[index];
    for (const clue of touched) room[clue] -= cells.length;
    for (let count = 0; count <= cells.length; count++) {
      const fits = touched.every((clue) => need[clue] >= count && need[clue] - count <= room[clue]);
      if (!fits) continue;
      for (const clue of touched) need[clue] -= count;
      held[index] = count;
      visit(index + 1, total + count);
      for (const clue of touched) need[clue] += count;
    }
    for (const clue of touched) room[clue] += cells.length;
  };
  visit(0, 0);
  if (visits > MAX_VISITS) ranges.clear();
  return ranges;
}

/** What is the same in all ways that are left, as far as they hold a possible number of mines. */
function settled(
  { groups, ranges }: Area,
  clues: readonly Clue[],
  isPossible: (total: number) => boolean,
  reason: Reason,
): Step[] {
  const left = [...ranges].filter(([total]) => isPossible(total)).map(([, range]) => range);
  if (!left.length) return [];
  return groups.flatMap(({ cells, clues: touched }, group): Step[] => {
    const because = touched.map((clue) => clues[clue].at);
    if (left.every(({ high }) => high[group] === 0)) return [{ reason, isSafe: true, cells, because }];
    if (left.every(({ low }) => low[group] === cells.length))
      return [{ reason, isSafe: false, cells, because }];
    return [];
  });
}

function* trySteps(field: Field, seen: Seen, clues: readonly Clue[]): Generator<Step> {
  const areas = areasOf(clues);
  for (const area of areas) yield* settled(area, clues, () => true, 'try');

  // The mines that are left must also fit: in the areas, or on the squares that touch no number.
  if (areas.some(({ ranges }) => !ranges.size)) return;
  const left = field.mines - seen.filter((value) => value === FLAG).length;
  const edge = new Set(clues.flatMap(({ closed }) => closed));
  const rest = seen.flatMap((value, cell) => (value === CLOSED && !edge.has(cell) ? [cell] : []));
  const sumsWithout = (skipped: Area | null) =>
    areas
      .filter((area) => area !== skipped)
      .reduce(
        (sums, { ranges }) =>
          new Set([...sums].flatMap((sum) => [...ranges.keys()].map((total) => sum + total))),
        new Set([0]),
      );
  for (const area of areas) {
    const sums = [...sumsWithout(area)];
    const isPossible = (total: number) =>
      sums.some((sum) => left - total - sum >= 0 && left - total - sum <= rest.length);
    yield* settled(area, clues, isPossible, 'count');
  }
  if (!rest.length) return;
  const spare = [...sumsWithout(null)]
    .map((sum) => left - sum)
    .filter((count) => count >= 0 && count <= rest.length);
  for (const isSafe of [true, false])
    if (spare.length && spare.every((count) => count === (isSafe ? 0 : rest.length)))
      yield { reason: 'count', isSafe, cells: rest, because: [] };
}

/** Everything that follows from what can be seen, the simplest first. Flags are taken as true. */
export function* stepsOf(field: Field, seen: Seen, reach: Reach = 3): Generator<Step> {
  const clues = cluesOf(field, seen);
  yield* singleSteps(field, seen, clues);
  if (reach > 1) yield* pairSteps(clues);
  if (reach > 2) yield* trySteps(field, seen, clues);
}

/** Open a square, and all around it when no mine is near. It changes the list it is given. */
export function spread(field: Field, numbers: readonly number[], seen: number[], from: number) {
  const near = neighbours(field);
  const queue = [from];
  for (const cell of queue) {
    if (seen[cell] !== CLOSED) continue;
    seen[cell] = numbers[cell];
    if (numbers[cell] === 0) queue.push(...near[cell]);
  }
}

/** Walk over the numbers again and again until none of them settles anything alone. */
function sweep(field: Field, numbers: readonly number[], seen: number[]) {
  const near = neighbours(field);
  for (let isChanged = true; isChanged;) {
    isChanged = false;
    for (let at = 0; at < seen.length; at++) {
      if (seen[at] <= 0) continue;
      let [closed, need] = [0, seen[at]];
      for (const cell of near[at]) {
        if (seen[cell] === CLOSED) closed++;
        else if (seen[cell] === FLAG) need--;
      }
      if (!closed || (need !== 0 && need !== closed)) continue;
      isChanged = true;
      for (const cell of near[at]) {
        if (seen[cell] !== CLOSED) continue;
        if (need) seen[cell] = FLAG;
        else spread(field, numbers, seen, cell);
      }
    }
  }
}

/** What a player who thinks this far can find out without a guess, beginning at an open square. */
export function deduce(field: Field, numbers: readonly number[], start: number, reach: Reach): number[] {
  const seen = numbers.map(() => CLOSED);
  spread(field, numbers, seen, start);
  for (;;) {
    sweep(field, numbers, seen);
    let isChanged = false;
    let hard = false;
    for (const { cells, isSafe, reason } of stepsOf(field, seen.slice(), reach)) {
      // The slow steps are used one at a time, since simpler ones may follow from the first.
      hard = reason === 'try' || reason === 'count';
      for (const cell of cells) {
        if (seen[cell] !== CLOSED) continue;
        isChanged = true;
        if (isSafe) spread(field, numbers, seen, cell);
        else seen[cell] = FLAG;
      }
      if (hard && isChanged) break;
    }
    if (!isChanged) return seen;
  }
}
