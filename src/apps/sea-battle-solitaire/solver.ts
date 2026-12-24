/** What is known about a square. */
export const UNKNOWN = 0;
export const WATER = 1;
export const SHIP = 2;
export type Mark = typeof UNKNOWN | typeof WATER | typeof SHIP;

/** A square shown from the start. `up` is the upper end of a ship, so the ship goes on below it. */
export const pieces = ['water', 'single', 'up', 'down', 'left', 'right', 'middle'] as const;
export type Piece = (typeof pieces)[number];
export type Given = { cell: number; piece: Piece };

/** Everything printed on the puzzle, and nothing about the answer. */
export type Clues = {
  size: number;
  /** Ship lengths, longest first. */
  fleet: readonly number[];
  rows: readonly number[];
  columns: readonly number[];
  givens: readonly Given[];
};

export const reasons = ['full', 'need', 'corner', 'shape', 'fleet', 'try'] as const;
export type Reason = (typeof reasons)[number];
/** One deduction: these squares must hold this mark, because of those squares. */
export type Step = { reason: Reason; mark: Mark; cells: number[]; because: number[] };
/** How far to think: 1 counts and neighbours, 2 also the ships still missing, 3 also "what if". */
export type Reach = 1 | 2 | 3;

type Marks = readonly Mark[];

export type Lines = { cells: number[]; count: number }[];

export function linesOf({ size, rows, columns }: Clues): Lines {
  const indexes = Array.from({ length: size }, (_, index) => index);
  return [
    ...rows.map((count, row) => ({ cells: indexes.map((column) => row * size + column), count })),
    ...columns.map((count, column) => ({ cells: indexes.map((row) => row * size + column), count })),
  ];
}

/** The square this many rows and columns away, or -1 outside the sea. */
export function near(size: number, cell: number, down: number, right: number): number {
  const row = Math.floor(cell / size) + down;
  const column = (cell % size) + right;
  return row < 0 || column < 0 || row >= size || column >= size ? -1 : row * size + column;
}

const cornerWays = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
] as const;
const sideWays = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

const around = (size: number, cell: number, ways: readonly (readonly [number, number])[]) =>
  ways.map(([down, right]) => near(size, cell, down, right)).filter((other) => other >= 0);

export const cornersOf = (size: number, cell: number) => around(size, cell, cornerWays);
export const sidesOf = (size: number, cell: number) => around(size, cell, sideWays);

const ofMark = (cells: readonly number[], marks: Marks, mark: Mark) =>
  cells.filter((cell) => marks[cell] === mark);

/** Straight groups of ship squares as they are marked now. A lone square is a group of one. */
export function runsOf(size: number, marks: Marks): number[][] {
  const isShip = (cell: number) => cell >= 0 && marks[cell] === SHIP;
  const runs: number[][] = [];
  marks.forEach((mark, cell) => {
    if (mark !== SHIP || isShip(near(size, cell, 0, -1)) || isShip(near(size, cell, -1, 0))) return;
    const isDown = isShip(near(size, cell, 1, 0));
    const run = [cell];
    for (;;) {
      const next = near(size, run[run.length - 1], isDown ? 1 : 0, isDown ? 0 : 1);
      if (!isShip(next)) break;
      run.push(next);
    }
    runs.push(run);
  });
  return runs;
}

/** A ship is whole once every square beside it is known to be water. */
const isWhole = (size: number, run: readonly number[], marks: Marks) =>
  run.every((cell) => sidesOf(size, cell).every((side) => marks[side] !== UNKNOWN));

/** The fleet without the ships that are whole, or null when there is one ship too many. */
export function missingShips(clues: Clues, marks: Marks): number[] | null {
  const missing = [...clues.fleet];
  for (const run of runsOf(clues.size, marks)) {
    if (!isWhole(clues.size, run, marks)) continue;
    const index = missing.indexOf(run.length);
    if (index < 0) return null;
    missing.splice(index, 1);
  }
  return missing;
}

