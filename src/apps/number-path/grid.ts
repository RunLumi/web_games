/**
 * The board as a graph. Edge `2 * cell` leads to the right and `2 * cell + 1` leads down; a set of
 * lines is a list with one place for each edge.
 */
export type Lines = readonly boolean[];

export type Shape = {
  size: number;
  /** 1, 2, 3 … on some cells in the order of the line, else 0. */
  numbers: readonly number[];
  /** Edges that no line may cross. */
  walls: ReadonlySet<number>;
};

/** The two cells of an edge, or null for an edge that leads off the board. */
export function cellsOf(size: number, edge: number): readonly [number, number] | null {
  const cell = edge >> 1;
  if (cell < 0 || cell >= size * size) return null;
  if (edge % 2 === 0) return cell % size < size - 1 ? [cell, cell + 1] : null;
  return cell < size * (size - 1) ? [cell, cell + size] : null;
}

/** The edge between two cells side by side, or null. */
export function edgeBetween(size: number, one: number, other: number): number | null {
  const [low, high] = one < other ? [one, other] : [other, one];
  if (high - low === size) return 2 * low + 1;
  return high - low === 1 && high % size > 0 ? 2 * low : null;
}

export type Way = { edge: number; from: number; to: number };
const tables = new Map<number, readonly (readonly Way[])[]>();

/** The edges of every cell and where they lead. */
export function waysOf(size: number) {
  const known = tables.get(size);
  if (known) return known;
  const ways: Way[][] = Array.from({ length: size * size }, () => []);
  for (let edge = 0; edge < 2 * size * size; edge++) {
    const cells = cellsOf(size, edge);
    if (!cells) continue;
    ways[cells[0]].push({ edge, from: cells[0], to: cells[1] });
    ways[cells[1]].push({ edge, from: cells[1], to: cells[0] });
  }
  tables.set(size, ways);
  return ways;
}

/** How many lines meet in each cell at the end: one at the first and the last number, else two. */
export function roomsOf({ numbers }: Pick<Shape, 'numbers'>): number[] {
  const last = Math.max(...numbers);
  return numbers.map((number) => (number === 1 || number === last ? 1 : 2));
}

/** A connected piece of line, also a cell without any. */
export type Piece = {
  /** From one end to the other. */
  cells: readonly number[];
  /** The numbers on it, in the same order. */
  numbers: readonly number[];
};

export type View = {
  /** Lines that meet in each cell. */
  degrees: readonly number[];
  pieceOf: readonly Piece[];
};

/** Lines that meet in each cell. */
const degreesOf = (size: number, lines: Lines): number[] =>
  waysOf(size).map((list) => list.reduce((sum, { edge }) => sum + Number(lines[edge]), 0));

/** Whether no cell has more lines than it may have. Check this before anything follows the lines. */
export function isWithinRooms(shape: Shape, lines: Lines): boolean {
  const rooms = roomsOf(shape);
  return degreesOf(shape.size, lines).every((degree, cell) => degree <= rooms[cell]);
}

/** Follow every piece of line. No cell may have more than two lines. Cells of a ring get no piece. */
export function viewOf({ size, numbers }: Shape, lines: Lines): View {
  const ways = waysOf(size);
  const degrees = degreesOf(size, lines);
  const pieceOf: Piece[] = [];
  for (const start of ways.keys()) {
    if (pieceOf[start] || degrees[start] > 1) continue;
    const cells = [start];
    for (let before = -1, at = start; ;) {
      const next = ways[at].find(({ edge, to }) => lines[edge] && to !== before);
      if (!next) break;
      before = at;
      at = next.to;
      cells.push(at);
    }
    const piece = { cells, numbers: cells.map((cell) => numbers[cell]).filter(Boolean) };
    for (const cell of cells) pieceOf[cell] = piece;
  }
  return { degrees, pieceOf };
}

/** Numbers along a line must follow each other, up or down. */
export const isInOrder = (numbers: readonly number[]): boolean => {
  const step = numbers[1] - numbers[0];
  return (
    numbers.length < 2 ||
    (Math.abs(step) === 1 &&
      numbers.every((number, index) => !index || number - numbers[index - 1] === step))
  );
};
