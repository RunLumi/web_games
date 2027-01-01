import { bitOf, digitOf, fitsOf, isSingle, setsBySum } from '../../lib/game/digit-sets.ts';

/** Cells inside one dotted line, and what their digits add up to. */
export type Cage = { cells: readonly number[]; sum: number };
export type Grid = {
  /** The number of rows, columns, boxes and digits. */
  size: number;
  /** Every row, then every column, then every box. */
  houses: readonly (readonly number[])[];
  /** For each cell, its row, its column and its box. */
  housesOf: readonly (readonly number[])[];
};
type Rests = readonly (Cage & { because: readonly number[] })[];
export type Net = Grid & { cages: readonly Cage[]; cageOf: readonly number[]; rests: Rests };
/** One digit for each cell, 0 while it is empty. */
export type Digits = readonly number[];
export type Reason = 'last' | 'only' | 'place' | 'rest' | 'sum' | 'taken';
/** The next certain digit, and the cells that show why it is certain. */
export type Step = {
  reason: Reason;
  cell: number;
  digit: number;
  because: readonly number[];
  /** For each cell of the board, the digits that still fit it, where the reason needs them. */
  fits?: readonly number[];
};

const shapes: Record<number, readonly [rows: number, columns: number]> = { 6: [2, 3], 9: [3, 3] };

export function makeGrid(size: number): Grid {
  const [tall, wide] = shapes[size];
  const across = Array.from({ length: size }, (_, index) => index);
  const boxAt = (row: number, column: number) =>
    Math.floor(row / tall) * tall + Math.floor(column / wide);
  const cells = across.flatMap((row) => across.map((column) => ({ row, column })));
  const housesOf = cells.map(({ row, column }) => [row, size + column, 2 * size + boxAt(row, column)]);
  const houses = Array.from({ length: 3 * size }, (_, house) =>
    [...cells.keys()].filter((cell) => housesOf[cell].includes(house)),
  );
  return { size, houses, housesOf };
}

/** What a whole row, column or box adds up to. */
export const totalOf = ({ size }: Pick<Grid, 'size'>): number => (size * (size + 1)) / 2;

type Rest = { empty: readonly number[]; sets: readonly number[] };

/** The empty cells of a cage and every set of digits that can still fill them. */
export function restOf(net: Net, digits: Digits, cage: number): Rest {
  const { cells, sum } = net.cages[cage];
  let [left, used] = [sum, 0];
  const empty: number[] = [];
  for (const cell of cells) {
    if (digits[cell]) {
      left -= digits[cell];
      used |= bitOf(digits[cell]);
    } else empty.push(cell);
  }
  const top = 1 << net.size;
  const sets = setsBySum[empty.length][left] ?? [];
  return { empty, sets: sets.filter((set) => set < top && !(set & used)) };
}

/** For each cell, the digits that its row, column, box and cage allow. A filled cell has none. */
export function candidatesOf(net: Net, digits: Digits): number[] {
  const used = net.houses.map((cells) =>
    cells.reduce((all, cell) => (digits[cell] ? all | bitOf(digits[cell]) : all), 0),
  );
  const open = net.cages.map((_, cage) =>
    restOf(net, digits, cage).sets.reduce((all, set) => all | set, 0),
  );
  return digits.map((digit, cell) => {
    if (digit) return 0;
    const [row, column, box] = net.housesOf[cell];
    return open[net.cageOf[cell]] & ~(used[row] | used[column] | used[box]);
  });
}

/** Only one digit fits this cell. */
function onlySteps(net: Net, digits: Digits, candidates: readonly number[]): Step[] {
  return candidates.flatMap((mask, cell) => {
    if (!isSingle(mask)) return [];
    const { cells } = net.cages[net.cageOf[cell]];
    const isLast = cells.every((other) => other === cell || digits[other]);
    const near = net.housesOf[cell].flatMap((house) => net.houses[house]);
    const because = isLast ? cells : [...near, ...cells];
    return [{ reason: isLast ? 'last' : 'only', cell, digit: digitOf(mask), because } as const];
  });
}

/** Only one cell of a row, column or box can have this digit. */
function placeSteps(net: Net, candidates: readonly number[]): Step[] {
  const steps: Step[] = [];
  for (const because of net.houses) {
    let [once, more] = [0, 0];
    for (const cell of because) {
      more |= once & candidates[cell];
      once |= candidates[cell];
    }
    for (let left = once & ~more; left; left &= left - 1) {
      const bit = left & -left;
      const cell = because.find((other) => candidates[other] & bit)!;
      steps.push({ reason: 'place', cell, digit: digitOf(bit), because, fits: candidates });
    }
  }
  return steps;
}

/** Every sum that follows from the total of a row, column or box and the cages in it. */
export function restsOf(grid: Grid, cages: readonly Cage[], cageOf: readonly number[]): Rests {
  const total = totalOf(grid);
  return grid.houses.flatMap((house) => {
    const inside = new Set(house);
    let [left, over] = [total, -total];
    const innies: number[] = [];
    const outies: number[] = [];
    for (const cage of new Set(house.map((cell) => cageOf[cell]))) {
      const { cells, sum } = cages[cage];
      over += sum;
      const out = cells.filter((cell) => !inside.has(cell));
      if (out.length) {
        outies.push(...out);
        innies.push(...cells.filter((cell) => inside.has(cell)));
      } else left -= sum;
    }
    return [
      { cells: innies, sum: left, because: house },
      { cells: outies, sum: over, because: [...house, ...outies] },
    ];
  });
}

