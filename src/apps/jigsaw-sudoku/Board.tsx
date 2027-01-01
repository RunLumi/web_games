import { useEffect, useMemo, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import type { Marks } from '../../lib/game/digit-marks';
import { digitsIn } from '../../lib/game/digit-sets';
import { tintsOf } from '../../lib/game/sudoku';
import { creasePath, piecePath } from './lines';
import { clashesOf, nearOf, sameFor, type Hint, type Puzzle } from './rules';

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
const noKeeps: ReadonlyMap<number, number> = new Map();
const spot = (digit: number): CSSProperties => ({
  gridRow: Math.floor((digit - 1) / 3) + 1,
  gridColumn: ((digit - 1) % 3) + 1,
});

/** The board. It is one Tab stop; the arrow keys go from cell to cell. */
export function Board(props: BoardProps) {
  const { puzzle, marks, hint, isDone, chosen, ui, format, onChoose, onWrite } = props;
  const { size, areas, givens } = puzzle;
  const board = useRef<HTMLDivElement | null>(null);
  const pieces = useMemo(() => {
    const tints = tintsOf(size, areas);
    return tints.map((tint, area) => ({ tint, path: piecePath({ size, areas }, area) }));
  }, [size, areas]);
  const creases = useMemo(() => creasePath({ size, areas }), [size, areas]);
  const clashes = useMemo(() => clashesOf(puzzle, marks), [puzzle, marks]);
  const keeps = (hint && hint.reason !== 'wrong' && hint.keeps) || noKeeps;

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
  const same = useMemo(() => {
    if (isDone || chosen === null) return noCells;
    if (hint) return hint.cell === chosen ? sameFor(marks, hint) : noCells;
    const digit = marks.digits[chosen];
    return new Set(digit ? [...areas.keys()].filter((cell) => marks.digits[cell] === digit) : []);
  }, [marks, hint, chosen, isDone, areas]);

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
    const digit = marks.digits[cell];
    const notes = digitsIn(keeps.get(cell) ?? marks.notes[cell])
      .map(format)
      .join(' ');
    const isHinted = hint?.cell === cell && hint.reason !== 'wrong';
    return [
      `${ui.row} ${format(Math.floor(cell / size) + 1)}, ${ui.column} ${format((cell % size) + 1)}`,
      `${ui.area} ${format(areas[cell] + 1)}`,
      digit
        ? format(digit)
        : isHinted
          ? `${ui.hint}: ${format(hint.digit)}`
          : notes && `${keeps.has(cell) ? ui.hint : ui.notes}: ${notes}`,
      givens[cell] > 0 && ui.given,
      clashes.has(cell) && ui.twice,
    ]
      .filter(Boolean)
      .map((text) => String(text).replace(/[.。।]$/u, ''))
      .join('. ');
  }

  function insideOf(cell: number) {
    const digit = marks.digits[cell];
    if (digit) return <span className="shore-digit">{format(digit)}</span>;
    const kept = keeps.get(cell);
    // A cell that is one of those with small digits shows its digit small too, or it would seem to
    // be one of the others that cannot have it.
    if (hint?.cell === cell && !kept) {
      return <span className="shore-digit is-hint">{format(hint.digit)}</span>;
    }
    return kept ? small(kept, 'shore-notes is-hint') : small(marks.notes[cell], 'shore-notes');
  }

  return (
    <div
      ref={board}
      className={`shore-board${isDone ? ' is-done' : ''}`}
      role="group"
      aria-label={ui.boardLabel}
      dir="ltr"
      style={{ '--size': size } as CSSProperties}
      data-early-tap="ignore"
      onKeyDown={key}
    >
      <svg className="shore-pieces" viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        {pieces.map(({ tint, path }, area) => (
          <path key={area} data-tint={tint} d={path} />
        ))}
        <path className="shore-creases" d={creases} />
      </svg>
      {areas.map((_, cell) => {
        const classes = [
          'shore-cell',
          givens[cell] > 0 && 'is-given',
          inSight.has(cell) && 'is-near',
          same.has(cell) && 'is-same',
          clashes.has(cell) && 'is-clash',
          chosen === cell && !isDone && 'is-chosen',
          hint?.cell === cell && (hint.reason === 'wrong' ? 'is-wrong' : 'is-because'),
        ];
        return (
          <button
            key={cell}
            type="button"
            data-cell={cell}
            className={classes.filter(Boolean).join(' ')}
            tabIndex={cell === (chosen ?? 0) ? 0 : -1}
            aria-pressed={chosen === cell}
            aria-label={labelOf(cell)}
            onFocus={() => onChoose(cell)}
            onClick={() => onChoose(cell)}
          >
            {insideOf(cell)}
          </button>
        );
      })}
    </div>
  );
}
