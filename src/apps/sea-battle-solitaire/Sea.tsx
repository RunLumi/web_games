import { useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { clashes, isGiven, piecesOf, type Hint, type Puzzle } from './rules';
import { near, SHIP, sidesOf, UNKNOWN, WATER, type Mark } from './solver';

type SeaProps = {
  puzzle: Puzzle;
  marks: readonly Mark[];
  hint: Hint | null;
  isDone: boolean;
  ui: Record<string, string>;
  format: (value: number) => string;
  /** Put a mark on squares. A drag is one stroke, so one undo takes all of it back. */
  onMark: (cells: readonly number[], value: Mark, isNewStroke: boolean) => void;
  onCancelStroke: () => void;
};

/** A finger that rolls a little is still a tap. */
const DRAG_FROM_PX = 12;
/** A click this soon after a pointer belongs to it. */
const POINTER_CLICK_MS = 700;
const nextMark: Readonly<Record<Mark, Mark>> = {
  [UNKNOWN]: SHIP,
  [SHIP]: WATER,
  [WATER]: UNKNOWN,
};

type Stroke = { id: number; x: number; y: number; from: Mark; value: Mark; isDrag: boolean };

/** The sea with its numbers. It is one Tab stop; the arrow keys reach every square and number. */
export function Sea({ puzzle, marks, hint, isDone, ui, format, onMark, onCancelStroke }: SeaProps) {
  const { size, rows, columns } = puzzle;
  // Row 0 and column 0 hold the numbers.
  const [current, setCurrent] = useState({ row: 1, column: 1 });
  const grid = useRef<HTMLDivElement | null>(null);
  const stroke = useRef<Stroke | null>(null);
  const lastPointer = useRef(-Infinity);
  const drawn = piecesOf(puzzle, marks);
  const touching = clashes(puzzle, marks);
  const wide = size + 1;
  const at = current.row > size || current.column > size ? { row: 1, column: 1 } : current;

  const cellFrom = (target: Element | null): number | null => {
    const cell = target?.closest<HTMLElement>('[data-square]')?.dataset.square;
    return cell === undefined || !grid.current?.contains(target) ? null : Number(cell);
  };

  function startStroke(event: PointerEvent) {
    const cell = cellFrom(event.target as Element);
    if (isDone || cell === null || event.button !== 0) return;
    // A second finger waits. A mouse that was let go outside the sea starts again.
    if (stroke.current && stroke.current.id !== event.pointerId) return;
    stroke.current = null;
    lastPointer.current = event.timeStamp;
    if (isGiven(puzzle, cell)) return;
    const from = marks[cell];
    const value = nextMark[from];
    stroke.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      from,
      value,
      isDrag: false,
    };
    onMark([cell], value, true);
  }

  function continueStroke(event: PointerEvent) {
    const now = stroke.current;
    if (!now || now.id !== event.pointerId) return;
    if (!event.buttons) {
      // The button was let go outside the sea.
      stroke.current = null;
      return;
    }
    now.isDrag ||= Math.hypot(event.clientX - now.x, event.clientY - now.y) > DRAG_FROM_PX;
    const cell = cellFrom(document.elementFromPoint(event.clientX, event.clientY));
    // A drag changes only squares like the first one, so it never wipes out other marks.
    if (now.isDrag && cell !== null && marks[cell] === now.from) onMark([cell], now.value, false);
  }

  function endStroke(event: PointerEvent) {
    if (stroke.current?.id !== event.pointerId) return;
    lastPointer.current = event.timeStamp;
    if (event.type === 'pointercancel') onCancelStroke();
    stroke.current = null;
  }

  /** Keys and screen readers click without a pointer; a pointer has done its work by now. */
  function click(event: MouseEvent, cell: number) {
    const wasPointer = event.detail > 0 && event.timeStamp - lastPointer.current < POINTER_CLICK_MS;
    if (wasPointer || isDone || isGiven(puzzle, cell)) return;
    onMark([cell], nextMark[marks[cell]], true);
  }

  function moveFocus(event: KeyboardEvent) {
    const [down, right] = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    }[event.key] ?? [0, 0];
    if (!down && !right) return;
    event.preventDefault();
    const row = Math.min(size, Math.max(0, at.row + down));
    const column = Math.min(size, Math.max(0, at.column + right));
    if (!row && !column) return;
    grid.current?.querySelector<HTMLElement>(`[data-place="${row}-${column}"]`)?.focus();
  }

  const names = { [UNKNOWN]: ui.empty, [WATER]: ui.water, [SHIP]: ui.ship };
  const nameOf = (cell: number) =>
    `${ui.row} ${format(Math.floor(cell / size) + 1)}, ${ui.column} ${format((cell % size) + 1)}`;

  /** What a shown piece says about its neighbours, in words that every language file has. */
  function shapeOf(cell: number): string {
    const piece = puzzle.givens.find((given) => given.cell === cell)?.piece;
    if (!piece || piece === 'water') return '';
    if (piece === 'single') return ` (${format(1)})`;
    if (piece === 'middle') return ` (${format(3)}+)`;
    const goesOn = { up: [1, 0], down: [-1, 0], left: [0, 1], right: [0, -1] }[piece];
    return `. ${nameOf(near(size, cell, goesOn[0], goesOn[1]))}: ${ui.ship}`;
  }

  const place = (row: number, column: number) => ({
    type: 'button' as const,
    'data-place': `${row}-${column}`,
    tabIndex: row === at.row && column === at.column ? 0 : -1,
    onFocus: () => setCurrent({ row, column }),
  });

  function number(index: number, isRow: boolean) {
    const count = isRow ? rows[index] : columns[index];
    const cells = Array.from({ length: size }, (_, step) =>
      isRow ? index * size + step : step * size + index,
    );
    const found = cells.filter((cell) => marks[cell] === SHIP).length;
    const open = cells.filter((cell) => marks[cell] === UNKNOWN);
    const label = [
      `${isRow ? ui.row : ui.column} ${format(index + 1)}: ${format(found)}/${format(count)}`,
      ...(open.length ? [`${ui.water} +${format(open.length)}`] : []),
    ].join(', ');
    const state = found > count ? ' is-over' : found === count ? ' is-met' : '';
    return (
      <button
        key={`${isRow}-${index}`}
        {...place(isRow ? index + 1 : 0, isRow ? 0 : index + 1)}
        className={`fleet-number${state}`}
        aria-label={label}
        onClick={() => {
          if (!isDone && open.length) onMark(open, WATER, true);
        }}
      >
        {format(count)}
      </button>
    );
  }

  /** Which way a middle piece meets its neighbours, once one of them is marked. */
  function joins(cell: number) {
    if (sidesOf(size, cell).every((side) => marks[side] !== SHIP)) return false;
    const isAcross = [-1, 1].some((right) => marks[near(size, cell, 0, right)] === SHIP);
    return isAcross ? 'is-across' : 'is-upright';
  }

  function square(cell: number) {
    const [row, column] = [Math.floor(cell / size), cell % size];
    const value = marks[cell];
    const classes = [
      'fleet-square',
      value !== UNKNOWN && `is-${value === SHIP ? 'ship' : 'water'}`,
      value === SHIP && `is-${drawn.get(cell)}`,
      value === SHIP && drawn.get(cell) === 'middle' && joins(cell),
      isGiven(puzzle, cell) && 'is-given',
      touching.has(cell) && 'is-clash',
      hint?.because.includes(cell) && 'is-because',
      hint?.cells.includes(cell) && 'is-hint',
    ];
    return (
      <button
        key={cell}
        {...place(row + 1, column + 1)}
        data-square={cell}
        className={classes.filter(Boolean).join(' ')}
        aria-disabled={isGiven(puzzle, cell) || undefined}
        aria-label={`${nameOf(cell)}: ${names[value]}${shapeOf(cell)}${touching.has(cell) ? ' ✗' : ''}`}
        onClick={(event) => click(event, cell)}
      >
        {value !== UNKNOWN && <span />}
      </button>
    );
  }

  return (
    <div
      ref={grid}
      className="fleet-sea"
      role="group"
      aria-label={ui.boardLabel}
      dir="ltr"
      data-size={size}
      data-early-tap="ignore"
      onKeyDown={moveFocus}
      onPointerDown={startStroke}
      onPointerMove={continueStroke}
      onPointerUp={endStroke}
      onPointerCancel={endStroke}
    >
      {Array.from({ length: wide * wide }, (_, index) => {
        const [row, column] = [Math.floor(index / wide), index % wide];
        if (!row && !column) return <span key="corner" />;
        if (!row) return number(column - 1, false);
        if (!column) return number(row - 1, true);
        return square((row - 1) * size + column - 1);
      })}
    </div>
  );
}
