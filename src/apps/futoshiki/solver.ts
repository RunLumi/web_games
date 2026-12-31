/** `low` holds a smaller digit than `high`; the two cells are neighbours. */
export type Sign = { low: number; high: number };
export type Net = {
  size: number;
  signs: readonly Sign[];
  /** Every row, then every column, as cells. */
  lines: readonly (readonly number[])[];
};
/** One digit for each cell, 0 while it is empty. */
export type Digits = readonly number[];
export type Reason = 'last' | 'sign' | 'place' | 'pair';
/** The next certain digit. `cells` are the other cells that show it. */
export type Step = { reason: Reason; cell: number; digit: number; cells: readonly number[] };

export const bitOf = (digit: number): number => 1 << (digit - 1);
export const everyDigit = (size: number): number => (1 << size) - 1;
export const digitsIn = (mask: number): number[] =>
  [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((digit) => mask & bitOf(digit));
const isSingle = (mask: number) => mask !== 0 && (mask & (mask - 1)) === 0;
const highest = (mask: number) => 32 - Math.clz32(mask);
const lowest = (mask: number) => highest(mask & -mask);
const isPair = (mask: number) => isSingle(mask & (mask - 1));

export const linesOf = (size: number): number[][] => {
  const places = Array.from({ length: size }, (_, index) => index);
  return [
    ...places.map((row) => places.map((column) => row * size + column)),
    ...places.map((column) => places.map((row) => row * size + column)),
  ];
};

/** For each cell, the digits that its row and column still allow. A filled cell has its own digit. */
export function freeOf({ size, lines }: Net, digits: Digits): number[] {
  const used = lines.map((line) =>
    line.reduce((all, cell) => (digits[cell] ? all | bitOf(digits[cell]) : all), 0),
  );
  return digits.map((digit, cell) =>
    digit
      ? bitOf(digit)
      : everyDigit(size) & ~(used[Math.floor(cell / size)] | used[size + (cell % size)]),
  );
}

/** The same without the digits that a sign rules out, along whole chains of signs. */
export function candidatesOf(net: Net, digits: Digits): number[] {
  const masks = freeOf(net, digits);
  for (let isChanged = true; isChanged;) {
    isChanged = false;
    for (const { low, high } of net.signs) {
      const small = masks[low] & (bitOf(highest(masks[high]) || 1) - 1);
      const large = masks[high] & ~((bitOf(lowest(masks[low]) || 9) << 1) - 1);
      if (small === masks[low] && large === masks[high]) continue;
      [masks[low], masks[high]] = [small, large];
      isChanged = true;
    }
  }
  return masks;
}

/** A digit that follows from one cell: its row, its column and its signs. */
function cellStep(net: Net, digits: Digits, masks: readonly number[]): Step | null {
  const free = freeOf(net, digits);
  const last = free.findIndex((mask, cell) => !digits[cell] && isSingle(mask));
  if (last >= 0) return { reason: 'last', cell: last, digit: highest(free[last]), cells: [] };
  const sign = masks.findIndex((mask, cell) => !digits[cell] && isSingle(mask));
  if (sign >= 0) {
    const cells = net.signs.flatMap(({ low, high }) =>
      low === sign ? [high] : high === sign ? [low] : [],
    );
    return { reason: 'sign', cell: sign, digit: highest(masks[sign]), cells };
  }
  return null;
}

/** A digit that has only one place left in a row or column. */
function placeStep(net: Net, digits: Digits, masks: readonly number[]): Step | null {
  for (const line of net.lines) {
    for (let digit = 1; digit <= net.size; digit++) {
      const fits = line.filter((cell) => masks[cell] & bitOf(digit));
      if (fits.length !== 1 || digits[fits[0]]) continue;
      const cells = line.filter((cell) => cell !== fits[0]);
      return { reason: 'place', cell: fits[0], digit, cells };
    }
  }
  return null;
}

/** Two cells of a line that share the same two digits leave only one digit for a third cell. */
function pairStep({ lines }: Net, digits: Digits, masks: readonly number[]): Step | null {
  for (const line of lines) {
    const open = line.filter((cell) => !digits[cell]);
    for (const [index, one] of open.entries()) {
      if (!isPair(masks[one])) continue;
      const two = open.slice(index + 1).find((cell) => masks[cell] === masks[one]);
      if (two === undefined) continue;
      const cell = open.find(
        (other) => other !== one && other !== two && isSingle(masks[other] & ~masks[one]),
      );
      if (cell === undefined) continue;
      const digit = highest(masks[cell] & ~masks[one]);
      return { reason: 'pair', cell, digit, cells: [one, two] };
    }
  }
  return null;
}

/** The next certain digit, the easiest reason first, or null when a player would have to guess. */
export function nextStep(net: Net, digits: Digits, withLines = true): Step | null {
  const masks = candidatesOf(net, digits);
  const step = cellStep(net, digits, masks);
  if (step || !withLines) return step;
  return placeStep(net, digits, masks) ?? pairStep(net, digits, masks);
}

/** Go on from the given digits while each step is certain. `withLines` also compares whole lines. */
export function solve(
  net: Net,
  givens: Digits,
  withLines: boolean,
): { digits: Digits; lineSteps: number } {
  const digits = [...givens];
  let lineSteps = 0;
  for (;;) {
    const step = nextStep(net, digits, withLines);
    if (!step) return { digits, lineSteps };
    if (step.reason === 'place' || step.reason === 'pair') lineSteps++;
    digits[step.cell] = step.digit;
  }
}
