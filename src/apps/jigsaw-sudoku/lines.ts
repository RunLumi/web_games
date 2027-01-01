import type { Net } from './solver.ts';

type Areas = Pick<Net, 'size' | 'areas'>;
type Point = readonly [x: number, y: number];

/** Between two pieces, in cells: half of the gap, and how round the corners are. */
const GAP = 0.035;
const ROUND = 0.22;

/** The four sides of a cell, clockwise: where each one starts, and the way to the cell beyond it. */
const sides = [
  { from: [0, 0], way: [1, 0], beyond: [0, -1] },
  { from: [1, 0], way: [0, 1], beyond: [1, 0] },
  { from: [1, 1], way: [-1, 0], beyond: [0, 1] },
  { from: [0, 1], way: [0, -1], beyond: [-1, 0] },
] as const;

const round = (value: number) => Number(value.toFixed(3));

/** The corners of an area in order, each with the way that leads to it and the way on. */
function cornersOf({ size, areas }: Areas, area: number) {
  const isIn = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < size && y < size && areas[y * size + x] === area;
  const first = areas.indexOf(area);
  const start = { x: first % size, y: Math.floor(first / size), side: 0 };
  const corners: { at: Point; before: Point; after: Point }[] = [];
  let { x, y, side } = start;
  do {
    const { from, way, beyond } = sides[side];
    const end: Point = [x + from[0] + way[0], y + from[1] + way[1]];
    const next = [x + way[0], y + way[1]] as const;
    const across = [next[0] + beyond[0], next[1] + beyond[1]] as const;
    let turn = 1;
    // Round an inner corner, straight on, or round an outer corner of the same cell. Two cells that
    // only touch at a corner are never joined there.
    if (isIn(...next)) {
      turn = isIn(...across) ? 3 : 0;
      [x, y] = turn ? across : next;
    }
    if (turn) {
      const after = sides[(side + turn) % 4].way;
      corners.push({ at: end, before: way, after });
      side = (side + turn) % 4;
    }
  } while (x !== start.x || y !== start.y || side !== start.side);
  return corners;
}

/** Each area as one piece with round corners and a little room around it. The unit is one cell. */
export function piecePath(net: Areas, area: number): string {
  const points = cornersOf(net, area).map(({ at, before, after }) => {
    // The inside lies to the right of both ways.
    const x = at[0] - GAP * (before[1] + after[1]);
    const y = at[1] + GAP * (before[0] + after[0]);
    const into = `${round(x - ROUND * before[0])} ${round(y - ROUND * before[1])}`;
    const out = `${round(x + ROUND * after[0])} ${round(y + ROUND * after[1])}`;
    return `${into}Q${round(x)} ${round(y)} ${out}`;
  });
  return `M${points.join('L')}Z`;
}

/** The thin lines between cells of the same area. */
export function creasePath({ size, areas }: Areas): string {
  return areas
    .flatMap((area, cell) => {
      const [x, y] = [cell % size, Math.floor(cell / size)];
      return [
        ...(x + 1 < size && areas[cell + 1] === area ? [`M${x + 1} ${y + 0.12}v.76`] : []),
        ...(y + 1 < size && areas[cell + size] === area ? [`M${x + 0.12} ${y + 1}h.76`] : []),
      ];
    })
    .join('');
}
