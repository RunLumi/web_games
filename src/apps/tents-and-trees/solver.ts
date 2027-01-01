/** What is known about a cell: nothing yet, grass, or a tent. A tree counts as grass. */
export const OPEN = 0;
export const GRASS = 1;
export const TENT = 2;
export type Known = readonly number[];

export type Net = {
  size: number;
  /** The cells with a tree, in order. Each tree has a tent of its own beside it. */
  trees: readonly number[];
  /** How many tents each row has, then how many each column has. */
  counts: readonly number[];
};
export type Reason = 'tree' | 'rest' | 'taken' | 'corner' | 'must' | 'room';
export type Step = {
  reason: Reason;
  /** The trees or the free cells of the row or column that show it. */
  cells: readonly number[];
  /** The cells that are certain now. */
  adds: readonly number[];
  isTent: boolean;
  /** The row, or the column after all rows, that a reason is about. */
  line: number | null;
};

type Grid = {
  lines: readonly (readonly number[])[];
  /** The cells above, below, left and right. */
  beside: readonly (readonly number[])[];
  /** All cells around, also at the corners. */
  around: readonly (readonly number[])[];
};
const grids = new Map<number, Grid>();

export function gridOf(size: number): Grid {
  const known = grids.get(size);
  if (known) return known;
  const places = Array.from({ length: size }, (_, index) => index);
  const cells = Array.from({ length: size * size }, (_, cell) => cell);
  const nearOf = (isNear: (down: number, right: number) => boolean) =>
    cells.map((cell) =>
      cells.filter((other) => {
        const down = Math.abs(Math.floor(cell / size) - Math.floor(other / size));
        const right = Math.abs((cell % size) - (other % size));
        return isNear(down, right);
      }),
    );
  const grid = {
    lines: [
      ...places.map((row) => places.map((column) => row * size + column)),
      ...places.map((column) => places.map((row) => row * size + column)),
    ],
    beside: nearOf((down, right) => down + right === 1),
    around: nearOf((down, right) => Math.max(down, right) === 1),
  };
  grids.set(size, grid);
  return grid;
}

/** What anyone sees at a glance: no tent away from trees, around a tent, or in a full row or column. */
export function settle({ size, trees, counts }: Net, marks: Known): number[] {
  const { lines, beside, around } = gridOf(size);
  const known = [...marks];
  const grow = (cell: number) => {
    if (known[cell] === OPEN) known[cell] = GRASS;
  };
  const isTree = new Set(trees);
  for (const cell of known.keys()) {
    if (isTree.has(cell)) known[cell] = GRASS;
    else if (!beside[cell].some((other) => isTree.has(other))) grow(cell);
    if (marks[cell] === TENT) around[cell].forEach(grow);
  }
  for (const [index, line] of lines.entries()) {
    if (line.filter((cell) => marks[cell] === TENT).length >= counts[index]) line.forEach(grow);
  }
  return known;
}

/** The trees that have their tent for certain, and the tents that are not yet tied to one tree. */
function pairsOf({ size, trees }: Net, known: Known): { paired: Set<number>; loose: Set<number> } {
  const { beside } = gridOf(size);
  const free = new Set(trees);
  const loose = new Set([...known.keys()].filter((cell) => known[cell] === TENT));
  for (let isChanged = true; isChanged;) {
    isChanged = false;
    const tie = (tree: number, tent: number) => {
      free.delete(tree);
      loose.delete(tent);
      isChanged = true;
    };
    for (const tent of loose) {
      const own = beside[tent].filter((cell) => free.has(cell));
      if (own.length === 1) tie(own[0], tent);
    }
    for (const tree of free) {
      const ways = beside[tree].filter((cell) => known[cell] === OPEN || loose.has(cell));
      if (ways.length === 1 && loose.has(ways[0])) tie(tree, ways[0]);
    }
  }
  return { paired: new Set(trees.filter((tree) => !free.has(tree))), loose };
}

/** Every way to put this many tents on free cells of a line, never on two cells side by side. */
function waysIn(known: Known, line: readonly number[], count: number): number[][] {
  const ways: number[][] = [];
  const visit = (from: number, way: number[]) => {
    if (way.length === count) {
      ways.push(way);
      return;
    }
    for (let at = from; at < line.length; at++) {
      if (known[line[at]] === OPEN) visit(at + 2, [...way, line[at]]);
    }
  };
  visit(0, []);
  return ways;
}

