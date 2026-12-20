export type Player = 0 | 1;
export type Orientation = 'horizontal' | 'vertical';
export type Edge = { orientation: Orientation; row: number; col: number };

export type GameState = {
  rows: number;
  cols: number;
  horizontal: boolean[][];
  vertical: boolean[][];
  boxes: number[][];
  scores: [number, number];
  turn: Player;
  moves: number;
  status: 'playing' | 'finished';
};

export type MoveResult = {
  state: GameState;
  claimed: number;
  nextPlayer: Player;
};

const MAX_SIDE = 6;

export function createGame(rows = 3, cols = 3): GameState {
  if (
    !Number.isInteger(rows) ||
    !Number.isInteger(cols) ||
    rows < 1 ||
    cols < 1 ||
    rows > MAX_SIDE ||
    cols > MAX_SIDE
  ) {
    throw new RangeError(`Board dimensions must be integers from 1 to ${MAX_SIDE}.`);
  }

  return {
    rows,
    cols,
    horizontal: Array.from({ length: rows + 1 }, () => Array<boolean>(cols).fill(false)),
    vertical: Array.from({ length: rows }, () => Array<boolean>(cols + 1).fill(false)),
    boxes: Array.from({ length: rows }, () => Array<number>(cols).fill(-1)),
    scores: [0, 0],
    turn: 0,
    moves: 0,
    status: 'playing',
  };
}

export function legalMoves(state: GameState): Edge[] {
  if (state.status === 'finished') return [];
  const moves: Edge[] = [];
  for (let row = 0; row <= state.rows; row++) {
    for (let col = 0; col < state.cols; col++) {
      if (!state.horizontal[row][col]) moves.push({ orientation: 'horizontal', row, col });
    }
  }
  for (let row = 0; row < state.rows; row++) {
    for (let col = 0; col <= state.cols; col++) {
      if (!state.vertical[row][col]) moves.push({ orientation: 'vertical', row, col });
    }
  }
  return moves;
}

function isBoxComplete(state: GameState, row: number, col: number): boolean {
  return (
    state.horizontal[row][col] &&
    state.horizontal[row + 1][col] &&
    state.vertical[row][col] &&
    state.vertical[row][col + 1]
  );
}

export function applyMove(state: GameState, edge: Edge): MoveResult {
  if (state.status !== 'playing') throw new Error('The game is finished.');
  if (!Number.isInteger(edge.row) || !Number.isInteger(edge.col)) {
    throw new RangeError('Move coordinates must be integers.');
  }

  const withinBounds =
    edge.orientation === 'horizontal'
      ? edge.row >= 0 && edge.row <= state.rows && edge.col >= 0 && edge.col < state.cols
      : edge.orientation === 'vertical' &&
        edge.row >= 0 &&
        edge.row < state.rows &&
        edge.col >= 0 &&
        edge.col <= state.cols;
  if (!withinBounds) throw new RangeError('Move is outside the board.');

  const alreadyDrawn =
    edge.orientation === 'horizontal'
      ? state.horizontal[edge.row][edge.col]
      : state.vertical[edge.row][edge.col];
  if (alreadyDrawn) throw new Error('That edge has already been drawn.');

  const horizontal = state.horizontal.map((line) => [...line]);
  const vertical = state.vertical.map((line) => [...line]);
  const boxes = state.boxes.map((line) => [...line]);
  if (edge.orientation === 'horizontal') horizontal[edge.row][edge.col] = true;
  else vertical[edge.row][edge.col] = true;

  const changed: GameState = { ...state, horizontal, vertical, boxes };
  const neighbors =
    edge.orientation === 'horizontal'
      ? [
          [edge.row - 1, edge.col],
          [edge.row, edge.col],
        ]
      : [
          [edge.row, edge.col - 1],
          [edge.row, edge.col],
        ];
  let claimed = 0;
  for (const [row, col] of neighbors) {
    if (
      row >= 0 &&
      col >= 0 &&
      row < state.rows &&
      col < state.cols &&
      boxes[row][col] === -1 &&
      isBoxComplete(changed, row, col)
    ) {
      boxes[row][col] = state.turn;
      claimed++;
    }
  }

  const scores: [number, number] = [...state.scores];
  scores[state.turn] += claimed;
  const moves = state.moves + 1;
  const status = scores[0] + scores[1] === state.rows * state.cols ? 'finished' : 'playing';
  const nextPlayer: Player = claimed > 0 ? state.turn : state.turn === 0 ? 1 : 0;

  return {
    state: { ...changed, scores, moves, status, turn: nextPlayer },
    claimed,
    nextPlayer,
  };
}
