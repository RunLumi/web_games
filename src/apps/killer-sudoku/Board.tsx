import { useEffect, useMemo, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import type { Marks } from '../../lib/game/digit-marks';
import { digitsIn } from '../../lib/game/digit-sets';
import { tintsOf } from '../../lib/game/sudoku';
import { cagePath, boxPath } from './lines';
import { clashesOf, fitsIn, nearOf, stateOf, type Hint, type Puzzle } from './rules';

type BoardProps = {
  puzzle: Puzzle;
  marks: Marks;
  hint: Hint | null;
  isDone: boolean;
  /** The cell that the next digit goes to. */
  chosen: number | null;
  ui: Record<string, string>;
  format: (value: number) => string;
  onChoose: (cell: number) => void;
  /** 0 takes the digit away. With `isNote` it is a small note. */
  onWrite: (digit: number, isNote: boolean) => void;
};

const steps: Record<string, readonly [down: number, right: number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

const noCells: ReadonlySet<number> = new Set();
const spot = (digit: number): CSSProperties => ({
  gridRow: Math.floor((digit - 1) / 3) + 1,
  gridColumn: ((digit - 1) % 3) + 1,
});

/** The board. It is one Tab stop; the arrow keys go from cell to cell. */
export function Board(props: BoardProps) {
  const { puzzle, marks, hint, isDone, chosen, ui, format, onChoose, onWrite } = props;
  const { size, cages, cageOf } = puzzle;
  const board = useRef<HTMLDivElement | null>(null);
  const lines = useMemo(() => ({ cages: cagePath(puzzle), boxes: boxPath(puzzle) }), [puzzle]);
  const tints = useMemo(() => tintsOf(size, cageOf), [puzzle]);
  const states = useMemo(() => cages.map((_, cage) => stateOf(puzzle, marks, cage)), [puzzle, marks]);
  const clashes = useMemo(() => clashesOf(puzzle, marks), [puzzle, marks]);
  const fits = useMemo(() => (hint ? fitsIn(marks, hint) : new Map<number, number>()), [marks, hint]);

  // On a phone a hint can lie outside the part of the board that is on the screen.
  useEffect(() => {
    if (!hint) return;
    board.current?.querySelector(`[data-cell="${hint.cell}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [hint]);

  const inSight = useMemo(() => {
    if (isDone || chosen === null) return noCells;
    // The cells that give the reason of a hint, or all that a digit in the chosen cell rules out.
    return hint?.cell === chosen ? new Set(hint.because) : nearOf(puzzle, chosen);
  }, [puzzle, hint, chosen, isDone]);
  const same = isDone || chosen === null || hint ? 0 : marks.digits[chosen];

  function key(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey || chosen === null) return;
    const step = steps[event.key];
    if (step) {
      event.preventDefault();
      const row = Math.floor(chosen / size) + step[0];
      const column = (chosen % size) + step[1];
      if (row < 0 || column < 0 || row >= size || column >= size) return;
      board.current?.querySelector<HTMLElement>(`[data-cell="${row * size + column}"]`)?.focus();
      return;
    }
    if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') {
      event.preventDefault();
      onWrite(0, false);
      return;
    }
    // Where digits need Shift, `key` is the digit; elsewhere Shift and a digit is a note.
    const typed = /^[1-9]$/.exec(event.key)?.[0];
    const digit = Number(typed ?? /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1]);
    if (!digit || digit > size || event.repeat) return;
    event.preventDefault();
    onWrite(digit, !typed && event.shiftKey);
  }

  const small = (mask: number, name: string) => (
    <span className={name}>
      {digitsIn(mask).map((digit) => (
        <i key={digit} style={spot(digit)}>
          {format(digit)}
        </i>
      ))}
    </span>
  );

  function labelOf(cell: number): string {
    const notes = digitsIn(fits.get(cell) ?? marks.notes[cell])
      .map(format)
      .join(' ');
    const isHinted = hint?.cell === cell && hint.reason !== 'wrong';
    return [
      `${ui.row} ${format(Math.floor(cell / size) + 1)}, ${ui.column} ${format((cell % size) + 1)}`,
      `${ui.box} ${format(puzzle.housesOf[cell][2] - 2 * size + 1)}`,
      // The number of the cage tells two neighbours with the same sum apart.
      `${ui.cage} ${format(cageOf[cell] + 1)}: ${format(cages[cageOf[cell]].sum)}`,
      marks.digits[cell]
        ? format(marks.digits[cell])
        : isHinted
          ? `${ui.hint}: ${format(hint.digit)}`
          : notes && `${fits.has(cell) ? ui.hint : ui.notes}: ${notes}`,
      clashes.has(cell) && ui.twice,
      !clashes.has(cell) && states[cageOf[cell]] === 'wrong' && ui.broken,
    ]
      .filter(Boolean)
      .map((text) => String(text).replace(/[.。।]$/u, ''))
      .join('. ');
  }

  function insideOf(cell: number) {
    const digit = marks.digits[cell];
    if (digit) return <span className="sheet-digit">{format(digit)}</span>;
    if (hint?.cell === cell) return <span className="sheet-digit is-hint">{format(hint.digit)}</span>;
    const fit = fits.get(cell);
    return fit ? small(fit, 'sheet-notes is-hint') : small(marks.notes[cell], 'sheet-notes');
  }

  return (
    <div
      ref={board}
      className={`sheet-board${isDone ? ' is-done' : ''}`}
      role="group"
      aria-label={ui.boardLabel}
      dir="ltr"
      style={{ '--size': size } as CSSProperties}
      data-early-tap="ignore"
      onKeyDown={key}
    >
      {marks.digits.map((digit, cell) => {
        const cage = cageOf[cell];
        const classes = [
          'sheet-cell',
          inSight.has(cell) && 'is-near',
          same && digit === same && 'is-same',
          clashes.has(cell) && 'is-clash',
          chosen === cell && !isDone && 'is-chosen',
          hint?.cell === cell && (hint.reason === 'wrong' ? 'is-wrong' : 'is-because'),
        ];
        return (
          <button
            key={cell}
            type="button"
            data-cell={cell}
            data-tint={tints[cage]}
            className={classes.filter(Boolean).join(' ')}
            tabIndex={cell === (chosen ?? 0) ? 0 : -1}
            aria-pressed={chosen === cell}
            aria-label={labelOf(cell)}
            onFocus={() => onChoose(cell)}
            onClick={() => onChoose(cell)}
          >
            {cages[cage].cells[0] === cell && (
              <b className={`sheet-sum is-${isDone ? 'done' : states[cage]}`}>
                {format(cages[cage].sum)}
              </b>
            )}
            {insideOf(cell)}
          </button>
        );
      })}
      <svg className="sheet-lines" viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <path className="sheet-cages" d={lines.cages} />
        <path className="sheet-boxes" d={lines.boxes} />
      </svg>
    </div>
  );
}
