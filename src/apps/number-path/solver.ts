import {
  cellsOf,
  roomsOf,
  viewOf,
  waysOf,
  type Lines,
  type Piece,
  type Shape,
  type View,
  type Way,
} from './grid.ts';

/**
 * Why a square can only go on in certain ways:
 * `ways`: walls, the edge and finished squares leave no others;
 * `early`: others would close a ring, or join both ends while squares are left over;
 * `order`: others would meet a number that is not next;
 * `trap`: others would leave another square with too few ways.
 */
export type Reason = 'ways' | 'early' | 'order' | 'trap';
export type Step = {
  reason: Reason;
  cell: number;
  /** Lines that are certain. */
  edges: readonly number[];
  /** Squares that would be stuck otherwise. */
  because: readonly number[];
};

type Block = 'wall' | 'full' | 'early' | 'order';

/** Whether two pieces that are in order stay so when `from` and `to`, an end of each, are joined. */
function isJoinInOrder(one: Piece, from: number, other: Piece, to: number): boolean {
  const [before, after] = [one.numbers, other.numbers];
  if (!before.length || !after.length) return true;
  const isForward = one.cells.at(-1) === from;
  const isOnward = other.cells[0] === to;
  const near = before.at(isForward ? -1 : 0)!;
  const next = after.at(isOnward ? 0 : -1)!;
  const step = next - near;
  if (step !== 1 && step !== -1) return false;
  return (
    (before.length < 2 || near - before.at(isForward ? -2 : 1)! === step) &&
    (after.length < 2 || after.at(isOnward ? 1 : -2)! - next === step)
  );
}

/** Why no line can be drawn here, seen from the lines on the board, or null. */
function blockOf(shape: Shape, view: View, rooms: readonly number[], way: Way): Block | null {
  const { edge, from, to } = way;
  if (shape.walls.has(edge)) return 'wall';
  if (view.degrees[from] >= rooms[from] || view.degrees[to] >= rooms[to]) return 'full';
  const [one, other] = [view.pieceOf[from], view.pieceOf[to]];
  if (one === other) return 'early';
  if (!isJoinInOrder(one, from, other, to)) return 'order';
  if (one.cells.length + other.cells.length === rooms.length) return null;
  // Both ends of the whole line are the two cells with room for one line only.
  const isEnd = ({ cells }: Piece) => rooms[cells[0]] === 1 || rooms[cells.at(-1)!] === 1;
  return isEnd(one) && isEnd(other) ? 'early' : null;
}

/** For each cell, the edges that are still possible, and the reasons for the others. */
function choicesOf(shape: Shape, lines: Lines, view: View, rooms: readonly number[]) {
  const blocks = new Map<number, Block | null>();
  return waysOf(shape.size).map((ways, cell) => {
    const need = rooms[cell] - view.degrees[cell];
    const open: number[] = [];
    const why = new Set<Block>();
    if (!need) return { need, open, why };
    for (const way of ways) {
      const { edge } = way;
      if (lines[edge]) continue;
      if (!blocks.has(edge)) blocks.set(edge, blockOf(shape, view, rooms, way));
      const block = blocks.get(edge)!;
      if (block) why.add(block);
      else open.push(edge);
    }
    return { need, open, why };
  });
}

const turned = ({ cells, numbers }: Piece): Piece => ({
  cells: cells.toReversed(),
  numbers: numbers.toReversed(),
});

const ranks: readonly Reason[] = ['ways', 'early', 'order', 'trap'];

/** The square that would be stuck after this line, or null. Only squares near it can be. */
function victimOf(
  shape: Shape,
  lines: Lines,
  view: View,
  rooms: readonly number[],
  edge: number,
): number | null {
  const [from, to] = cellsOf(shape.size, edge)!;
  const [one, other] = [view.pieceOf[from], view.pieceOf[to]];
  const before = one.cells.at(-1) === from ? one : turned(one);
  const after = other.cells[0] === to ? other : turned(other);
  const piece = {
    cells: [...before.cells, ...after.cells],
    numbers: [...before.numbers, ...after.numbers],
  };
  const degrees = [...view.degrees];
  degrees[from]++;
  degrees[to]++;
  const pieceOf = [...view.pieceOf];
  for (const cell of piece.cells) pieceOf[cell] = piece;
  const then = { degrees, pieceOf };
  const ways = waysOf(shape.size);
  const near = new Set([from, to, piece.cells[0], piece.cells.at(-1)!]);
  for (const cell of [...near]) for (const way of ways[cell]) near.add(way.to);
  for (const cell of near) {
    let need = rooms[cell] - degrees[cell];
    for (const way of ways[cell]) {
      if (need <= 0) break;
      if (lines[way.edge] || way.edge === edge) continue;
      if (!blockOf(shape, then, rooms, way)) need--;
    }
    if (need > 0) return cell;
  }
  return null;
}

/**
 * Every step that is certain now, seen only from the lines on the board. Looking ahead is slow, so
 * with `isOneEnough` it ends at the first step it finds.
 */
function stepsOf(
  shape: Shape,
  lines: Lines,
  isHard: boolean,
  isOneEnough = false,
): { steps: Step[]; view: View } {
  const rooms = roomsOf(shape);
  const view = viewOf(shape, lines);
  const choices = choicesOf(shape, lines, view, rooms);
  const steps: Step[] = [];
  for (const [cell, { need, open, why }] of choices.entries()) {
    if (!need || open.length !== need) continue;
    const reason = why.has('order') ? 'order' : why.has('early') ? 'early' : 'ways';
    steps.push({ reason, cell, edges: open, because: [] });
  }
  if (steps.length || !isHard) return { steps, view };
  const victims = new Map<number, number | null>();
  for (const [cell, { need, open }] of choices.entries()) {
    if (!need) continue;
    const because = new Set<number>();
    const edges = open.filter((edge) => {
      if (!victims.has(edge)) victims.set(edge, victimOf(shape, lines, view, rooms, edge));
      const victim = victims.get(edge)!;
      if (victim !== null) because.add(victim);
      return victim === null;
    });
    if (edges.length === need) steps.push({ reason: 'trap', cell, edges, because: [...because] });
    if (isOneEnough && steps.length) break;
  }
  return { steps, view };
}

/**
 * The easiest certain step from the lines on the board, which must all be right. Nothing else is
 * remembered, so a player can see every reason. `isHard` allows looking one line ahead.
 */
export function nextStep(shape: Shape, lines: Lines, isHard: boolean): Step | null {
  const { steps, view } = stepsOf(shape, lines, isHard);
  // Going on with a line that is there is easier to follow than a new piece.
  const cost = ({ reason, cell }: Step) => 2 * ranks.indexOf(reason) - Math.sign(view.degrees[cell]);
  return steps.reduce<Step | null>(
    (best, step) => (best && cost(best) <= cost(step) ? best : step),
    null,
  );
}

/** Go as far as certain steps lead. `traps` counts the rounds that had to look ahead. */
export function solve(shape: Shape, start: Lines, isHard: boolean): { lines: Lines; traps: number } {
  const lines = [...start];
  let traps = 0;
  for (;;) {
    const { steps } = stepsOf(shape, lines, isHard, true);
    if (!steps.length) return { lines, traps };
    if (steps[0].reason === 'trap') traps++;
    for (const { edges } of steps) for (const edge of edges) lines[edge] = true;
  }
}
