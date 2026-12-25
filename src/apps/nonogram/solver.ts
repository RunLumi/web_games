/** What a player knows about a square. */
export const OPEN = 0;
export const FILLED = 1;
export const CROSSED = 2;
export type Mark = typeof OPEN | typeof FILLED | typeof CROSSED;
export type Marks = readonly Mark[];
export type Clue = readonly number[];
export type Clues = { rows: readonly Clue[]; columns: readonly Clue[] };
export type Line = { isRow: boolean; index: number };

/** The runs of filled squares in a line. A line without any has the clue 0. */
export function clueOf(line: readonly boolean[]): Clue {
  const runs: number[] = [];
  line.forEach((isFilled, at) => {
    if (!isFilled) return;
    if (at > 0 && line[at - 1]) runs[runs.length - 1]++;
    else runs.push(1);
  });
  return runs.length ? runs : [0];
}

const sameClue = (one: Clue, other: Clue) =>
  one.length === other.length && one.every((run, at) => run === other[at]);

/** The squares of a line, from left to right or from top to bottom. */
export const cellsOf = (side: number, { isRow, index }: Line): readonly number[] =>
  Array.from({ length: side }, (_, at) => (isRow ? index * side + at : at * side + index));

export const linesOf = (side: number): readonly Line[] =>
  [true, false].flatMap((isRow) => Array.from({ length: side }, (_, index) => ({ isRow, index })));

export const clueFor = (clues: Clues, { isRow, index }: Line): Clue =>
  (isRow ? clues.rows : clues.columns)[index];

export function cluesOf(side: number, isFilled: readonly boolean[]): Clues {
  const read = (isRow: boolean) =>
    Array.from({ length: side }, (_, index) =>
      clueOf(cellsOf(side, { isRow, index }).map((cell) => isFilled[cell])),
    );
  return { rows: read(true), columns: read(false) };
}

/**
 * What every way to place the runs of a line agrees on, or null when none fits the marks.
 * `fits[run][at]` says whether the runs from `run` on can lie in the squares from `at` on.
 */
export function agree(clue: Clue, marks: Marks): Marks | null {
  const runs = clue[0] === 0 ? [] : clue;
  const size = marks.length;
  const canHold = (from: number, length: number) => {
    if (from + length > size) return false;
    for (let at = from; at < from + length; at++) if (marks[at] === CROSSED) return false;
    return marks[from + length] !== FILLED;
  };
  const fits = Array.from({ length: runs.length + 1 }, () => new Array<boolean>(size + 2).fill(false));
  for (let run = runs.length; run >= 0; run--) {
    for (let at = size + 1; at >= 0; at--) {
      if (at >= size) {
        fits[run][at] = run === runs.length;
        continue;
      }
      const isSkipped = marks[at] !== FILLED && fits[run][at + 1];
      const isPlaced =
        run < runs.length &&
        canHold(at, runs[run]) &&
        fits[run + 1][Math.min(size + 1, at + runs[run] + 1)];
      fits[run][at] = isSkipped || isPlaced;
    }
  }
  if (!fits[0][0]) return null;
  const canFill = new Array<boolean>(size).fill(false);
  const canCross = new Array<boolean>(size).fill(false);
  // Walk through every state that can be reached and still be finished.
  let reached = new Set([0]);
  for (let run = 0; run <= runs.length; run++) {
    const next = new Set<number>();
    const starts = new Set(reached);
    for (let at = 0; at < size; at++) {
      if (!starts.has(at) || !fits[run][at]) continue;
      if (marks[at] !== FILLED && fits[run][at + 1]) {
        canCross[at] = true;
        starts.add(at + 1);
      }
      if (run === runs.length || !canHold(at, runs[run])) continue;
      const end = at + runs[run];
      const after = Math.min(size + 1, end + 1);
      if (!fits[run + 1][after]) continue;
      for (let cell = at; cell < end; cell++) canFill[cell] = true;
      if (end < size) canCross[end] = true;
      next.add(after);
    }
    reached = next;
  }
  return marks.map((mark, at) => (canFill[at] && canCross[at] ? mark : canFill[at] ? FILLED : CROSSED));
}