type Board = {
  clues: Clues;
  lines: Lines;
  pieceAt: ReadonlyMap<number, Piece>;
  /** Every straight place for each ship length, with the squares around it. */
  places: ReadonlyMap<number, readonly { cells: readonly number[]; rim: readonly number[] }[]>;
};

const placesBySize = new Map<string, Board['places']>();

function allPlaces(size: number, fleet: readonly number[]): Board['places'] {
  const key = `${size}:${fleet.join()}`;
  const known = placesBySize.get(key);
  if (known) return known;
  const places = new Map(
    [...new Set(fleet)].map((length) => {
      const found: { cells: number[]; rim: number[] }[] = [];
      for (const isDown of length === 1 ? [false] : [false, true]) {
        for (let start = 0; start < size * size; start++) {
          const cells = Array.from({ length }, (_, step) =>
            near(size, start, isDown ? step : 0, isDown ? 0 : step),
          );
          if (cells.includes(-1)) continue;
          const rim = new Set(
            cells.flatMap((cell) => [...cornersOf(size, cell), ...sidesOf(size, cell)]),
          );
          for (const cell of cells) rim.delete(cell);
          found.push({ cells, rim: [...rim] });
        }
      }
      return [length, found] as const;
    }),
  );
  placesBySize.set(key, places);
  return places;
}

function boardOf(clues: Clues): Board {
  return {
    clues,
    lines: linesOf(clues),
    pieceAt: new Map(clues.givens.map(({ cell, piece }) => [cell, piece])),
    places: allPlaces(clues.size, clues.fleet),
  };
}

export function pieceIn(size: number, ship: readonly number[], cell: number): Piece {
  if (ship.length === 1) return 'single';
  const isDown = ship[1] - ship[0] === size;
  if (cell === ship[0]) return isDown ? 'up' : 'left';
  if (cell === ship[ship.length - 1]) return isDown ? 'down' : 'right';
  return 'middle';
}

/** Where a missing ship of this length can still lie. */
function openPlaces({ clues, lines, pieceAt, places }: Board, marks: Marks, length: number) {
  const { size } = clues;
  const room = lines.map(({ cells, count }) => count - ofMark(cells, marks, SHIP).length);
  return (places.get(length) ?? []).filter(({ cells, rim }) => {
    if (cells.some((cell) => marks[cell] === WATER)) return false;
    if (rim.some((cell) => marks[cell] === SHIP)) return false;
    const added = ofMark(cells, marks, UNKNOWN);
    // A ship that is whole already is not a missing one.
    if (!added.length && isWhole(size, cells, marks)) return false;
    const isDown = length > 1 && cells[1] - cells[0] === size;
    const along = isDown ? size + (cells[0] % size) : Math.floor(cells[0] / size);
    if (added.length > room[along]) return false;
    if (added.some((cell) => room[isDown ? Math.floor(cell / size) : size + (cell % size)] < 1)) {
      return false;
    }
    return cells.every((cell) => {
      const piece = pieceAt.get(cell);
      return !piece || piece === pieceIn(size, cells, cell);
    });
  });
}

const sharedBy = (places: readonly { cells: readonly number[] }[]) =>
  places.length
    ? places[0].cells.filter((cell) => places.every(({ cells }) => cells.includes(cell)))
    : [];

