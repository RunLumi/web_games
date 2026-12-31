import { useEffect, useMemo, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { fitsIn, type clashesOf, type Hint, type Marks, type Puzzle } from './rules';
import { digitsIn } from './solver';

type BoardProps = {
  puzzle: Puzzle;
  marks: Marks;
  hint: Hint | null;
  isDone: boolean;
  /** The cell that the next digit goes to. */
  chosen: number | null;
  ui: Record<string, string>;
  format: (value: number) => string;
  clashes: ReturnType<typeof clashesOf>;
  /** The row and the column of a cell in words. */
  place: (cell: number) => string;
  onChoose: (cell: number) => void;
  /** 0 takes the digit away. With `isNote` it is a small note. */
  onWrite: (digit: number, isNote: boolean) => void;
};

const steps: Record<string, readonly [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

const spot = (row: number, column: number): CSSProperties => ({
  gridRow: row + 1,
  gridColumn: column + 1,
});

/** The board. It is one Tab stop; the arrow keys go from cell to cell. */
export function Board(props: BoardProps) {
  const { puzzle, marks, hint, isDone, chosen, ui, format, clashes, place } = props;
  const { onChoose, onWrite } = props;
  const { size, signs, givens } = puzzle;
  const board = useRef<HTMLDivElement | null>(null);
  const fits = useMemo(
    () => (hint ? fitsIn(puzzle, marks, hint) : new Map<number, number>()),
    [puzzle, marks, hint],
  );

  // On a phone a hint can lie outside the part of the board that is on the screen.
  useEffect(() => {
    if (!hint) return;
    board.current?.querySelector(`[data-cell="${hint.cell}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [hint]);

  /** The hint while its own cell is chosen: then the board shows the reason. */
  const reason = hint && hint.cell === chosen ? hint : null;
  const inSight = useMemo(() => {
    if (isDone || chosen === null || reason?.reason === 'wrong') return new Set<number>();
    // Every other reason also counts on what the row and the column already have.
    if (reason?.reason === 'place') return new Set(reason.cells);
    return new Set([
      ...puzzle.lines[Math.floor(chosen / size)],
      ...puzzle.lines[size + (chosen % size)],
    ]);
  }, [puzzle, size, reason, chosen, isDone]);

  function key(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey || chosen === null) return;
    const step = steps[event.key];
    if (step) {
      event.preventDefault();
      const [row, column] = [Math.floor(chosen / size) + step[0], (chosen % size) + step[1]];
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

  /** Small digits. When only one of them is left, the others are struck out. */
  const small = (mask: number, name: string, left = 0) => (
    <span className={name}>
      {digitsIn(mask).map((digit) => (
        <i
          key={digit}
          className={left && digit !== left ? 'is-out' : undefined}
          style={spot(Math.floor((digit - 1) / 3), (digit - 1) % 3)}
        >
          {format(digit)}
        </i>
      ))}
    </span>
  );

  function labelOf(cell: number): string {
    const written = marks.digits[cell] ? format(marks.digits[cell]) : '';
    const noted = digitsIn(fits.get(cell) ?? marks.notes[cell])
      .map(format)
      .join(' ');
    const isHinted = hint?.cell === cell && hint.reason !== 'wrong';
    const others = (one: 'low' | 'high', other: 'low' | 'high') =>
      signs
        .filter((sign) => sign[one] === cell)
        .map((sign) => place(sign[other]))
        .join('; ');
    const [less, more] = [others('low', 'high'), others('high', 'low')];
    return [
      place(cell),
      givens[cell]
        ? `${ui.given}: ${written}`
        : written || (isHinted ? `${ui.hint}: ${format(hint.digit)}` : ''),
      !written && !isHinted && noted && `${fits.has(cell) ? ui.hint : ui.notes}: ${noted}`,
      less && `${ui.less}: ${less}`,
      more && `${ui.more}: ${more}`,
    ]
      .filter(Boolean)
      .join('. ');
  }

  function insideOf(cell: number) {
    const digit = marks.digits[cell];
    if (digit) return <span className="stone-digit">{format(digit)}</span>;
    const fit = fits.get(cell);
    // A pair takes two digits away from what fits here, so the player sees all of them.
    if (hint?.cell === cell && fit) return small(fit, 'stone-notes is-hint', hint.digit);
    if (hint?.cell === cell) {
      return <span className="stone-digit is-hint">{format(hint.digit)}</span>;
    }
    return fit ? small(fit, 'stone-notes is-hint') : small(marks.notes[cell], 'stone-notes');
  }

  function drawSign(low: number, high: number, index: number) {
    const first = Math.min(low, high);
    const isAcross = Math.abs(high - low) === 1;
    const opens = isAcross ? (high > low ? 'right' : 'left') : high > low ? 'down' : 'up';
    const isBecause = reason?.reason === 'sign' && (low === reason.cell || high === reason.cell);
    const isBroken = clashes.signs.has(index);
    return (
      <span
        key={index}
        className={`stone-sign is-${opens}${isBroken ? ' is-broken' : isBecause ? ' is-because' : ''}`}
        style={spot(
          Math.floor(first / size) * 2 + (isAcross ? 0 : 1),
          (first % size) * 2 + (isAcross ? 1 : 0),
        )}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4.5">
          <path d="M19 4 5 12l14 8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }

  return (
    <div
      ref={board}
      className={`stone-board${isDone ? ' is-done' : ''}`}
      role="group"
      aria-label={ui.boardLabel}
      dir="ltr"
      style={{ '--size': size } as CSSProperties}
      data-early-tap="ignore"
      onKeyDown={key}
    >
      {signs.map(({ low, high }, index) => drawSign(low, high, index))}
      {givens.map((given, cell) => {
        const classes = [
          'stone-cell',
          given > 0 && 'is-given',
          inSight.has(cell) && 'is-line',
          reason?.reason === 'pair' && reason.cells.includes(cell) && 'is-seen',
          clashes.cells.has(cell) && 'is-clash',
          chosen === cell && !isDone && 'is-chosen',
          hint?.cell === cell && (hint.reason === 'wrong' ? 'is-wrong' : 'is-because'),
        ];
        return (
          <button
            key={cell}
            type="button"
            data-cell={cell}
            className={classes.filter(Boolean).join(' ')}
            style={spot(Math.floor(cell / size) * 2, (cell % size) * 2)}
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
