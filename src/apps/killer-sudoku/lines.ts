import { neighboursOf } from './rules.ts';
import type { Net } from './solver.ts';

/** How far inside its cells the line of a cage runs, in cells. */
const INSET = 0.06;

type Side = { across: readonly [number, number]; along: readonly [number, number] };
const sides: readonly Side[] = [
  { across: [-1, 0], along: [0, 1] },
  { across: [1, 0], along: [0, 1] },
  { across: [0, -1], along: [1, 0] },
  { across: [0, 1], along: [1, 0] },
];

/** The dotted lines just inside the edge of every cage. The unit is one cell. */
export function cagePath({ size, cageOf }: Pick<Net, 'size' | 'cageOf'>): string {
  const cageAt = (row: number, column: number) =>
    row < 0 || column < 0 || row >= size || column >= size ? -1 : cageOf[row * size + column];
  const round = (value: number) => Number(value.toFixed(2));
  return cageOf
    .flatMap((cage, cell) => {
      const [row, column] = [Math.floor(cell / size), cell % size];
      return sides.flatMap(({ across: [down, right], along: [y, x] }) => {
        if (cageAt(row + down, column + right) === cage) return [];
        /** Straight on, round an outer corner or into an inner one. */
        const end = (way: 1 | -1) => {
          if (cageAt(row + way * y, column + way * x) !== cage) return -INSET;
          return cageAt(row + way * y + down, column + way * x + right) === cage ? INSET : 0;
        };
        const top = row + 0.5 + down * (0.5 - INSET);
        const left = column + 0.5 + right * (0.5 - INSET);
        const [from, to] = [0.5 + end(-1), 0.5 + end(1)];
        return `M${round(left - x * from)} ${round(top - y * from)}L${round(left + x * to)} ${round(top + y * to)}`;
      });
    })
    .join('');
}

/** The frame and the lines between the boxes. */
export function boxPath({ size, housesOf }: Pick<Net, 'size' | 'housesOf'>): string {
  const boxAt = (cell: number) => housesOf[cell][2];
  const inner = Array.from({ length: size - 1 }, (_, index) => index + 1);
  return [
    `M0 0H${size}V${size}H0Z`,
    ...inner
      .filter((row) => boxAt((row - 1) * size) !== boxAt(row * size))
      .map((row) => `M0 ${row}H${size}`),
    ...inner
      .filter((column) => boxAt(column - 1) !== boxAt(column))
      .map((column) => `M${column} 0V${size}`),
  ].join('');
}

const TINTS = 4;

/** A tint for each cage, different from its neighbours wherever four tints are enough for that. */
export function tintsOf({ size, cages, cageOf }: Pick<Net, 'size' | 'cages' | 'cageOf'>): number[] {
  const near = cages.map(({ cells }, cage) => {
    const all = cells.flatMap((cell) => neighboursOf(size, cell)).map((cell) => cageOf[cell]);
    return new Set(all.filter((other) => other !== cage));
  });
  const tints: number[] = [];
  /** Enough tries for every board seen; the lines alone also tell the cages apart. */
  let tries = 20_000;
  const visit = (cage: number): boolean => {
    if (cage === cages.length) return true;
    for (let turn = 0; turn < TINTS && tries-- > 0; turn++) {
      const tint = (cage + turn) % TINTS;
      if ([...near[cage]].some((other) => tints[other] === tint)) continue;
      tints[cage] = tint;
      if (visit(cage + 1)) return true;
      tints.length = cage;
    }
    return false;
  };
  return visit(0) ? tints : cages.map((_, cage) => cage % TINTS);
}
