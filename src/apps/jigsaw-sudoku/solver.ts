import { bitOf, digitOf, digitsIn, isSingle } from '../../lib/game/digit-sets.ts';
import { gridOf, type Grid } from '../../lib/game/sudoku.ts';

/** Two cells that always have the same digit, and the rows or columns and areas that show it. */
export type Twins = { cells: readonly [number, number]; because: readonly number[] };
export type Net = Grid & {
  /** The area of each cell. */
  areas: readonly number[];
  twins: readonly Twins[];
};
/** One digit for each cell, 0 while it is empty. */
export type Digits = readonly number[];
export type Reason = 'last' | 'only' | 'place' | 'twin' | 'taken' | 'kept';
/** The next certain digit, and the cells that show why it is certain. */
export type Step = {
  reason: Reason;
  cell: number;
  digit: number;
  because: readonly number[];
  /** The cells that keep digits for themselves, with these digits as a set. */
  keeps?: ReadonlyMap<number, number>;
  /** The cell that has the same digit. */
  twin?: number;
};

/**
 * As many rows side by side as areas have the same digits. When only one cell of each is not in the
 * other, these two cells have the same digit. The same goes for columns.
 */
function twinsOf({ size, houses }: Grid, areas: readonly number[]): Twins[] {
  const found = new Map<string, Twins>();
  for (const first of [0, size]) {
    for (let from = 0; from < size; from++) {
      for (let count = 1; from + count <= size && count < size; count++) {
        const band = houses.slice(first + from, first + from + count).flat();
        const shares = Array.from({ length: size }, () => 0);
        for (const cell of band) shares[areas[cell]]++;
        const fullest = [...shares.keys()]
          .toSorted((one, two) => shares[two] - shares[one])
          .slice(0, count);
        if (fullest.reduce((all, area) => all + shares[area], 0) !== count * size - 1) continue;
        const own = fullest.flatMap((area) => houses[2 * size + area]);
        const inner = band.find((cell) => !own.includes(cell))!;
        const outer = own.find((cell) => !band.includes(cell))!;
        const cells = [Math.min(inner, outer), Math.max(inner, outer)] as const;
        // The smallest group of rows or columns is the easiest to check.
        const known = found.get(cells.join());
        if (known && known.because.length <= band.length + 1) continue;
        found.set(cells.join(), { cells, because: [...band, outer] });
      }
    }
  }
  return [...found.values()];
}

export function netOf(size: number, areas: readonly number[]): Net {
  const grid = gridOf(size, areas);
  return { ...grid, areas, twins: twinsOf(grid, areas) };
}

/** For each cell, the digits that its row, column and area allow. A filled cell has none. */
export function candidatesOf({ size, houses, housesOf }: Grid, digits: Digits): number[] {
  const used = houses.map((cells) =>
    cells.reduce((all, cell) => (digits[cell] ? all | bitOf(digits[cell]) : all), 0),
  );
  const every = (1 << size) - 1;
  return digits.map((digit, cell) => {
    if (digit) return 0;
    const [row, column, area] = housesOf[cell];
    return every & ~(used[row] | used[column] | used[area]);
  });
}

/** Only one digit fits this cell. */
function onlySteps({ houses, housesOf }: Grid, digits: Digits, candidates: readonly number[]): Step[] {
  return candidates.flatMap((mask, cell): Step[] => {
    if (!isSingle(mask)) return [];
    const mine = housesOf[cell].map((house) => houses[house]);
    const full = mine.find((cells) => cells.every((other) => other === cell || digits[other]));
    const because = full ?? [...new Set(mine.flat())];
    return [{ reason: full ? 'last' : 'only', cell, digit: digitOf(mask), because }];
  });
}

/** Each digit that only one cell of a row, column or area can have. */
function placesIn(cells: readonly number[], candidates: readonly number[]) {
  let [once, more] = [0, 0];
  for (const cell of cells) {
    more |= once & candidates[cell];
    once |= candidates[cell];
  }
  return digitsIn(once & ~more).map((digit) => ({
    digit,
    cell: cells.find((cell) => candidates[cell] & bitOf(digit))!,
  }));
}

/** Everything that is certain now for the easiest reason that looks at one cell or house. */
function easySteps(net: Net, digits: Digits, candidates: readonly number[]): Step[] {
  const only = onlySteps(net, digits, candidates);
  const last = only.filter(({ reason }) => reason === 'last');
  if (last.length) return last;
  const place = net.houses.flatMap((because) =>
    placesIn(because, candidates).map((found) => ({ reason: 'place', ...found, because }) as const),
  );
  // People see where a digit fits sooner than that a cell has only one digit left.
  return place.length ? place : only;
}

const twinSteps = ({ twins }: Net, digits: Digits): Step[] =>
  twins.flatMap(({ cells: [one, two], because }): Step[] => {
    if (!digits[one] === !digits[two]) return [];
    const [twin, cell] = digits[one] ? [one, two] : [two, one];
    return [{ reason: 'twin', cell, digit: digits[twin], because, twin }];
  });

/** Some cells that need these digits for themselves, and the cells that therefore cannot have them. */
type Keeper = { cells: readonly number[]; digits: number; losers: readonly number[] };

