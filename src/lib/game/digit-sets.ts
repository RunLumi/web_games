/** Sets of the digits 1 to 9 as bits: the lowest bit is 1. */
export const EVERY_DIGIT = 0b1_1111_1111;
export const bitOf = (digit: number): number => 1 << (digit - 1);
export const digitsIn = (mask: number): number[] =>
  [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((digit) => mask & bitOf(digit));
export const isSingle = (mask: number): boolean => mask !== 0 && (mask & (mask - 1)) === 0;
/** The digit of a set that has only one. */
export const digitOf = (mask: number): number => 32 - Math.clz32(mask);

/** All sets of different digits, by how many there are and by their sum. */
export const setsBySum: readonly (readonly (readonly number[])[])[] = (() => {
  const table = Array.from({ length: 10 }, () => Array.from({ length: 46 }, (): number[] => []));
  for (let mask = 0; mask <= EVERY_DIGIT; mask++) {
    const digits = digitsIn(mask);
    table[digits.length][digits.reduce((sum, digit) => sum + digit, 0)].push(mask);
  }
  return table;
})();

/** For each cell, the digits that are left when all cells together have to take exactly one set. */
export function fitsOf(sets: readonly number[], candidates: readonly number[]): number[] {
  const fits = candidates.map(() => 0);
  /** What is known about the digits left; how many there are says which cell comes next. */
  const known = new Map<number, boolean>();
  /** Whether the cells from `index` on can take exactly the digits of `left`. */
  const visit = (index: number, left: number): boolean => {
    if (index === candidates.length) return true;
    const before = known.get(left);
    if (before !== undefined) return before;
    let isPossible = false;
    for (let open = left & candidates[index]; open; open &= open - 1) {
      const digit = open & -open;
      if (!visit(index + 1, left ^ digit)) continue;
      fits[index] |= digit;
      isPossible = true;
    }
    known.set(left, isPossible);
    return isPossible;
  };
  for (const set of sets) visit(0, set);
  return fits;
}