function stepFromPieces({ clues: { size }, pieceAt }: Board, marks: Marks): Step | null {
  const goesOn = { up: [1, 0], down: [-1, 0], left: [0, 1], right: [0, -1] } as const;
  for (const [cell, piece] of pieceAt) {
    if (piece === 'water') continue;
    let ship: number[] = [];
    let water: number[] = [];
    if (piece === 'middle') {
      const [above, below, before, after] = sideWays.map(([down, right]) =>
        near(size, cell, down, right),
      );
      const axes = [
        [above, below],
        [before, after],
      ];
      const isBlocked = (axis: number[]) => axis.some((side) => side < 0 || marks[side] === WATER);
      const isUsed = (axis: number[]) => axis.some((side) => side >= 0 && marks[side] === SHIP);
      const index = axes.findIndex((axis, at) => isUsed(axis) || isBlocked(axes[1 - at]));
      if (index < 0) continue;
      ship = axes[index];
      water = axes[1 - index];
    } else {
      if (piece !== 'single') {
        const [down, right] = goesOn[piece];
        ship = [near(size, cell, down, right)];
      }
      water = sidesOf(size, cell).filter((side) => !ship.includes(side));
    }
    for (const [mark, cells] of [
      [SHIP, ship],
      [WATER, water],
    ] as const) {
      const open = cells.filter((side) => side >= 0 && marks[side] === UNKNOWN);
      if (open.length) return { reason: 'shape', mark, cells: open, because: [cell] };
    }
  }
  return null;
}

function stepFromCounts({ lines }: Board, marks: Marks): Step | null {
  for (const { cells, count } of lines) {
    const open = ofMark(cells, marks, UNKNOWN);
    if (!open.length) continue;
    const ships = ofMark(cells, marks, SHIP).length;
    if (ships === count) return { reason: 'full', mark: WATER, cells: open, because: cells };
    if (ships + open.length === count) {
      return { reason: 'need', mark: SHIP, cells: open, because: cells };
    }
  }
  return null;
}

function stepFromCorners({ clues: { size } }: Board, marks: Marks): Step | null {
  for (let cell = 0; cell < marks.length; cell++) {
    if (marks[cell] !== SHIP) continue;
    const open = ofMark(cornersOf(size, cell), marks, UNKNOWN);
    if (open.length) return { reason: 'corner', mark: WATER, cells: open, because: [cell] };
  }
  return null;
}

function stepFromFleet(board: Board, marks: Marks): Step | null {
  const { clues } = board;
  const missing = missingShips(clues, marks);
  if (!missing?.length) return null;
  const longest = missing[0];
  const open = openPlaces(board, marks, longest);
  const needed = missing.filter((length) => length === longest).length;
  const certain = open.length === needed ? open.flatMap(({ cells }) => cells) : sharedBy(open);
  const ship = [...new Set(ofMark(certain, marks, UNKNOWN))];
  if (ship.length) return { reason: 'fleet', mark: SHIP, cells: ship, because: ship };

  // A ship that is found in part must still become one of the missing ships.
  const runs = runsOf(clues.size, marks).filter((run) => !isWhole(clues.size, run, marks));
  if (!runs.length) return null;
  const places = [...new Set(missing)].flatMap((length) => openPlaces(board, marks, length));
  for (const run of runs) {
    const fitting = places.filter(({ cells }) => run.every((cell) => cells.includes(cell)));
    if (!fitting.length) continue;
    const more = ofMark(sharedBy(fitting), marks, UNKNOWN);
    if (more.length) return { reason: 'fleet', mark: SHIP, cells: more, because: run };
    const sides = new Set(run.flatMap((cell) => sidesOf(clues.size, cell)));
    const water = ofMark([...sides], marks, UNKNOWN).filter(
      (side) => !fitting.some(({ cells }) => cells.includes(side)),
    );
    if (water.length) return { reason: 'fleet', mark: WATER, cells: water, because: run };
  }
  return null;
}

/** Whether a row or column has too many ship squares, or too little room for them. */
const breaksCounts = ({ lines }: Board, marks: Marks): boolean =>
  lines.some(({ cells, count }) => {
    let [ships, open] = [0, 0];
    for (const cell of cells) {
      if (marks[cell] === SHIP) ships++;
      else if (marks[cell] === UNKNOWN) open++;
    }
    return ships > count || ships + open < count;
  });

