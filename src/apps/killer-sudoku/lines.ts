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
