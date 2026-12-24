import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { IconBomb, IconFlagFilled } from '@tabler/icons-react';
import { CLOSED, FLAG, type Hint, type Puzzle } from './rules';
import type { Seen } from './solver';

type LawnProps = {
  puzzle: Puzzle;
  seen: Seen;
  /** Squares to point out: a hint, or what a mine could have taught. */
  shown: Hint | null;
  hit: number | null;
  isDone: boolean;
  /** Turn a tall board on its side, for a wide screen. */
  isTurned: boolean;
  ui: Record<string, string>;
  format: (value: number) => string;
  onTap: (cell: number) => void;
  onFlag: (cell: number) => void;
};

/** Long enough not to be a tap, short enough not to wait for. */
const HOLD_MS = 350;
/** A finger that moves further than this is scrolling. */
const HOLD_SLIP_PX = 10;
/** The click that ends a touch comes sooner than this after the finger is lifted. */
const CLICK_AFTER_MS = 100;

/** Where a square stands on the screen, counted from 0. */
export function placeOf({ columns }: Puzzle, cell: number, isTurned: boolean) {
  const [row, column] = [Math.floor(cell / columns), cell % columns];
  return isTurned ? { row: column, column: row } : { row, column };
}

/** The board. It is one Tab stop; the arrow keys reach every square and F puts a flag. */
export function Lawn(props: LawnProps) {
  const { puzzle, seen, shown, hit, isDone, isTurned, ui, format, onTap, onFlag } = props;
  const wide = isTurned ? puzzle.rows : puzzle.columns;
  const high = isTurned ? puzzle.columns : puzzle.rows;
  const [current, setCurrent] = useState(0);
  const grid = useRef<HTMLDivElement | null>(null);
  const hold = useRef<{ id: number; timer: number; x: number; y: number } | null>(null);
  /** The touch has put a flag or slipped, so the click that may follow does nothing. */
  const isSpent = useRef(false);
  const lastPointer = useRef('');
  const at = current < seen.length ? current : 0;

  const cellAt = (row: number, column: number) =>
    isTurned ? column * puzzle.columns + row : row * puzzle.columns + column;
  const cellFrom = (target: EventTarget): number | null => {
    const cell = (target as Element).closest<HTMLElement>('[data-square]')?.dataset.square;
    return cell === undefined ? null : Number(cell);
  };

  function dropHold() {
    window.clearTimeout(hold.current?.timer);
    hold.current = null;
  }
  useEffect(() => dropHold, []);

  function press(event: PointerEvent) {
    // A second finger changes nothing about the first one.
    if (!event.isPrimary) return;
    dropHold();
    isSpent.current = false;
    lastPointer.current = event.pointerType;
    const cell = cellFrom(event.target);
    if (cell === null || event.pointerType === 'mouse') return;
    const timer = window.setTimeout(() => {
      hold.current = null;
      isSpent.current = true;
      onFlag(cell);
    }, HOLD_MS);
    hold.current = { id: event.pointerId, timer, x: event.clientX, y: event.clientY };
  }

  function slip(event: PointerEvent) {
    const now = hold.current;
    if (now?.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - now.x, event.clientY - now.y) <= HOLD_SLIP_PX) return;
    dropHold();
    isSpent.current = true;
  }

  function lift(event: PointerEvent) {
    if (!event.isPrimary) return;
    dropHold();
    // Phones may send no click after a hold; the next key or tap must count again.
    window.setTimeout(() => {
      isSpent.current = false;
    }, CLICK_AFTER_MS);
  }

  function click(event: MouseEvent) {
    const cell = cellFrom(event.target);
    if (cell !== null && !isSpent.current) onTap(cell);
  }

  function menu(event: MouseEvent) {
    event.preventDefault();
    const cell = cellFrom(event.target);
    // A finger's hold is handled above; phones also send this event for it.
    if (cell !== null && lastPointer.current !== 'touch' && lastPointer.current !== 'pen') onFlag(cell);
  }

  function key(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // The code finds the same key on keyboards that write other letters.
    if (event.code === 'KeyF' || event.key.toLowerCase() === 'f') {
      event.preventDefault();
      if (!event.repeat) onFlag(at);
      return;
    }
    const [down, right] = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    }[event.key] ?? [0, 0];
    if (!down && !right) return;
    event.preventDefault();
    const place = placeOf(puzzle, at, isTurned);
    const row = Math.min(high - 1, Math.max(0, place.row + down));
    const column = Math.min(wide - 1, Math.max(0, place.column + right));
    grid.current?.querySelector<HTMLElement>(`[data-square="${cellAt(row, column)}"]`)?.focus();
  }

  // The open area can lie outside the part of a wide board that a phone shows.
  useEffect(() => {
    const start = grid.current?.querySelector(`[data-square="${puzzle.start}"]`);
    const stage = grid.current?.parentElement;
    if (!start || !stage) return;
    const [from, to] = [stage.getBoundingClientRect(), start.getBoundingClientRect()];
    stage.scrollLeft += to.left + to.width / 2 - (from.left + from.width / 2);
    // The page itself moves only for a player who asked for this board, never while it loads.
    if (navigator.userActivation?.hasBeenActive) start.scrollIntoView({ block: 'nearest' });
  }, [puzzle, isTurned]);

  // On a phone a hint can lie outside the part of the board that is on the screen.
  useEffect(() => {
    const cell = hit ?? shown?.cells[0];
    if (cell === undefined) return;
    grid.current
      ?.querySelector(`[data-square="${cell}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [shown, hit]);

  function square(cell: number) {
    const { row, column } = placeOf(puzzle, cell, isTurned);
    const value = seen[cell];
    const isMine = cell === hit || (isDone && puzzle.isMine[cell]);
    const name = isMine
      ? ui.mine
      : value === CLOSED
        ? ui.closed
        : value === FLAG
          ? ui.flag
          : format(value);
    const classes = [
      'leaf-square',
      value >= 0 && `is-open is-${value}`,
      cell === hit && 'is-hit',
      shown?.because.includes(cell) && 'is-because',
      shown?.cells.includes(cell) && (shown.isSafe ? 'is-hint' : 'is-hint is-danger'),
    ];
    return (
      <button
        key={cell}
        type="button"
        data-square={cell}
        tabIndex={cell === at ? 0 : -1}
        className={classes.filter(Boolean).join(' ')}
        aria-label={`${ui.row} ${format(row + 1)}, ${ui.column} ${format(column + 1)}: ${name}`}
        onFocus={() => setCurrent(cell)}
      >
        {cell === hit ? (
          <IconBomb aria-hidden="true" />
        ) : value === FLAG || (isDone && isMine) ? (
          <IconFlagFilled aria-hidden="true" />
        ) : (
          value > 0 && format(value)
        )}
      </button>
    );
  }

  return (
    <div
      ref={grid}
      className="leaf-lawn"
      role="group"
      aria-label={ui.boardLabel}
      dir="ltr"
      style={{ '--wide': wide, '--high': high } as CSSProperties}
      data-early-tap="ignore"
      onKeyDown={key}
      onPointerDown={press}
      onPointerMove={slip}
      onPointerUp={lift}
      onPointerCancel={lift}
      onPointerLeave={lift}
      onClick={click}
      onContextMenu={menu}
    >
      {Array.from({ length: wide * high }, (_, index) =>
        square(cellAt(Math.floor(index / wide), index % wide)),
      )}
    </div>
  );
}