/** Whether these marks already break a rule, so that no answer can hold them. */
function isBroken(board: Board, marks: Marks): boolean {
  const { clues, pieceAt } = board;
  if (breaksCounts(board, marks)) return true;
  for (let cell = 0; cell < marks.length; cell++) {
    if (marks[cell] !== SHIP) continue;
    if (cornersOf(clues.size, cell).some((corner) => marks[corner] === SHIP)) return true;
  }
  for (const run of runsOf(clues.size, marks)) {
    if (run.length > clues.fleet[0]) return true;
    if (!isWhole(clues.size, run, marks)) continue;
    for (const cell of run) {
      const piece = pieceAt.get(cell);
      if (piece && piece !== pieceIn(clues.size, run, cell)) return true;
    }
  }
  const missing = missingShips(clues, marks);
  if (!missing) return true;
  if (!missing.length) return false;
  const needed = missing.filter((length) => length === missing[0]).length;
  return openPlaces(board, marks, missing[0]).length < needed;
}

const put = (marks: Marks, cells: readonly number[], mark: Mark): Mark[] => {
  const next = [...marks];
  for (const cell of cells) next[cell] = mark;
  return next;
};

function plainStep(board: Board, marks: Marks, reach: 1 | 2): Step | null {
  return (
    stepFromCounts(board, marks) ??
    stepFromPieces(board, marks) ??
    stepFromCorners(board, marks) ??
    (reach > 1 ? stepFromFleet(board, marks) : null)
  );
}

/** Follow one guess until it breaks a rule or says nothing more. */
function leadsNowhere(board: Board, marks: Marks, cell: number, mark: Mark): boolean {
  let current: Mark[] = put(marks, [cell], mark);
  for (;;) {
    if (breaksCounts(board, current)) return true;
    const step = plainStep(board, current, 1);
    // The fleet takes longest to check, so it comes last.
    if (!step) return isBroken(board, current);
    current = put(current, step.cells, step.mark);
  }
}

function stepFromTrying(board: Board, marks: Marks): Step | null {
  for (let cell = 0; cell < marks.length; cell++) {
    if (marks[cell] !== UNKNOWN) continue;
    for (const [guess, truth] of [
      [SHIP, WATER],
      [WATER, SHIP],
    ] as const) {
      if (leadsNowhere(board, marks, cell, guess)) {
        return { reason: 'try', mark: truth, cells: [cell], because: [cell] };
      }
    }
  }
  return null;
}

/** The simplest next deduction, or null when nothing follows at this reach. */
export function nextStep(clues: Clues, marks: Marks, reach: Reach = 3): Step | null {
  const board = boardOf(clues);
  return plainStep(board, marks, 1) ?? stepOf(board, marks, reach);
}

const stepOf = (board: Board, marks: Marks, reach: Reach): Step | null =>
  plainStep(board, marks, reach === 1 ? 1 : 2) ?? (reach === 3 ? stepFromTrying(board, marks) : null);

export function startMarks({ size, givens }: Clues): Mark[] {
  const marks = Array.from({ length: size * size }, (): Mark => UNKNOWN);
  for (const { cell, piece } of givens) marks[cell] = piece === 'water' ? WATER : SHIP;
  return marks;
}

/**
 * Fill in all that follows. Every step holds in every answer, so a full sea is the only answer.
 * It stops early when the clues contradict each other.
 */
export function deduce(clues: Clues, reach: Reach, from: Marks = startMarks(clues)): Mark[] {
  const board = boardOf(clues);
  let marks = [...from];
  for (;;) {
    const step = stepOf(board, marks, reach);
    if (!step) return marks;
    marks = put(marks, step.cells, step.mark);
  }
}

export const isFull = (marks: Marks): boolean => !marks.includes(UNKNOWN);
/** True when a full sea keeps every rule. */
export const isAnswer = (clues: Clues, marks: Marks): boolean =>
  isFull(marks) && !isBroken(boardOf(clues), marks);
