export type HexCell = { q: number; r: number };
export type GameStatus = 'playing' | 'won' | 'lost';

export type GameState = {
  version: 1;
  seed: number;
  radius: number;
  runner: number;
  blocked: number[];
  moves: number;
  status: GameStatus;
};

export const MIN_RADIUS = 3;
export const MAX_RADIUS = 5;
export const DEFAULT_RADIUS = 3;

/** Share of cells walled off at the start. With none, the default board cannot be won. */
const STARTING_WALL_SHARE = 0.22;
/** Positions examined before a starting layout is given up in favour of the next one. */
const LAYOUT_SEARCH_LIMIT = 150;
const LAYOUTS_PER_WALL_COUNT = 10;

const directions: readonly HexCell[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

function validateRadius(radius: number) {
  if (!Number.isInteger(radius) || radius < MIN_RADIUS || radius > MAX_RADIUS) {
    throw new RangeError(`Board radius must be an integer from ${MIN_RADIUS} to ${MAX_RADIUS}.`);
  }
}

type Board = { cells: readonly HexCell[]; neighbors: readonly (readonly number[])[] };
const boards = new Map<number, Board>();

/** Each board size is worked out once, because the layout search reads it at every position. */
function getBoard(radius: number): Board {
  const known = boards.get(radius);
  if (known) return known;
  const cells = buildCells(radius);
  const neighbors = cells.map((from) =>
    directions
      .map(({ q, r }) => cells.findIndex((cell) => cell.q === from.q + q && cell.r === from.r + r))
      .filter((index) => index >= 0),
  );
  const board = { cells, neighbors };
  boards.set(radius, board);
  return board;
}

export function getBoardCells(radius = DEFAULT_RADIUS): HexCell[] {
  return getBoard(radius).cells.map((cell) => ({ ...cell }));
}

function buildCells(radius: number): HexCell[] {
  validateRadius(radius);
  const cells: HexCell[] = [];
  for (let r = -radius; r <= radius; r++) {
    const qMin = Math.max(-radius, -r - radius);
    const qMax = Math.min(radius, radius - r);
    for (let q = qMin; q <= qMax; q++) cells.push({ q, r });
  }
  return cells;
}

export function isBoundaryCell(cell: HexCell, radius: number): boolean {
  return Math.max(Math.abs(cell.q), Math.abs(cell.r), Math.abs(cell.q + cell.r)) === radius;
}

export function getNeighborIndices(cellIndex: number, radius = DEFAULT_RADIUS): number[] {
  const { cells, neighbors } = getBoard(radius);
  if (!Number.isInteger(cellIndex) || cellIndex < 0 || cellIndex >= cells.length) {
    throw new RangeError('Cell index is outside the board.');
  }
  return [...neighbors[cellIndex]];
}

function tieRank(seed: number, moves: number, from: number, to: number): number {
  let value =
    (seed ^
      Math.imul(moves + 1, 0x9e3779b1) ^
      Math.imul(from + 1, 0x85ebca6b) ^
      Math.imul(to + 1, 0xc2b2ae35)) >>>
    0;
  value ^= value >>> 16;
  value = Math.imul(value, 0x7feb352d);
  value ^= value >>> 15;
  value = Math.imul(value, 0x846ca68b);
  return (value ^ (value >>> 16)) >>> 0;
}

function validateState(state: GameState) {
  if (
    !state ||
    state.version !== 1 ||
    !Number.isInteger(state.seed) ||
    state.seed < 0 ||
    state.seed > 0xffff_ffff ||
    !['playing', 'won', 'lost'].includes(state.status) ||
    !Number.isInteger(state.moves) ||
    state.moves < 0
  ) {
    throw new RangeError('Game state is invalid.');
  }
  const { cells } = getBoard(state.radius);
  if (!Number.isInteger(state.runner) || state.runner < 0 || state.runner >= cells.length) {
    throw new RangeError('Runner position is outside the board.');
  }
  if (!Array.isArray(state.blocked)) throw new RangeError('Blocked cells are invalid.');
  const blocked = new Set<number>();
  for (const index of state.blocked) {
    if (!Number.isInteger(index) || index < 0 || index >= cells.length || index === state.runner) {
      throw new RangeError('A blocked cell is outside the board or contains the runner.');
    }
    if (blocked.has(index)) throw new RangeError('Blocked cells must be unique.');
    blocked.add(index);
  }
  if (state.status === 'playing' && isBoundaryCell(cells[state.runner], state.radius)) {
    throw new RangeError('An escaped runner cannot be in a playing state.');
  }
  return cells;
}

/** Start a round on a seeded board whose walls leave at least one winning play. */
export function createGame(seed: number, radius = DEFAULT_RADIUS): GameState {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffff_ffff) {
    throw new RangeError('Seed must be an unsigned 32-bit integer.');
  }
  const cells = getBoardCells(radius);
  const runner = cells.findIndex((cell) => cell.q === 0 && cell.r === 0);
  const open = cells.map((_, index) => index).filter((index) => index !== runner);
  const wallCount = Math.round(cells.length * STARTING_WALL_SHARE);
  const layouts = LAYOUTS_PER_WALL_COUNT * (open.length - wallCount);

  for (let layout = 0; layout < layouts; layout++) {
    const blocked = open
      .map((index) => ({ index, rank: tieRank(seed, layout, runner, index) }))
      .sort((a, b) => a.rank - b.rank)
      .slice(0, wallCount + Math.floor(layout / LAYOUTS_PER_WALL_COUNT))
      .map(({ index }) => index)
      .sort((a, b) => a - b);
    const state: GameState = { version: 1, seed, radius, runner, blocked, moves: 0, status: 'playing' };
    const startsTrapped = getRunnerNextStep(state) === null;
    if (!startsTrapped && findWinningBlocks(state, LAYOUT_SEARCH_LIMIT)) return state;
  }
  throw new Error('No winnable board was found.');
}

