/** 0 or 1, and -1 while the cell is empty. */
export type Bit = -1 | 0 | 1;
export type Bits = readonly Bit[];
export type Net = {
  size: number;
  /** Every row, then every column, as cells. */
  lines: readonly (readonly number[])[];
};
export type Reason = 'pair' | 'gap' | 'full' | 'line' | 'twin';
/** The next certain cell. `cells` are the other cells that show it. */
export type Step = { reason: Reason; cell: number; bit: Bit; cells: readonly number[] };

export const other = (bit: Bit): Bit => (bit === 0 ? 1 : 0);

export const linesOf = (size: number): number[][] => {
  const places = Array.from({ length: size }, (_, index) => index);
  return [
    ...places.map((row) => places.map((column) => row * size + column)),
    ...places.map((column) => places.map((row) => row * size + column)),
  ];
};

const known = new Map<number, readonly Bits[]>();

/** Every finished line: as many 0s as 1s, and never three of them side by side. */
export function finishedLines(size: number): readonly Bits[] {
  const found = known.get(size);
  if (found) return found;
  const grow = (line: Bits): Bits[] => {
    if (line.length === size) return [line];
    return ([0, 1] as const)
      .filter(
        (bit) =>
          line.filter((one) => one === bit).length < size / 2 &&
          !(line.at(-1) === bit && line.at(-2) === bit),
      )
      .flatMap((bit) => grow([...line, bit]));
  };
  const all = grow([]);
  known.set(size, all);
  return all;
}

/** Two of the same side by side: the cell before or after them is the other one. */
function pairStep({ size, lines }: Net, bits: Bits): Step | null {
  for (const line of lines) {
    for (let at = 0; at < size - 1; at++) {
      const bit = bits[line[at]];
      if (bit < 0 || bits[line[at + 1]] !== bit) continue;
      const free = [line[at - 1], line[at + 2]].find((cell) => bits[cell] === -1);
      if (free !== undefined) {
        return { reason: 'pair', cell: free, bit: other(bit), cells: [line[at], line[at + 1]] };
      }
    }
  }
  return null;
}

/** The same on both sides: the cell between them is the other one. */
function gapStep({ size, lines }: Net, bits: Bits): Step | null {
  for (const line of lines) {
    for (let at = 1; at < size - 1; at++) {
      const bit = bits[line[at - 1]];
      if (bit < 0 || bits[line[at]] >= 0 || bits[line[at + 1]] !== bit) continue;
      const cells = [line[at - 1], line[at + 1]];
      return { reason: 'gap', cell: line[at], bit: other(bit), cells };
    }
  }
  return null;
}

/** A line that has all of its 0s or all of its 1s: the rest is the other one. */
function fullStep({ size, lines }: Net, bits: Bits): Step | null {
  for (const line of lines) {
    let [zeros, ones, free] = [0, 0, -1];
    for (const cell of line) {
      if (bits[cell] === 0) zeros++;
      else if (bits[cell] === 1) ones++;
      else if (free < 0) free = cell;
    }
    if (free < 0 || Math.max(zeros, ones) < size / 2) continue;
    const bit: Bit = zeros > ones ? 0 : 1;
    const cells = line.filter((cell) => bits[cell] === bit);
    return { reason: 'full', cell: free, bit: other(bit), cells };
  }
  return null;
}

/** Every way to finish a line looks at the whole line, and at the finished lines beside it. */
function lineStep({ size, lines }: Net, bits: Bits): Step | null {
  const all = finishedLines(size);
  let best: { ways: number; step: Step } | null = null;
  let twin: Step | null = null;
  for (const [index, line] of lines.entries()) {
    const open = [...line.keys()].filter((at) => bits[line[at]] < 0);
    if (!open.length) continue;
    const ways = all.filter((way) => line.every((cell, at) => bits[cell] < 0 || bits[cell] === way[at]));
    if (best && best.ways <= ways.length) continue;
    const sure = open.find((at) => ways.every((way) => way[at] === ways[0][at]));
    if (ways.length && sure !== undefined) {
      const cells = line.filter((cell) => bits[cell] >= 0);
      const step: Step = { reason: 'line', cell: line[sure], bit: ways[0][sure], cells };
      best = { ways: ways.length, step };
      continue;
    }
    if (best || twin) continue;
    const beside = lines.filter(
      (_, at) => at !== index && Math.floor(at / size) === Math.floor(index / size),
    );
    const twinOf = (way: Bits) =>
      beside.find((cells) => cells.every((cell, at) => bits[cell] === way[at]));
    for (const at of open) {
      for (const bit of [0, 1] as const) {
        const twins = ways.filter((way) => way[at] === bit).map(twinOf);
        // Only when every way leads to the same finished line can one line be shown as the reason.
        if (!twins[0] || !twins.every((cells) => cells === twins[0])) continue;
        twin ??= { reason: 'twin', cell: line[at], bit: other(bit), cells: twins[0] };
      }
    }
  }
  return best?.step ?? twin;
}

/** The next certain cell, the easiest reason first, or null when a player would have to guess. */
export function nextStep(net: Net, bits: Bits, withLines = true): Step | null {
  return (
    pairStep(net, bits) ??
    gapStep(net, bits) ??
    fullStep(net, bits) ??
    (withLines ? lineStep(net, bits) : null)
  );
}

/**
 * Whether steps of every kind finish the board. It finds what `solve` finds, whole lines at a time,
 * because making one puzzle asks this a hundred times.
 */
export function isSolvable({ size, lines }: Net, givens: Bits): boolean {
  const all = finishedLines(size).map((line) => line.reduce<number>((sum, bit) => sum * 2 + bit, 0));
  const bits = [...givens];
  const every = 2 ** size - 1;
  /** Each line as the places of its 0s and of its 1s. */
  const read = (line: readonly number[]): [number, number] => {
    let [zeros, ones] = [0, 0];
    for (const cell of line) {
      zeros = zeros * 2 + (bits[cell] === 0 ? 1 : 0);
      ones = ones * 2 + (bits[cell] === 1 ? 1 : 0);
    }
    return [zeros, ones];
  };
  for (let isChanged = true; isChanged;) {
    isChanged = false;
    const now = lines.map(read);
    for (const [index, line] of lines.entries()) {
      const [zeros, ones] = read(line);
      const open = every & ~(zeros | ones);
      if (!open) continue;
      const ways = all.filter((way) => (way & zeros) === 0 && (way & ones) === ones);
      const isFinished = (way: number) =>
        now.some(
          ([, twin], at) =>
            at !== index &&
            Math.floor(at / size) === Math.floor(index / size) &&
            twin === way &&
            (now[at][0] | twin) === every,
        );
      for (const [at, cell] of line.entries()) {
        const place = 2 ** (size - 1 - at);
        if (!(open & place)) continue;
        for (const bit of [0, 1] as const) {
          const same = ways.filter((way) => (way & place ? 1 : 0) === bit);
          if (same.length > 1 || (same.length === 1 && !isFinished(same[0]))) continue;
          bits[cell] = other(bit);
          isChanged = true;
          break;
        }
      }
    }
  }
  return bits.every((bit) => bit >= 0);
}

/** Go on from the given cells while each step is certain. `withLines` also compares whole lines. */
export function solve(net: Net, givens: Bits, withLines: boolean): { bits: Bits; lineSteps: number } {
  const bits = [...givens];
  let lineSteps = 0;
  for (;;) {
    const step = nextStep(net, bits, withLines);
    if (!step) return { bits, lineSteps };
    if (step.reason === 'line' || step.reason === 'twin') lineSteps++;
    bits[step.cell] = step.bit;
  }
}