function keepersOf({ houses, housesOf }: Net, candidates: readonly number[]): Keeper[] {
  return houses.flatMap((house, index): Keeper[] => {
    const found: Keeper[] = [];
    const open = house.filter((cell) => candidates[cell]);
    const all = open.reduce((mask, cell) => mask | candidates[cell], 0);
    for (let left = all; left; left &= left - 1) {
      const bit = left & -left;
      const cells = open.filter((cell) => candidates[cell] & bit);
      // All places for a digit in one house are in another one too.
      for (const other of housesOf[cells[0]]) {
        if (other === index || !cells.every((cell) => housesOf[cell].includes(other))) continue;
        const losers = houses[other].filter((cell) => candidates[cell] & bit && !cells.includes(cell));
        if (losers.length) found.push({ cells, digits: bit, losers });
      }
    }
    // Two cells of a house with the same two digits.
    for (const [at, one] of open.entries()) {
      const digits = candidates[one];
      if (isSingle(digits) || !isSingle(digits & (digits - 1))) continue;
      const two = open.slice(at + 1).find((cell) => candidates[cell] === digits);
      if (two === undefined) continue;
      const losers = open.filter((cell) => cell !== one && cell !== two && candidates[cell] & digits);
      if (losers.length) found.push({ cells: [one, two], digits, losers });
    }
    return found;
  });
}

/** A hint stays readable with as few keepers as possible: take the one that explains most first. */
function fewestKeepers(keepers: readonly Keeper[], lost: ReadonlyMap<number, number>): Keeper[] {
  const open = new Map(lost);
  const chosen: Keeper[] = [];
  const worth = ({ digits, losers }: Keeper) =>
    losers.reduce((sum, cell) => sum + digitsIn((open.get(cell) ?? 0) & digits).length, 0);
  while ([...open.values()].some(Boolean)) {
    const best = keepers.reduce((one, two) => (worth(two) > worth(one) ? two : one));
    chosen.push(best);
    for (const cell of best.losers) if (open.has(cell)) open.set(cell, open.get(cell)! & ~best.digits);
  }
  return chosen;
}

/** What is certain once every keeper has its digits. */
function keeperSteps(net: Net, candidates: readonly number[]) {
  const keepers = keepersOf(net, candidates);
  const left = [...candidates];
  for (const { digits, losers } of keepers) for (const cell of losers) left[cell] &= ~digits;
  const taken = left.flatMap((mask, cell) =>
    isSingle(mask)
      ? [{ reason: 'taken' as const, cell, digit: digitOf(mask), house: net.housesOf[cell] }]
      : [],
  );
  const kept = net.houses.flatMap((_, house) =>
    placesIn(net.houses[house], left).map((found) => ({
      reason: 'kept' as const,
      ...found,
      house: [house],
    })),
  );
  return { keepers, left, steps: [...taken, ...kept] };
}

/** Say why one of these steps is true: which cells keep which digits. */
function explain(net: Net, candidates: readonly number[]): Step[] {
  const { keepers, left, steps } = keeperSteps(net, candidates);
  return steps
    .map(({ reason, cell, digit, house }) => {
      const cells = [...new Set(house.flatMap((one) => net.houses[one]))];
      const lost = new Map(
        reason === 'taken'
          ? [[cell, candidates[cell] & ~left[cell]]]
          : cells.map((one) => [one, one === cell ? 0 : candidates[one] & bitOf(digit)]),
      );
      // Better without the cell itself: that it needs the digit and gets it is harder to follow.
      const others = keepers.filter((keeper) => !keeper.cells.includes(cell));
      const isEnough = [...lost].every(
        ([one, digits]) =>
          !others.reduce(
            (mask, keeper) => (keeper.losers.includes(one) ? mask & ~keeper.digits : mask),
            digits,
          ),
      );
      const chosen = fewestKeepers(isEnough ? others : keepers, lost);
      const keeps = new Map<number, number>();
      for (const { cells: own, digits } of chosen) {
        for (const one of own) keeps.set(one, (keeps.get(one) ?? 0) | digits);
      }
      return { step: { reason, cell, digit, because: cells, keeps }, count: chosen.length };
    })
    .toSorted(
      (one, two) =>
        Number(one.step.keeps.has(one.step.cell)) - Number(two.step.keeps.has(two.step.cell)) ||
        one.count - two.count ||
        one.step.keeps.size - two.step.keeps.size,
    )
    .map(({ step }) => step);
}

/** The next certain digit, the easiest reason first, or null when a player would have to guess. */
export function nextStep(net: Net, digits: Digits): Step | null {
  const candidates = candidatesOf(net, digits);
  return (
    easySteps(net, digits, candidates)[0] ??
    twinSteps(net, digits)[0] ??
    explain(net, candidates)[0] ??
    null
  );
}

export type Solved = {
  digits: Digits;
  /** How often the board had nothing easier than a comparison of several groups. */
  hardSteps: number;
};

/** Go on from these digits while each step is certain, or until the `goal` cells have theirs. */
export function solve(
  net: Net,
  from: Digits,
  isHard: boolean,
  goal: readonly number[] = [...from.keys()],
): Solved {
  const digits = [...from];
  let count = 0;
  for (;;) {
    if (goal.every((cell) => digits[cell])) return { digits, hardSteps: count };
    const candidates = candidatesOf(net, digits);
    let steps: readonly { cell: number; digit: number }[] = easySteps(net, digits, candidates);
    if (!steps.length && isHard) {
      steps = twinSteps(net, digits);
      if (!steps.length) ({ steps } = keeperSteps(net, candidates));
      if (steps.length) count++;
    }
    if (!steps.length) return { digits, hardSteps: count };
    // All cells that are certain now are filled together, which is much faster than one by one.
    for (const { cell, digit } of steps) digits[cell] = digit;
  }
}