/** The next certain cells, the easiest reason first, or null when a player would have to guess. */
export function nextStep(net: Net, marks: Known, isHard = true): Step | null {
  const { size, trees, counts } = net;
  const { lines, beside, around } = gridOf(size);
  const known = settle(net, marks);
  const { paired, loose } = pairsOf(net, known);
  const free = trees.filter((tree) => !paired.has(tree));
  /** The free places of each tree that has no tent beside it that could be its own. */
  const places = free
    .filter((tree) => !beside[tree].some((cell) => loose.has(cell)))
    .map((tree) => ({ tree, open: beside[tree].filter((cell) => known[cell] === OPEN) }));
  for (const { tree, open } of places) {
    if (open.length === 1) {
      return { reason: 'tree', cells: [tree], adds: open, isTent: true, line: null };
    }
  }
  const rest = lines.map((line, index) => ({
    index,
    open: line.filter((cell) => known[cell] === OPEN),
    count: counts[index] - line.filter((cell) => known[cell] === TENT).length,
  }));
  for (const { index, open, count } of rest) {
    if (open.length && open.length === count) {
      return { reason: 'rest', cells: lines[index], adds: open, isTent: true, line: index };
    }
  }
  for (const tree of paired) {
    const adds = beside[tree].filter(
      (cell) => known[cell] === OPEN && !beside[cell].some((other) => free.includes(other)),
    );
    if (!adds.length) continue;
    const cells = trees.filter((other) => adds.some((cell) => beside[cell].includes(other)));
    return { reason: 'taken', cells, adds, isTent: false, line: null };
  }
  if (!isHard) return null;
  for (const { tree, open } of places) {
    if (!open.length) continue;
    const adds = around[open[0]].filter(
      (cell) => known[cell] === OPEN && open.every((place) => around[place].includes(cell)),
    );
    if (adds.length) return { reason: 'corner', cells: [tree], adds, isTent: false, line: null };
  }
  for (const reason of ['must', 'room'] as const) {
    for (const { index, open, count } of rest) {
      if (!open.length) continue;
      const ways = waysIn(known, lines[index], count);
      if (!ways.length) continue;
      const adds =
        reason === 'must'
          ? open.filter((cell) => ways.every((way) => way.includes(cell)))
          : [...new Set([...open, ...open.flatMap((cell) => around[cell])])]
              .filter(
                (cell) =>
                  known[cell] === OPEN &&
                  ways.every(
                    (way) =>
                      !way.includes(cell) &&
                      (open.includes(cell) || way.some((one) => around[cell].includes(one))),
                  ),
              )
              .toSorted((one, two) => one - two);
      if (adds.length) {
        return { reason, cells: open, adds, isTent: reason === 'must', line: index };
      }
    }
  }
  return null;
}

/** Go on from an empty board while each step is certain. */
export function solve(net: Net, isHard: boolean): { known: Known; hardSteps: number; left: number } {
  let marks: Known = new Array<number>(net.size ** 2).fill(OPEN);
  let hardSteps = 0;
  for (;;) {
    const step = nextStep(net, marks, isHard);
    if (!step) break;
    if (['corner', 'must', 'room'].includes(step.reason)) hardSteps++;
    const mark = step.isTent ? TENT : GRASS;
    marks = marks.map((old, cell) => (step.adds.includes(cell) ? mark : old));
  }
  const known = settle(net, marks);
  return { known, hardSteps, left: known.filter((state) => state === OPEN).length };
}

/** Tents that no tree is left for, together with the tents that use the same trees. */
export function homeless(
  { size, trees }: Pick<Net, 'size' | 'trees'>,
  tents: readonly number[],
): Set<number> {
  const { beside } = gridOf(size);
  const isTree = new Set(trees);
  const ownerOf = new Map<number, number>();
  const lost = new Set<number>();
  for (const tent of tents) {
    // Look for a free tree, moving other tents to another tree of theirs on the way.
    const from = new Map<number, number>();
    const queue = [tent];
    let end: number | undefined;
    for (const one of queue) {
      for (const tree of beside[one]) {
        if (!isTree.has(tree) || from.has(tree)) continue;
        from.set(tree, one);
        const owner = ownerOf.get(tree);
        if (owner === undefined) end ??= tree;
        else queue.push(owner);
      }
      if (end !== undefined) break;
    }
    if (end === undefined) {
      for (const one of queue) lost.add(one);
      continue;
    }
    for (let tree: number | undefined = end; tree !== undefined;) {
      const one: number = from.get(tree)!;
      const before = [...ownerOf].find(([, owner]) => owner === one)?.[0];
      ownerOf.set(tree, one);
      if (before !== undefined && one !== tent) ownerOf.delete(before);
      tree = one === tent ? undefined : before;
    }
  }
  return lost;
}
