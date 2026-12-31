import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { afterTap, type Hint, type Marks, type Puzzle } from './rules';
import type { Bit } from './solver';

type BoardProps = {
  puzzle: Puzzle;
  marks: Marks;
  hint: Hint | null;
  isDone: boolean;
  ui: Record<string, string>;
  clashes: ReadonlySet<number>;
  /** The row and the column of a cell in words. */
  place: (cell: number) => string;
  /** -1 empties the cell. */
  onWrite: (cell: number, bit: Bit) => void;
};

const steps: Record<string, readonly [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/** Drawn instead of typed, so that a hole and a slot look the same in every font. */
const drawBit = (bit: Bit) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.6" aria-hidden="true">
    {bit === 0 ? <circle cx="12" cy="12" r="6.4" /> : <path d="M12 4.5v15" strokeLinecap="round" />}
  </svg>
);

/** The board. It is one Tab stop; the arrow keys go from cell to cell. */
export function Board({ puzzle, marks, hint, isDone, ui, clashes, place, onWrite }: BoardProps) {
  const { size, givens } = puzzle;
  const board = useRef<HTMLDivElement | null>(null);
  /** Where Tab comes back to. A smaller board may not have the cell any more. */
  const [last, setLast] = useState(0);
  const stop = last < marks.length ? last : 0;

  // On a phone a hint can lie outside the part of the board that is on the screen.
  useEffect(() => {
    if (!hint) return;
    board.current?.querySelector(`[data-cell="${hint.cell}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [hint]);

  function key(event: KeyboardEvent, cell: number) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = steps[event.key];
    if (step) {
      event.preventDefault();
      const [row, column] = [Math.floor(cell / size) + step[0], (cell % size) + step[1]];
      if (row < 0 || column < 0 || row >= size || column >= size) return;
      board.current?.querySelector<HTMLElement>(`[data-cell="${row * size + column}"]`)?.focus();
      return;
    }
    if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault();
      onWrite(cell, -1);
      return;
    }
    // Some keyboards need Shift for digits, and then `key` is another sign.
    const digit = /^[01]$/.exec(event.key)?.[0] ?? /^(?:Digit|Numpad)([01])$/.exec(event.code)?.[1];
    if (digit === undefined || event.repeat) return;
    event.preventDefault();
    onWrite(cell, digit === '0' ? 0 : 1);
  }

  function labelOf(cell: number): string {
    const bit = marks[cell];
    const isHinted = hint?.cell === cell && hint.bit >= 0;
    return [
      place(cell),
      givens[cell] >= 0 ? `${ui.given}: ${bit}` : bit >= 0 ? String(bit) : !isHinted && ui.empty,
      isHinted && `${ui.hint}: ${hint.bit}`,
      hint?.cells.includes(cell) && ui.hint,
      clashes.has(cell) && ui.clash.replace(/[.。।]$/, ''),
    ]
      .filter(Boolean)
      .join('. ');
  }

  return (
    <div
      ref={board}
      className={`punch-board${isDone ? ' is-done' : ''}`}
      role="group"
      aria-label={ui.boardLabel}
      dir="ltr"
      style={{ '--size': size } as CSSProperties}
      data-early-tap="ignore"
    >
      {marks.map((bit, cell) => {
        const isHinted = hint?.cell === cell;
        const shown = isHinted && hint.bit >= 0 ? hint.bit : bit;
        const classes = [
          'punch-cell',
          shown === 0 && 'is-zero',
          shown === 1 && 'is-one',
          givens[cell] >= 0 && 'is-given',
          hint?.cells.includes(cell) && 'is-seen',
          clashes.has(cell) && 'is-clash',
          isHinted && (hint.reason === 'wrong' ? 'is-wrong' : 'is-because'),
        ];
        return (
          <button
            key={cell}
            type="button"
            data-cell={cell}
            className={classes.filter(Boolean).join(' ')}
            tabIndex={cell === stop ? 0 : -1}
            aria-label={labelOf(cell)}
            onFocus={() => setLast(cell)}
            onKeyDown={(event) => key(event, cell)}
            // A hinted digit is already on the board to see, so a tap takes it as it is.
            onClick={() => onWrite(cell, isHinted && hint.bit >= 0 ? hint.bit : afterTap(bit))}
          >
            {shown >= 0 && drawBit(shown)}
          </button>
        );
      })}
    </div>
  );
}