/** Go on line by line, without ever trying a square out, until nothing more follows. */
export function solveByLines(side: number, clues: Clues, from?: Marks): Marks | null {
  const marks: Mark[] = from ? [...from] : new Array<Mark>(side * side).fill(OPEN);
  const waiting = [...linesOf(side)];
  const isWaiting = new Set(waiting.map(({ isRow, index }) => (isRow ? index : side + index)));
  while (waiting.length) {
    const line = waiting.shift() as Line;
    isWaiting.delete(line.isRow ? line.index : side + line.index);
    const cells = cellsOf(side, line);
    const known = agree(
      clueFor(clues, line),
      cells.map((cell) => marks[cell]),
    );
    if (!known) return null;
    cells.forEach((cell, at) => {
      if (marks[cell] === known[at]) return;
      marks[cell] = known[at];
      const key = line.isRow ? side + at : at;
      if (isWaiting.has(key)) return;
      isWaiting.add(key);
      waiting.push({ isRow: !line.isRow, index: at });
    });
  }
  return marks;
}

/** Whether the filled squares of a line are exactly what its clue asks for. */
export function isLineDone(side: number, clues: Clues, marks: Marks, line: Line): boolean {
  const filled = cellsOf(side, line).map((cell) => marks[cell] === FILLED);
  return sameClue(clueOf(filled), clueFor(clues, line));
}

/** The open squares of a finished line count as crossed, for the eye and for the hints. */
export function withDoneLines(side: number, clues: Clues, marks: Marks): Marks {
  const after = [...marks];
  for (const line of linesOf(side)) {
    if (!isLineDone(side, clues, marks, line)) continue;
    for (const cell of cellsOf(side, line)) if (after[cell] === OPEN) after[cell] = CROSSED;
  }
  return after;
}

/** Why some squares of a line are certain, from the easiest thought to the hardest. */
export const reasons = ['rest', 'fit', 'slide', 'agree'] as const;
export type Reason = (typeof reasons)[number];
export type Step = { reason: Reason; line: Line; cells: readonly number[]; isFilled: boolean };

function reasonFor(
  clue: Clue,
  known: Marks,
  cells: readonly number[],
  found: readonly number[],
): Reason {
  const total = clue.reduce((sum, run) => sum + run, 0);
  const possible = known.filter((mark) => mark !== CROSSED).length;
  if (possible === total) return 'rest';
  if (total + clue.length - 1 === known.length) return 'fit';
  // The same squares are certain even on an empty line: the runs cannot slide off them.
  const empty = agree(
    clue,
    known.map(() => OPEN),
  );
  return found.every((cell) => empty?.[cells.indexOf(cell)] === FILLED) ? 'slide' : 'agree';
}

/** The simplest thing one line tells about the marks, which must all be right. */
export function nextStep(side: number, clues: Clues, marks: Marks): Step | null {
  let best: Step | null = null;
  const rank = ({ reason, isFilled, cells }: Step) =>
    (isFilled ? 0 : 100) + reasons.indexOf(reason) * 10 - Math.min(9, cells.length);
  for (const line of linesOf(side)) {
    const cells = cellsOf(side, line);
    const known = cells.map((cell) => marks[cell]);
    const after = agree(clueFor(clues, line), known);
    if (!after) continue;
    const news = (mark: Mark) => cells.filter((_, at) => known[at] === OPEN && after[at] === mark);
    const isFilled = news(FILLED).length > 0;
    const found = news(isFilled ? FILLED : CROSSED);
    if (!found.length) continue;
    const reason = reasonFor(clueFor(clues, line), known, cells, isFilled ? found : []);
    const step: Step = { reason: isFilled ? reason : 'agree', line, cells: found, isFilled };
    if (!best || rank(step) < rank(best)) best = step;
  }
  return best;
}
