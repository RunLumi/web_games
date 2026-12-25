/** A row or column of cells between two clues. */
export type Run = { cells: readonly number[]; sum: number; isRow: boolean };
export type Net = {
  runs: readonly Run[];
  /** For each cell, its run in the row and its run in the column. */
  runsOf: readonly (readonly [number, number])[];
};
/** One digit for each cell, 0 while it is empty. */
export type Digits = readonly number[];
export type Reason = 'last' | 'cross' | 'sum';
/** The next certain digit. `run` is the sum that shows it; `cross` needs both sums of the cell. */
export type Step = { reason: Reason; cell: number; digit: number; run: number };

export const EVERY_DIGIT = 0b1_1111_1111;
export const bitOf = (digit: number): number => 1 << (digit - 1);
export const digitsIn = (mask: number): number[] =>
  [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((digit) => mask & bitOf(digit));
const isSingle = (mask: number) => mask !== 0 && (mask & (mask - 1)) === 0;
const digitOf = (mask: number) => 32 - Math.clz32(mask);

/** All sets of different digits, by how many there are and by their sum. */
const sets: readonly (readonly (readonly number[])[])[] = (() => {
  const table = Array.from({ length: 10 }, () => Array.from({ length: 46 }, (): number[] => []));
  for (let mask = 0; mask <= EVERY_DIGIT; mask++) {
    const digits = digitsIn(mask);
    table[digits.length][digits.reduce((sum, digit) => sum + digit, 0)].push(mask);
  }
  return table;
})();

type Rest = { empty: readonly number[]; sets: readonly number[] };

/** The empty cells of a run and every set of digits that can still fill them. */
export function restOf(net: Net, digits: Digits, run: number): Rest {
  const { cells, sum } = net.runs[run];
  let [left, used] = [sum, 0];
  const empty: number[] = [];
  for (const cell of cells) {
    if (digits[cell]) {
      left -= digits[cell];
      used |= bitOf(digits[cell]);
    } else empty.push(cell);
  }
  return { empty, sets: (sets[empty.length][left] ?? []).filter((set) => !(set & used)) };
}

/** Every digit that some set of this many digits with this sum has, without the used ones. */
const allowed = new Map<number, number>();
function allowedIn(count: number, left: number, used: number): number {
  const key = (count * 46 + left) * 512 + used;
  let mask = allowed.get(key);
  if (mask === undefined) {
    mask = sets[count][left].reduce((all, set) => (set & used ? all : all | set), 0);
    allowed.set(key, mask);
  }
  return mask;
}

/** For each cell, the digits that both its sums allow. A filled cell has none. */
export function candidatesOf(net: Net, digits: Digits): number[] {
  const open = net.runs.map(({ cells, sum }) => {
    let [count, left, used] = [0, sum, 0];
    for (const cell of cells) {
      if (digits[cell]) {
        left -= digits[cell];
        used |= bitOf(digits[cell]);
      } else count++;
    }
    return left < 0 ? 0 : allowedIn(count, left, used);
  });
  return net.runsOf.map(([across, down], cell) => (digits[cell] ? 0 : open[across] & open[down]));
}

/** For each empty cell of a run, the digits that are left when all of them have to add up. */
function fitsOf({ empty, sets: fills }: Rest, candidates: readonly number[]): number[] {
  const fits = empty.map(() => 0);
  /** What is known about the digits left; how many there are says which cell comes next. */
  const known = new Map<number, boolean>();
  /** Whether the cells from `index` on can take exactly the digits of `left`. */
  const visit = (index: number, left: number): boolean => {
    if (index === empty.length) return true;
    const before = known.get(left);
    if (before !== undefined) return before;
    let isPossible = false;
    for (let open = left & candidates[empty[index]]; open; open &= open - 1) {
      const digit = open & -open;
      if (!visit(index + 1, left ^ digit)) continue;
      fits[index] |= digit;
      isPossible = true;
    }
    known.set(left, isPossible);
    return isPossible;
  };
  for (const set of fills) visit(0, set);
  return fits;
}

/** A digit that follows from the two sums of one cell alone. */
function simpleStep(net: Net, digits: Digits, candidates: readonly number[]): Step | null {
  let cross: Step | null = null;
  for (const [cell, mask] of candidates.entries()) {
    if (digits[cell] || !isSingle(mask)) continue;
    const step = { cell, digit: digitOf(mask) };
    const last = net.runsOf[cell].find((run) =>
      net.runs[run].cells.every((other) => other === cell || digits[other]),
    );
    if (last !== undefined) return { ...step, reason: 'last', run: last };
    cross ??= { ...step, reason: 'cross', run: net.runsOf[cell][0] };
  }
  return cross;
}

/** With more empty cells than this, looking at a whole sum is too much for most people. */
const MOST_EMPTY = 4;

/** A digit that follows from all cells of one run together, the shortest run first. */
function runStep(net: Net, digits: Digits, candidates: readonly number[]): Step | null {
  let best: { step: Step; size: number } | null = null;
  for (const run of net.runs.keys()) {
    const size = net.runs[run].cells.filter((cell) => !digits[cell]).length;
    if (!size || size > MOST_EMPTY || (best && best.size <= size)) continue;
    const rest = restOf(net, digits, run);
    const fits = fitsOf(rest, candidates);
    const index = fits.findIndex(isSingle);
    if (index < 0) continue;
    const cell = rest.empty[index];
    best = { step: { cell, digit: digitOf(fits[index]), run, reason: 'sum' }, size };
  }
  return best?.step ?? null;
}

/** The next certain digit, the easiest reason first, or null when a player would have to guess. */
export function nextStep(net: Net, digits: Digits): Step | null {
  const candidates = candidatesOf(net, digits);
  return simpleStep(net, digits, candidates) ?? runStep(net, digits, candidates);
}

/** Go on from an empty board while each step is certain. */
export function solve(net: Net, withRuns: boolean): { digits: Digits; runSteps: number } {
  const digits = net.runsOf.map(() => 0);
  let runSteps = 0;
  for (;;) {
    const candidates = candidatesOf(net, digits);
    // All cells that are certain now are filled together, which is much faster than one by one.
    let isSure = false;
    for (let cell = 0; cell < digits.length; cell++) {
      if (!isSingle(candidates[cell])) continue;
      digits[cell] = digitOf(candidates[cell]);
      isSure = true;
    }
    if (isSure) continue;
    const step = withRuns ? runStep(net, digits, candidates) : null;
    if (!step) return { digits, runSteps };
    runSteps++;
    digits[step.cell] = step.digit;
  }
}