/** One cell inside or outside a row, column or box is the difference to its total. */
const restSteps = ({ rests }: Net, digits: Digits): Step[] =>
  rests.flatMap(({ cells, sum, because }): Step[] => {
    let [left, open] = [sum, -1];
    for (const cell of cells) {
      if (digits[cell]) left -= digits[cell];
      else if (open < 0) open = cell;
      else return [];
    }
    return open < 0 ? [] : [{ reason: 'rest', cell: open, digit: left, because }];
  });

/** With more empty cells than this, looking at a whole cage is too much for most people. */
const MOST_EMPTY = 4;

/** The digits that the empty cells of each cage can take together, and those it needs in any case. */
type Fill = { cells: readonly number[]; empty: readonly number[]; needs: number };

function fillsOf(net: Net, digits: Digits, candidates: readonly number[]) {
  const fits = [...candidates];
  const fills = net.cages.flatMap(({ cells }, cage): Fill[] => {
    const { empty, sets } = restOf(net, digits, cage);
    if (!empty.length || empty.length > MOST_EMPTY) return [];
    const open = empty.map((cell) => candidates[cell]);
    let needs = -1;
    const together = empty.map(() => 0);
    for (const set of sets) {
      const found = fitsOf([set], open);
      if (!found[0]) continue;
      needs &= set;
      for (const [index, mask] of found.entries()) together[index] |= mask;
    }
    for (const [index, cell] of empty.entries()) fits[cell] = together[index];
    return [{ cells, empty, needs: together[0] ? needs : 0 }];
  });
  return { fits, fills };
}

function sumSteps(fills: readonly Fill[], fits: readonly number[]): Step[] {
  return fills
    .toSorted((one, two) => one.empty.length - two.empty.length)
    .flatMap(({ cells, empty }) =>
      empty
        .filter((cell) => isSingle(fits[cell]))
        .map(
          (cell) => ({ reason: 'sum', cell, digit: digitOf(fits[cell]), because: cells, fits }) as const,
        ),
    );
}

/** Cages that lie in the row, column or box of a cell and need a digit keep it from the cell. */
function takenFrom(net: Net, fills: readonly Fill[], fits: readonly number[]) {
  const left = [...fits];
  const takers = fits.map((): number[] => []);
  for (const { cells, empty, needs } of fills) {
    if (!needs) continue;
    for (const house of net.housesOf[empty[0]]) {
      if (!empty.every((cell) => net.housesOf[cell].includes(house))) continue;
      for (const cell of net.houses[house]) {
        if (!(left[cell] & needs) || empty.includes(cell)) continue;
        left[cell] &= ~needs;
        takers[cell].push(...cells);
      }
    }
  }
  return { left, takers };
}

/** Everything that is certain now for the easiest reason that needs no look at whole cages. */
function easySteps(net: Net, digits: Digits, candidates: readonly number[]): Step[] {
  const only = onlySteps(net, digits, candidates);
  const last = only.filter(({ reason }) => reason === 'last');
  if (last.length) return last;
  if (only.length) return only;
  const place = placeSteps(net, candidates);
  return place.length ? place : restSteps(net, digits);
}

/** The same for reasons that look at every way to fill whole cages. */
function hardSteps(net: Net, digits: Digits, candidates: readonly number[]): Step[] {
  const { fits, fills } = fillsOf(net, digits, candidates);
  const sum = sumSteps(fills, fits);
  if (sum.length) return sum;
  const { left, takers } = takenFrom(net, fills, fits);
  const taken = left.flatMap((mask, cell): Step[] =>
    isSingle(mask)
      ? [{ reason: 'taken', cell, digit: digitOf(mask), because: [cell, ...takers[cell]], fits }]
      : [],
  );
  return taken.length ? taken : placeSteps(net, left);
}

/** The next certain digit, the easiest reason first, or null when a player would have to guess. */
export function nextStep(net: Net, digits: Digits): Step | null {
  const candidates = candidatesOf(net, digits);
  return easySteps(net, digits, candidates)[0] ?? hardSteps(net, digits, candidates)[0] ?? null;
}

export type Solved = {
  digits: Digits;
  /** How often the board had nothing easier than whole cages to look at. */
  hardSteps: number;
};

/** Go on from an empty board while each step is certain. */
export function solve(net: Net, isHard: boolean): Solved {
  const digits = net.housesOf.map(() => 0);
  let count = 0;
  for (;;) {
    const candidates = candidatesOf(net, digits);
    let steps = easySteps(net, digits, candidates);
    if (!steps.length && isHard) {
      steps = hardSteps(net, digits, candidates);
      if (steps.length) count++;
    }
    if (!steps.length) return { digits, hardSteps: count };
    // All cells that are certain now are filled together, which is much faster than one by one.
    for (const { cell, digit } of steps) digits[cell] = digit;
  }
}