/** Find the first step on a seeded shortest path from the runner to any board edge. */
export function getRunnerNextStep(state: GameState): number | null {
  const cells = validateState(state);
  const blocked = new Set(state.blocked);
  const visited = new Map<number, number | null>([[state.runner, null]]);
  const queue = [state.runner];
  let target: number | undefined;

  for (let cursor = 0; cursor < queue.length; cursor++) {
    const current = queue[cursor];
    if (current !== state.runner && isBoundaryCell(cells[current], state.radius)) {
      target = current;
      break;
    }
    const neighbors = getNeighborIndices(current, state.radius).sort(
      (left, right) =>
        tieRank(state.seed, state.moves, current, left) -
        tieRank(state.seed, state.moves, current, right),
    );
    for (const neighbor of neighbors) {
      if (blocked.has(neighbor) || visited.has(neighbor)) continue;
      visited.set(neighbor, current);
      queue.push(neighbor);
    }
  }

  if (target === undefined) return null;
  let next = target;
  let previous = visited.get(next);
  while (previous !== state.runner) {
    next = previous!;
    previous = visited.get(next);
  }
  return next;
}

export function applyBlock(state: GameState, cellIndex: number): GameState {
  const cells = validateState(state);
  if (state.status !== 'playing') throw new Error('The round is finished.');
  if (!Number.isInteger(cellIndex) || cellIndex < 0 || cellIndex >= cells.length) {
    throw new RangeError('Cell index is outside the board.');
  }
  if (cellIndex === state.runner) throw new Error('The runner cannot be blocked.');
  if (state.blocked.includes(cellIndex)) throw new Error('That cell is already blocked.');

  const blocked = [...state.blocked, cellIndex].sort((a, b) => a - b);
  const base: GameState = { ...state, blocked, moves: state.moves + 1 };
  const nextRunner = getRunnerNextStep(base);
  if (nextRunner === null) return { ...base, status: 'won' };
  return {
    ...base,
    runner: nextRunner,
    status: isBoundaryCell(cells[nextRunner], state.radius) ? 'lost' : 'playing',
  };
}

/**
 * Find blocks that trap the runner, or null when none are found. The search is complete unless it
 * examines more than `limit` positions.
 */
export function findWinningBlocks(start: GameState, limit = Number.POSITIVE_INFINITY): number[] | null {
  const allCells = getBoardCells(start.radius).map((_, index) => index);
  const seen = new Set<string>();

  function search(state: GameState): number[] | null {
    if (state.status === 'won') return [];
    const key = `${state.runner}:${state.blocked}`;
    if (state.status === 'lost' || seen.has(key) || seen.size >= limit) return null;
    seen.add(key);
    // Cells near the runner matter most, so try them before the rest of the board.
    const candidates = new Set([
      getRunnerNextStep(state),
      ...getNeighborIndices(state.runner, state.radius),
      ...allCells,
    ]);
    for (const cell of candidates) {
      if (cell === null || cell === state.runner || state.blocked.includes(cell)) continue;
      const rest = search(applyBlock(state, cell));
      if (rest) return [cell, ...rest];
    }
    return null;
  }

  return search(start);
}
