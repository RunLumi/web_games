import type { Side } from '../../lib/game/turns.ts';

export const rules = ['nine', 'grounded', 'six', 'twelve'] as const;
export type Rule = (typeof rules)[number];

/** Points as [row, column] on a square grid, ring by ring from the outside, clockwise from the top left. */
function ringsOf(count: number): readonly (readonly [number, number])[] {
  const middle = count;
  return Array.from({ length: count }, (_, ring) => {
    const [near, far] = [ring, 2 * middle - ring];
    return [
      [near, near],
      [near, middle],
      [near, far],
      [middle, far],
      [far, far],
      [far, middle],
      [far, near],
      [middle, near],
    ] as const;
  }).flat();
}

/** Every drawn line, as the points on it in order. */
function linesOf(ringCount: number, hasDiagonals: boolean): readonly (readonly number[])[] {
  const sides = Array.from({ length: ringCount }, (_, ring) =>
    [0, 2, 4, 6].map((corner) => [0, 1, 2].map((step) => ring * 8 + ((corner + step) % 8))),
  ).flat();
  const spokes = (hasDiagonals ? [0, 1, 2, 3, 4, 5, 6, 7] : [1, 3, 5, 7]).map((place) =>
    Array.from({ length: ringCount }, (_, ring) => ring * 8 + place),
  );
  return [...sides, ...spokes];
}

export type Layout = {
  /** Pieces each side starts with. */
  pieces: number;
  /** Whether a side with three pieces left may move to any empty point. */
  canFly: boolean;
  /** Rows and columns of the grid the points sit on. */
  size: number;
  points: readonly (readonly [number, number])[];
  lines: readonly (readonly number[])[];
  /** Lines of three, as bit masks. */
  mills: readonly number[];
  /** Per point, the mills that run through it. */
  millsAt: readonly (readonly number[])[];
  /** Per point, the points one step away, as a bit mask. */
  neighbors: readonly number[];
};

function buildLayout(pieces: number, canFly: boolean, rings: number, hasDiagonals: boolean): Layout {
  const points = ringsOf(rings);
  const lines = linesOf(rings, hasDiagonals);
  const mills = lines
    .filter(({ length }) => length === 3)
    .map((line) => line.reduce((mask, point) => mask | (1 << point), 0));
  const neighbors = points.map((_, point) =>
    lines.reduce((mask, line) => {
      const at = line.indexOf(point);
      if (at < 0) return mask;
      const near = [line[at - 1], line[at + 1]].filter((other) => other !== undefined);
      return near.reduce((all, other) => all | (1 << other), mask);
    }, 0),
  );
  return {
    pieces,
    canFly,
    size: 2 * rings + 1,
    points,
    lines,
    mills,
    millsAt: points.map((_, point) => mills.filter((mill) => mill & (1 << point))),
    neighbors,
  };
}

export const layouts: Readonly<Record<Rule, Layout>> = {
  nine: buildLayout(9, true, 3, false),
  grounded: buildLayout(9, false, 3, false),
  six: buildLayout(6, false, 2, false),
  twelve: buildLayout(12, true, 3, true),
};

export function countBits(mask: number): number {
  let count = 0;
  for (let rest = mask; rest; rest &= rest - 1) count++;
  return count;
}

export const pointsIn = (mask: number): number[] => {
  const points: number[] = [];
  for (let rest = mask; rest; rest &= rest - 1) points.push(31 - Math.clz32(rest & -rest));
  return points;
};

export const isMill = (layout: Layout, own: number, point: number): boolean =>
  layout.millsAt[point].some((mill) => (own & mill) === mill);

/** The pieces that may be taken: those outside a mill, or any when all of them are in one. */
export function takeable(layout: Layout, pieces: number): number {
  let inMills = 0;
  for (const mill of layout.mills) if ((pieces & mill) === mill) inMills |= mill;
  return pieces & ~inMills || pieces;
}

/** Where a piece may go from `from`, when `own` are the pieces of its side on the board. */
export function reachOf(layout: Layout, own: number, empty: number, from: number): number {
  const flies = layout.canFly && countBits(own) <= 3;
  return flies ? empty : layout.neighbors[from] & empty;
}

export const allPoints = (layout: Layout): number => (1 << layout.points.length) - 1;

/** Pieces on the board and still in hand, for side 1 and side 2. */
export type Masks = Readonly<Record<Side, number>>;
