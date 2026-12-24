import { memo, useRef, useState, type KeyboardEvent } from 'react';
import { labelOf, type Table } from './rules';

type GridProps = {
  table: Table;
  /** How many numbers are found so far. */
  found: number;
  /** The square tapped by mistake a moment ago. */
  missed: number | null;
  label: string;
  colours: { black: string; red: string };
  format: (value: number) => string;
  onTap: (square: number) => void;
};

/** The table of numbers. It is one Tab stop; the arrow keys move between squares. */
export const Grid = memo(function Grid({
  table,
  found,
  missed,
  label,
  colours,
  format,
  onTap,
}: GridProps) {
  const { size, order, steps } = table;
  const [current, setCurrent] = useState(0);
  const squares = useRef<(HTMLButtonElement | null)[]>([]);

  function moveFocus(event: KeyboardEvent) {
    const row = Math.floor(current / size);
    const column = current % size;
    const target = {
      ArrowLeft: column > 0 ? current - 1 : current,
      ArrowRight: column < size - 1 ? current + 1 : current,
      ArrowUp: row > 0 ? current - size : current,
      ArrowDown: row < size - 1 ? current + size : current,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    setCurrent(target);
    squares.current[target]?.focus();
  }

  return (
    <div className="schulte-grid" role="group" aria-label={label} dir="ltr" onKeyDown={moveFocus}>
      {steps.map((step, square) => {
        const { value, red } = labelOf(table, step);
        const isFound = step < found;
        const colour = order === 'redBlack' ? `${red ? colours.red : colours.black} ` : '';
        const name = `${colour}${format(value)}${isFound ? ' ✓' : ''}`;
        const marks = [red && 'is-red', isFound && 'is-found', missed === square && 'is-missed'];
        return (
          <button
            key={square}
            ref={(button) => {
              squares.current[square] = button;
            }}
            type="button"
            className={['schulte-square', ...marks].filter(Boolean).join(' ')}
            data-square={square}
            tabIndex={square === current ? 0 : -1}
            aria-label={name}
            onFocus={() => setCurrent(square)}
            onClick={() => onTap(square)}
          >
            {format(value)}
          </button>
        );
      })}
    </div>
  );
});
