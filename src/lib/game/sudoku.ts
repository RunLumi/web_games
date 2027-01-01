import { bitOf, digitsIn } from './digit-sets.ts';

/** A square board where every house has each digit once. Cells are numbered row by row. */
export type Grid = {
  /** The number of rows, columns, areas and digits. */
  size: number;
  /** Every row, then every column, then every area. */
  houses: readonly (readonly number[])[];
  /** For each cell, its row, its column and its area. */
  housesOf: readonly (readonly number[])[];
};
type Random = () => number;

/** The grid whose third kind of house is the area of each cell, such as its box. */
export function gridOf(size: number, areas: readonly number[]): Grid {
  const housesOf = areas.map((area, cell) => [
    Math.floor(cell / size),
    size + (cell % size),
    2 * size + area,
  ]);
  const houses = Array.from({ length: 3 * size }, (_, house) =>
    [...areas.keys()].filter((cell) => housesOf[cell].includes(house)),
  );
  return { size, houses, housesOf };
}

export const pick = <Item>(random: Random, items: readonly Item[]): Item =>
  items[Math.floor(random() * items.length)];

export function shuffled<Item>(items: readonly Item[], random: Random): Item[] {
  const mixed = [...items];
  for (let last = mixed.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1));
    [mixed[last], mixed[other]] = [mixed[other], mixed[last]];
  }
  return mixed;
}

/** The cells above, before, after and below a cell. */
export function neighboursOf(size: number, cell: number): number[] {
  const column = cell % size;
  return [
    ...(cell >= size ? [cell - size] : []),
    ...(column > 0 ? [cell - 1] : []),
    ...(column < size - 1 ? [cell + 1] : []),
    ...(cell < size * (size - 1) ? [cell + size] : []),
  ];
}

/** Whether these cells hang together side by side. */
export function isJoined(size: number, cells: readonly number[]): boolean {
  const seen = new Set(cells.slice(0, 1));
  for (const cell of seen) {
    for (const next of neighboursOf(size, cell)) if (cells.includes(next)) seen.add(next);
  }
  return seen.size === cells.length;
}

/**
 * A full board: the cell with the fewest choices first, so it hardly ever has to go back. Null when
 * there is none, or when it took more than `tries` digits to find out.
 */
export function fillGrid(
  { size, houses, housesOf }: Grid,
  random: Random,
  tries = Infinity,
): number[] | null {
  const digits = housesOf.map(() => 0);
  const every = (1 << size) - 1;
  const used = houses.map(() => 0);
  let left = tries;
  const visit = (): boolean => {
    let [best, open, fewest] = [-1, 0, size + 1];
    for (const [cell, mine] of housesOf.entries()) {
      if (digits[cell]) continue;
      const free = every & ~mine.reduce((all, house) => all | used[house], 0);
      let count = 0;
      for (let rest = free; rest; rest &= rest - 1) count++;
      if (count < fewest) [best, open, fewest] = [cell, free, count];
    }
    if (best < 0) return true;
    for (const digit of shuffled(digitsIn(open), random)) {
      if (left-- <= 0) break;
      digits[best] = digit;
      for (const house of housesOf[best]) used[house] |= bitOf(digit);
      if (visit()) return true;
      for (const house of housesOf[best]) used[house] &= ~bitOf(digit);
    }
    digits[best] = 0;
    return false;
  };
  return visit() ? digits : null;
}

const TINTS = 4;

/** A tint for each area, different from its neighbours wherever four tints are enough for that. */
export function tintsOf(size: number, areas: readonly number[]): number[] {
  const count = Math.max(...areas) + 1;
  const near = Array.from({ length: count }, () => new Set<number>());
  for (const [cell, area] of areas.entries()) {
    for (const next of neighboursOf(size, cell)) if (areas[next] !== area) near[area].add(areas[next]);
  }
  const tints: number[] = [];
  /** Enough tries for every board seen; the lines alone also tell the areas apart. */
  let tries = 20_000;
  const visit = (area: number): boolean => {
    if (area === count) return true;
    for (let turn = 0; turn < TINTS && tries-- > 0; turn++) {
      const tint = (area + turn) % TINTS;
      if ([...near[area]].some((other) => tints[other] === tint)) continue;
      tints[area] = tint;
      if (visit(area + 1)) return true;
      tints.length = area;
    }
    return false;
  };
  return visit(0) ? tints : near.map((_, area) => area % TINTS);
}
