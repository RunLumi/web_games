import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { cellsOf, edgeBetween, viewOf, waysOf, type Lines } from './grid';
import { clashesOf, type Hint, type Puzzle } from './rules';

type BoardProps = {
  puzzle: Puzzle;
  lines: Lines;
  hint: Hint | null;
  isDone: boolean;
  /** The cell that the next line starts from. */
  chosen: number | null;
  ui: Record<string, string>;
  format: (value: number) => string;
  /** The lines now, also between two moves that come faster than the board is drawn. */
  readLines: () => Lines;
  onChoose: (cell: number | null) => void;
  /** A finger went on to the next cell. The answer is the cell where the line is now. */
  onDrag: (from: number, to: number, drag: { start: number; isFirst: boolean }) => number;
  /** Draw a line to the next cell, or take it away. */
  onToggle: (from: number, to: number) => void;
};
type Point = { x: number; y: number };
type Drag = {
  id: number;
  start: number;
  at: number;
  last: Point;
  /** The cell that was chosen before. */
  before: number | null;
  hasMoved: boolean;
};

const steps: Record<string, readonly [down: number, right: number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};
/** All distances are in cells. A finger in the corner of a cell does not mean it yet. */
const REACH = 0.42;
const SAMPLE = 0.2;

/** The plate with its wire. It is one Tab stop; the arrow keys go from cell to cell. */
export function Board(props: BoardProps) {
  const { puzzle, lines, hint, isDone, chosen, ui, format } = props;
  const { readLines, onChoose, onDrag, onToggle } = props;
  const { size, numbers, walls } = puzzle;
  const board = useRef<HTMLDivElement | null>(null);
  const drag = useRef<Drag | null>(null);
  const [focused, setFocused] = useState(() => numbers.indexOf(1));
  const tabStop = focused < numbers.length ? focused : 0;
  const { degrees, pieceOf } = useMemo(() => viewOf(puzzle, lines), [puzzle, lines]);
  const clashes = useMemo(() => clashesOf(puzzle, lines), [puzzle, lines]);
  const pieces = [...new Set(pieceOf)].filter(({ cells }) => cells.length > 1);

  const middle = (cell: number): Point => ({ x: (cell % size) + 0.5, y: Math.floor(cell / size) + 0.5 });
  const trace = (cells: readonly number[]) =>
    cells.map((cell, index) => `${index ? 'L' : 'M'}${middle(cell).x} ${middle(cell).y}`).join('');

  useEffect(() => {
    drag.current = null;
    setFocused(puzzle.numbers.indexOf(1));
  }, [puzzle]);
  // On a phone a hint can lie outside the part of the board that is on the screen.
  useEffect(() => {
    if (!hint) return;
    board.current?.querySelector(`[data-cell="${hint.cell}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [hint]);

  function pointOf(event: PointerEvent): Point {
    const box = board.current!.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * size,
      y: ((event.clientY - box.top) / box.height) * size,
    };
  }

  /**
   * The cell under a finger that comes from the cell `from`. Near the border between two rows or
   * columns it is still in the one it comes from, and otherwise in none yet.
   */
  function cellAt({ x, y }: Point, from: number): number | null {
    const along = (place: number, old: number) => {
      const index = Math.floor(place);
      if (index < 0 || index >= size) return null;
      if (Math.abs(place - index - 0.5) <= REACH) return index;
      return Math.abs(place - old - 0.5) < 1 ? old : null;
    };
    const column = along(x, from % size);
    const row = along(y, Math.floor(from / size));
    return column === null || row === null ? null : row * size + column;
  }

  function press(event: PointerEvent) {
    // A second finger on the board does nothing until the first one is gone.
    if (isDone || drag.current || event.button > 0) return;
    const last = pointOf(event);
    const [column, row] = [Math.floor(last.x), Math.floor(last.y)];
    if (column < 0 || row < 0 || column >= size || row >= size) return;
    const at = row * size + column;
    drag.current = { id: event.pointerId, start: at, at, last, before: chosen, hasMoved: false };
    board.current!.setPointerCapture(event.pointerId);
    onChoose(at);
  }

  function move(event: PointerEvent) {
    const now = drag.current;
    if (now?.id !== event.pointerId) return;
    const goal = pointOf(event);
    const { x, y } = now.last;
    // A quick finger skips cells, so the way between two events is walked in short steps.
    const count = Math.ceil(Math.hypot(goal.x - x, goal.y - y) / SAMPLE);
    for (let index = 1; index <= count; index++) {
      const part = index / count;
      const cell = cellAt({ x: x + (goal.x - x) * part, y: y + (goal.y - y) * part }, now.at);
      if (cell !== null && cell !== now.at) follow(now, cell);
    }
    now.last = goal;
  }

  function follow(now: Drag, cell: number) {
    const go = (to: number) => {
      const at = onDrag(now.at, to, { start: now.start, isFirst: !now.hasMoved });
      now.hasMoved = true;
      now.at = at;
      return at === to;
    };
    const [row, column] = [Math.floor(cell / size), cell % size];
    const [fromRow, fromColumn] = [Math.floor(now.at / size), now.at % size];
    const [down, right] = [Math.abs(row - fromRow), Math.abs(column - fromColumn)];
    if (down + right === 1) go(cell);
    // Straight across a corner: back along the line, or round it on the side that is free.
    else if (down === 1 && right === 1) {
      const sides = [fromRow * size + column, row * size + fromColumn];
      const drawn = readLines();
      const view = viewOf(puzzle, drawn);
      const edgesBy = (side: number) =>
        [edgeBetween(size, now.at, side)!, edgeBetween(size, side, cell)!] as const;
      const isOpen = (side: number) => !edgesBy(side).some((edge) => walls.has(edge));
      const side =
        sides.find((one) => edgesBy(one).every((edge) => drawn[edge])) ??
        sides.find((one) => isOpen(one) && !view.degrees[one]) ??
        sides.find(isOpen);
      if (side !== undefined && go(side)) go(cell);
    }
  }

  function release(event: PointerEvent) {
    const now = drag.current;
    if (now?.id !== event.pointerId) return;
    drag.current = null;
    if (!now.hasMoved && event.type === 'pointerup') tap(now.start, now.before);
  }

  /** Two taps on cells side by side draw a line between them, or take it away. */
  function tap(cell: number, before: number | null) {
    if (before !== null && edgeBetween(size, before, cell) !== null) onToggle(before, cell);
    else onChoose(before === cell ? null : cell);
  }

  function click(event: MouseEvent, cell: number) {
    // Only keys and assistive technology still have something to do here.
    if (event.detail === 0 && !isDone) tap(cell, chosen);
  }

  function key(event: KeyboardEvent) {
    const step = steps[event.key];
    if (!step || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    const row = Math.floor(tabStop / size) + step[0];
    const column = (tabStop % size) + step[1];
    if (row < 0 || column < 0 || row >= size || column >= size) return;
    const to = row * size + column;
    if (event.shiftKey && !isDone) onToggle(tabStop, to);
    board.current?.querySelector<HTMLElement>(`[data-cell="${to}"]`)?.focus();
  }

  /** Where lines or walls lead from a cell, in words. */
  function sidesOf(cell: number, isThere: (edge: number) => boolean): string {
    return waysOf(size)
      [cell].filter(({ edge }) => isThere(edge))
      .map(({ to }) =>
        to === cell + 1 ? ui.right : to === cell - 1 ? ui.left : to > cell ? ui.down : ui.up,
      )
      .join(', ');
  }

  function labelOf(cell: number): string {
    const line = sidesOf(cell, (edge) => lines[edge]);
    const wall = sidesOf(cell, (edge) => walls.has(edge));
    const next = hint && hint.reason !== 'wrong' && sidesOf(cell, (edge) => hint.edges.includes(edge));
    return [
      `${ui.row} ${format(Math.floor(cell / size) + 1)}, ${ui.column} ${format((cell % size) + 1)}`,
      numbers[cell] > 0 && format(numbers[cell]),
      line && `${ui.line}: ${line}`,
      wall && `${ui.wall}: ${wall}`,
      next && `${ui.hint}: ${next}`,
      clashes.has(cell) && ui.order.replace(/[.。।]$/u, ''),
    ]
      .filter(Boolean)
      .join('. ');
  }

  const wallPath = [...walls]
    .map((edge) => {
      const [low, high] = cellsOf(size, edge)!;
      const { x, y } = middle(high);
      return high === low + 1 ? `M${x - 0.5} ${y - 0.5}v1` : `M${x - 0.5} ${y - 0.5}h1`;
    })
    .join('');

  return (
    <div
      ref={board}
      className={`wire-board${isDone ? ' is-done' : ''}`}
      role="group"
      aria-label={ui.boardLabel}
      dir="ltr"
      style={{ '--size': size } as CSSProperties}
      data-early-tap="ignore"
      onKeyDown={key}
      onPointerDown={press}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
    >
      {/* A little more than the board, so that nothing at its edge is cut off. */}
      <svg className="wire-plate" viewBox={`-0.1 -0.1 ${size + 0.2} ${size + 0.2}`} aria-hidden="true">
        <rect
          className="wire-ground"
          x="-0.1"
          y="-0.1"
          width={size + 0.2}
          height={size + 0.2}
          rx="0.3"
        />
        {numbers.map((_, cell) => (
          <rect
            key={cell}
            className={`wire-tile${degrees[cell] ? ' is-reached' : ''}${hint?.because.includes(cell) ? ' is-stuck' : ''}${hint?.cell === cell && hint.reason !== 'wrong' ? ' is-hinted' : ''}`}
            x={(cell % size) + 0.05}
            y={Math.floor(cell / size) + 0.05}
            width="0.9"
            height="0.9"
            rx="0.14"
          />
        ))}
        {pieces.map(({ cells }) => (
          <g key={Math.min(cells[0], cells.at(-1)!)}>
            <path className="wire-line" d={trace(cells)} />
            <path className="wire-shine" d={trace(cells)} />
          </g>
        ))}
        {hint?.edges.map((edge) => (
          <g key={edge}>
            {hint.reason === 'wrong' && (
              <path className="wire-wrong-ground" d={trace(cellsOf(size, edge)!)} />
            )}
            <path
              className={hint.reason === 'wrong' ? 'wire-wrong' : 'wire-next'}
              d={trace(cellsOf(size, edge)!)}
            />
          </g>
        ))}
        <path className="wire-walls" d={wallPath} />
      </svg>
      {numbers.map((number, cell) => {
        const classes = [
          'wire-cell',
          number > 0 && 'is-number',
          number > 0 && degrees[cell] > 0 && 'is-tied',
          // Two digits of other scripts are wide, most of all where the font is missing.
          number > 9 && !/^[0-9]+$/.test(format(number)) && 'is-wide',
          clashes.has(cell) && 'is-clash',
          chosen === cell && !isDone && 'is-chosen',
        ];
        return (
          <button
            key={cell}
            type="button"
            data-cell={cell}
            className={classes.filter(Boolean).join(' ')}
            tabIndex={cell === tabStop ? 0 : -1}
            aria-pressed={chosen === cell}
            aria-label={labelOf(cell)}
            onFocus={() => setFocused(cell)}
            onClick={(event) => click(event, cell)}
          >
            {number > 0 && <span>{format(number)}</span>}
          </button>
        );
      })}
    </div>
  );
}
