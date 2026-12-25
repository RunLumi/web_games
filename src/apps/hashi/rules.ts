import { createRandom } from '../../lib/game/random.ts';
import { nextStep, solve, type Step } from './solver.ts';

export type Level = 'easy' | 'hard';
export type Kind = number;
type Shape = {
  width: number;
  height: number;
  level: Level;
  /** How many islands to aim for. */
  islands: number;
  /** A hard puzzle needs at least this many steps that look at whole groups. */
  groupSteps: number;
};

/** The order is part of every link already sent: only ever add to the end. */
export const kinds: readonly Shape[] = [
  { width: 7, height: 7, level: 'easy', islands: 12, groupSteps: 0 },
  { width: 7, height: 7, level: 'hard', islands: 13, groupSteps: 2 },
  { width: 8, height: 11, level: 'easy', islands: 22, groupSteps: 0 },
  { width: 8, height: 11, level: 'hard', islands: 23, groupSteps: 3 },
  { width: 10, height: 14, level: 'easy', islands: 35, groupSteps: 0 },
  { width: 10, height: 14, level: 'hard', islands: 36, groupSteps: 3 },
];

export type Island = { row: number; column: number; need: number };
/** A place for bridges: two islands that see each other. `from` lies left of `to` or above it. */
export type Link = { from: number; to: number; isRow: boolean };
export type Bridges = readonly number[];
export type Net = {
  islands: readonly Island[];
  links: readonly Link[];
  /** For each link, the links that it would cross. */
  crossings: readonly (readonly number[])[];
  /** For each island, its links. */
  linksOf: readonly (readonly number[])[];
};
export type Puzzle = Net & {
  kind: Kind;
  seed: number;
  width: number;
  height: number;
  /** The only finished state: the number of bridges on each link. */
  solution: Bridges;
};
export type Hint =
  | Step
  | { reason: 'wrong'; islands: readonly number[]; adds: readonly { link: number; count: number }[] };

type Random = () => number;
type Spot = { row: number; column: number };

export const MOST = 2;
const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;
/** Chance that two islands that see each other get a bridge beyond the first tree. */
const EXTRA = 0.3;
const DOUBLE = 0.45;
const MAX_CHANGES = 24;
const GROW_TRIES = 40;

export const isKind = (value: unknown): value is Kind =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < kinds.length;
export const isSeed = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 0xffff_ffff;

/** The kind with this size and level. */
export const kindOf = (width: number, level: Level): Kind =>
  kinds.findIndex((shape) => shape.width === width && shape.level === level);

const pick = (random: Random, count: number) => Math.floor(random() * count);

/** Grow a tree of islands. The same cell never holds an island and a bridge. */
function growSpots({ width, height, islands }: Shape, random: Random): Spot[] {
  const taken = new Set<number>();
  const at = (row: number, column: number) => row * width + column;
  const isInside = (row: number, column: number) =>
    row >= 0 && row < height && column >= 0 && column < width;
  const spots: Spot[] = [{ row: pick(random, height), column: pick(random, width) }];
  taken.add(at(spots[0].row, spots[0].column));
  const isSpot = new Set(taken);
  for (let tries = islands * GROW_TRIES; tries > 0 && spots.length < islands; tries--) {
    const { row, column } = spots[pick(random, spots.length)];
    const [down, right] = DIRECTIONS[pick(random, DIRECTIONS.length)];
    let reach = 0;
    while (
      isInside(row + down * (reach + 1), column + right * (reach + 1)) &&
      !taken.has(at(row + down * (reach + 1), column + right * (reach + 1)))
    ) {
      reach++;
    }
    if (reach < 2) continue;
    const length = 2 + Math.min(pick(random, reach - 1), pick(random, reach - 1));
    const spot = { row: row + down * length, column: column + right * length };
    const isCrowded = DIRECTIONS.some(
      ([y, x]) =>
        isInside(spot.row + y, spot.column + x) && isSpot.has(at(spot.row + y, spot.column + x)),
    );
    if (isCrowded) continue;
    for (let step = 1; step <= length; step++) taken.add(at(row + down * step, column + right * step));
    isSpot.add(at(spot.row, spot.column));
    spots.push(spot);
  }
  return spots.toSorted((a, b) => a.row - b.row || a.column - b.column);
}

