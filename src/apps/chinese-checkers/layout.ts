/** Home corner side: a corner of side 4 holds 10 marbles, one of side 3 holds 6. */
export const styles = ['standard', 'quick', 'leap'] as const;
export type Style = (typeof styles)[number];

export const seatCounts = [2, 3, 4, 6] as const;
export type SeatCount = (typeof seatCounts)[number];
export type Seat = 1 | 2 | 3 | 4 | 5 | 6;

/** Holes as steps along the row (`x`) and rows down (`z`) from the middle of the star. */
type Hole = { x: number; z: number };

/** The six directions a marble can move in. */
const directions = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
] as const;

/** Corners clockwise from the bottom one. A corner is every hole whose measure is above the side. */
const cornerMeasures: readonly ((hole: Hole) => number)[] = [
  ({ z }) => z,
  ({ x }) => -x,
  ({ x, z }) => -x - z,
  ({ z }) => -z,
  ({ x }) => x,
  ({ x, z }) => x + z,
];

/** Corners in turn order. Everyone moves to the opposite corner. */
const seatCorners: Readonly<Record<SeatCount, readonly number[]>> = {
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  6: [0, 1, 2, 3, 4, 5],
};

export type Layout = {
  /** Holes along one side of a home corner. */
  side: number;
  holes: readonly Hole[];
  /** Per hole and direction, the holes in a straight line from it, nearest first. */
  rays: readonly (readonly (readonly number[])[])[];
  /** The holes of each corner. */
  corners: readonly (readonly number[])[];
  /** Per corner, how many steps each hole is from its tip. */
  tipDistance: readonly (readonly number[])[];
};

function buildLayout(side: number): Layout {
  const reach = 2 * side;
  const holes: Hole[] = [];
  for (let z = -reach; z <= reach; z++) {
    for (let x = -reach; x <= reach; x++) {
      const y = -x - z;
      // The star is two large triangles, one pointing up and one down.
      if (Math.max(x, y, z) <= side || Math.min(x, y, z) >= -side) holes.push({ x, z });
    }
  }
  const at = new Map(holes.map(({ x, z }, index) => [`${x},${z}`, index]));
  const rayFrom = ({ x, z }: Hole, [right, down]: readonly [number, number]) => {
    const ray: number[] = [];
    for (let step = 1; ; step++) {
      const next = at.get(`${x + right * step},${z + down * step}`);
      if (next === undefined) return ray;
      ray.push(next);
    }
  };
  const corners = cornerMeasures.map((measure) =>
    holes.flatMap((hole, index) => (measure(hole) > side ? [index] : [])),
  );
  const tips = cornerMeasures.map((measure) => holes.find((hole) => measure(hole) === reach)!);
  return {
    side,
    holes,
    rays: holes.map((hole) => directions.map((direction) => rayFrom(hole, direction))),
    corners,
    tipDistance: tips.map((tip) =>
      holes.map(({ x, z }) =>
        Math.max(Math.abs(x - tip.x), Math.abs(z - tip.z), Math.abs(x + z - tip.x - tip.z)),
      ),
    ),
  };
}

const large = buildLayout(4);
const small = buildLayout(3);
export const layouts: Readonly<Record<Style, Layout>> = { standard: large, quick: small, leap: large };

export const homeOf = (seats: SeatCount, seat: Seat): number => seatCorners[seats][seat - 1];
export const goalOf = (seats: SeatCount, seat: Seat): number => (homeOf(seats, seat) + 3) % 6;

/**
 * Where one hop in this direction lands, or -1. The usual hop is over a neighbour. A long hop is over
 * the first marble in the line, to the hole just as far behind it, with nothing else in between.
 */
export function hopTarget(ray: readonly number[], isLeap: boolean, isTaken: (hole: number) => boolean) {
  const limit = isLeap ? ray.length : 1;
  for (let distance = 1; distance <= limit; distance++) {
    if (!isTaken(ray[distance - 1])) continue;
    const landing = 2 * distance;
    if (landing > ray.length) return -1;
    for (let step = distance + 1; step <= landing; step++) if (isTaken(ray[step - 1])) return -1;
    return ray[landing - 1];
  }
  return -1;
}