/** Every pair of islands that see each other, and which of these pairs cross. */
export function netOf(spots: readonly Spot[]): Omit<Net, 'islands'> {
  const links: Link[] = [];
  spots.forEach(({ row, column }, from) => {
    const nearest = (isRow: boolean) => {
      let best = -1;
      spots.forEach((other, to) => {
        const isAhead = isRow
          ? other.row === row && other.column > column
          : other.column === column && other.row > row;
        const isCloser =
          best < 0 || (isRow ? other.column < spots[best].column : other.row < spots[best].row);
        if (isAhead && isCloser) best = to;
      });
      if (best >= 0) links.push({ from, to: best, isRow });
    };
    nearest(true);
    nearest(false);
  });
  const doCross = (one: Link, two: Link) => {
    if (one.isRow === two.isRow) return false;
    const [flat, tall] = one.isRow ? [one, two] : [two, one];
    const [left, right, top, bottom] = [flat.from, flat.to, tall.from, tall.to].map(
      (index) => spots[index],
    );
    return (
      top.column > left.column &&
      top.column < right.column &&
      left.row > top.row &&
      left.row < bottom.row
    );
  };
  return {
    links,
    crossings: links.map((one) => links.flatMap((two, index) => (doCross(one, two) ? [index] : []))),
    linksOf: spots.map((_, island) =>
      links.flatMap(({ from, to }, index) => (from === island || to === island ? [index] : [])),
    ),
  };
}

/** The islands that bridges join to this one, itself included. */
export function groupOf({ links, linksOf }: Net, bridges: Bridges, island: number): Set<number> {
  const group = new Set([island]);
  // A set also visits what is added while it is read.
  for (const one of group) {
    for (const link of linksOf[one]) {
      if (!bridges[link]) continue;
      group.add(links[link].from);
      group.add(links[link].to);
    }
  }
  return group;
}

const builtAt = ({ linksOf }: Pick<Net, 'linksOf'>, bridges: Bridges, island: number): number =>
  linksOf[island].reduce((sum, link) => sum + bridges[link], 0);

/** How many bridges reach each island. */
export const builtOf = (net: Pick<Net, 'linksOf'>, bridges: Bridges): readonly number[] =>
  net.linksOf.map((_, island) => builtAt(net, bridges, island));

/** Bridges that join all islands and never cross, or null when a tree cannot be made of the links. */
function plan(net: Omit<Net, 'islands'>, count: number, random: Random): Bridges | null {
  const bridges = new Array<number>(net.links.length).fill(0);
  const full: Net = { ...net, islands: [] };
  const isFree = (link: number) => net.crossings[link].every((other) => !bridges[other]);
  const amount = () => (random() < DOUBLE ? 2 : 1);
  const order = net.links.map((_, link) => ({ link, by: random() })).toSorted((a, b) => a.by - b.by);
  for (const { link } of order) {
    const { from, to } = net.links[link];
    const isJoined = groupOf(full, bridges, from).has(to);
    if (isFree(link) && (!isJoined || random() < EXTRA)) bridges[link] = amount();
  }
  return groupOf(full, bridges, 0).size === count ? bridges : null;
}

/** Change a few bridges until thinking is enough, or give up. */
function settle(
  spots: readonly Spot[],
  net: Omit<Net, 'islands'>,
  planned: Bridges,
  withGroups: boolean,
  random: Random,
): { net: Net; solution: Bridges; groupSteps: number } | null {
  const tryOut = (solution: Bridges) => {
    const built = builtOf(net, solution);
    const full: Net = { ...net, islands: spots.map((spot, at) => ({ ...spot, need: built[at] })) };
    const { bridges, groupSteps } = solve(full, withGroups);
    const open = solution.flatMap((count, link) => (count === bridges[link] ? [] : [link]));
    return { net: full, solution, groupSteps, open };
  };
  let best = tryOut(planned);
  for (let changes = 0; best.open.length; changes++) {
    if (changes >= MAX_CHANGES) return null;
    // Links beside an island that is still open, used or not.
    const near = [
      ...new Set(
        best.open.flatMap((link) => {
          const { from, to } = net.links[link];
          return [...net.linksOf[from], ...net.linksOf[to]];
        }),
      ),
    ];
    const link = near[pick(random, near.length)];
    const count = (best.solution[link] + 1 + pick(random, MOST)) % (MOST + 1);
    if (count && net.crossings[link].some((other) => best.solution[other])) continue;
    const solution = best.solution.with(link, count);
    if (groupOf(best.net, solution, 0).size < spots.length) continue;
    const next = tryOut(solution);
    if (next.open.length <= best.open.length) best = next;
  }
  return best;
}

const touchesEverySide = (spots: readonly Spot[], { width, height }: Shape) =>
  [
    ({ row }: Spot) => row === 0,
    ({ row }: Spot) => row === height - 1,
    ({ column }: Spot) => column === 0,
    ({ column }: Spot) => column === width - 1,
  ].every((isAt) => spots.some(isAt));

/** The same kind and seed always give the same puzzle, which never needs a guess. */
export function createPuzzle(kind: Kind, seed: number): Puzzle {
  if (!isKind(kind)) throw new RangeError(`The kind must be from 0 to ${kinds.length - 1}.`);
  if (!isSeed(seed)) throw new RangeError('The seed must be an unsigned 32-bit integer.');
  const shape = kinds[kind];
  const random = createRandom(seed);
  const isHard = shape.level === 'hard';
  for (;;) {
    const spots = growSpots(shape, random);
    if (spots.length < shape.islands || !touchesEverySide(spots, shape)) continue;
    const links = netOf(spots);
    const planned = plan(links, spots.length, random);
    const made = planned && settle(spots, links, planned, isHard, random);
    if (!made || made.groupSteps < shape.groupSteps) continue;
    const { net, solution } = made;
    return { ...net, kind, seed, width: shape.width, height: shape.height, solution };
  }
}

export const startBridges = ({ links }: Net): Bridges => new Array<number>(links.length).fill(0);

/** The most bridges that the two numbers allow on a link. */
export const mostOn = ({ islands, links }: Net, link: number): number =>
  Math.min(MOST, islands[links[link].from].need, islands[links[link].to].need);

export const isBlocked = ({ crossings }: Net, bridges: Bridges, link: number): boolean =>
  crossings[link].some((other) => bridges[other] > 0);

/** One more bridge, or none again after the last. Null when another bridge is in the way. */
export function cycle(net: Net, bridges: Bridges, link: number): Bridges | null {
  if (!net.links[link]) throw new RangeError('No such place for a bridge.');
  if (isBlocked(net, bridges, link)) return null;
  return bridges.with(link, (bridges[link] + 1) % (mostOn(net, link) + 1));
}

/** The link between two islands, or null when they do not see each other. */
export function linkBetween({ links, linksOf }: Net, one: number, two: number): number | null {
  if (one === two) return null;
  return linksOf[one].find((link) => links[link].from === two || links[link].to === two) ?? null;
}

export const isSolved = ({ solution }: Puzzle, bridges: Bridges): boolean =>
  solution.every((count, link) => count === bridges[link]);

/** Every number is right, but the islands are not all joined. */
export const isApart = (puzzle: Puzzle, bridges: Bridges): boolean =>
  !isSolved(puzzle, bridges) &&
  builtOf(puzzle, bridges).every((built, island) => built === puzzle.islands[island].need);

/** The next useful thing to know: a wrong bridge first, then the simplest deduction. */
export function hintFor(puzzle: Puzzle, bridges: Bridges): Hint | null {
  if (isSolved(puzzle, bridges)) return null;
  const { solution, links } = puzzle;
  const wrong = bridges.findIndex((count, link) => count > solution[link]);
  if (wrong < 0) return nextStep(puzzle, bridges, true);
  const { from, to } = links[wrong];
  const count = solution[wrong] - bridges[wrong];
  return { reason: 'wrong', islands: [from, to], adds: [{ link: wrong, count }] };
}

/** Do what a hint says. Bridges that are too many are taken away. */
export const applyHint = (bridges: Bridges, { adds }: Hint): Bridges =>
  bridges.map((count, link) => count + (adds.find((add) => add.link === link)?.count ?? 0));
