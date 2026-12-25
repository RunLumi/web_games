import { useEffect, useMemo, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { fitsIn, stateOf, type Hint, type Marks, type Puzzle } from './rules';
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
  onChoose: (cell: number) => void;
  /** 0 takes the digit away. With `isNote` it is a small note. */
  onWrite: (digit: number, isNote: boolean) => void;
};
type Clue = { row: number; column: number; across?: number; down?: number };

const steps: Record<string, readonly [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/** Every dark cell, with the runs that start beside it and below it. */
function cluesOf({ width, height, cells, runs }: Puzzle): Clue[] {
  const open = new Set(cells.map(({ row, column }) => row * width + column));
  const starts = new Map<number, Pick<Clue, 'across' | 'down'>>();
  for (const [run, { cells: inRun, isRow }] of runs.entries()) {
    const { row, column } = cells[inRun[0]];
    const at = row * width + column - (isRow ? 1 : width);
    starts.set(at, { ...starts.get(at), [isRow ? 'across' : 'down']: run });
  }
  return Array.from({ length: width * height }, (_, at) => at)
    .filter((at) => !open.has(at))
    .map((at) => ({ row: Math.floor(at / width), column: at % width, ...starts.get(at) }));
}

const spot = (row: number, column: number): CSSProperties => ({
  gridRow: row + 1,
  gridColumn: column + 1,
});

/** The board. It is one Tab stop; the arrow keys go from cell to cell and skip the dark ones. */
export function Board(props: BoardProps) {
  const { puzzle, marks, hint, isDone, chosen, ui, format, onChoose, onWrite } = props;
  const { width, height, cells, runs, runsOf } = puzzle;
  const board = useRef<HTMLDivElement | null>(null);
  const clues = useMemo(() => cluesOf(puzzle), [puzzle]);
  const states = useMemo(() => runs.map((_, run) => stateOf(puzzle, marks, run)), [puzzle, marks]);
  const fits = useMemo(
    () => (hint ? fitsIn(puzzle, marks, hint) : new Map<number, number>()),
    [puzzle, marks, hint],
  );

  // On a phone a hint can lie outside the part of the board that is on the screen.
  useEffect(() => {
    if (!hint) return;
    board.current?.querySelector(`[data-cell="${hint.cell}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [hint]);

  const inSight = useMemo(() => {
    if (isDone) return new Set<number>();
    if (chosen === null) return new Set<number>();
    if (hint?.cell === chosen && hint.reason === 'wrong') return new Set<number>();
    // The reason of a hint is about one sum, unless it needs both.
    if (hint?.cell === chosen && hint.reason !== 'cross') return new Set(runs[hint.run].cells);
    return new Set(runsOf[chosen].flatMap((run) => runs[run].cells));
  }, [runs, runsOf, hint, chosen, isDone]);

  function key(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey || chosen === null) return;
    const step = steps[event.key];
    if (step) {
      event.preventDefault();
      let { row, column } = cells[chosen];
      while (row > 0 && column > 0 && row < height && column < width) {
        row += step[0];
        column += step[1];
        const next = cells.findIndex((cell) => cell.row === row && cell.column === column);
        if (next < 0) continue;
        board.current?.querySelector<HTMLElement>(`[data-cell="${next}"]`)?.focus();
        return;
      }
      return;
    }
    if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') {
      event.preventDefault();
      onWrite(0, false);
      return;
    }
    // Where digits need Shift, `key` is the digit; elsewhere Shift and a digit is a note.
    const typed = /^[1-9]$/.exec(event.key)?.[0];
    const digit = typed ?? /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1];
    if (!digit || event.repeat) return;
    event.preventDefault();
    onWrite(Number(digit), !typed && event.shiftKey);
  }

  const sumOf = (run: number | undefined, name: string) =>
    run !== undefined && (
      <b className={`cab-sum is-${name} is-${isDone ? 'done' : states[run]}`}>{format(runs[run].sum)}</b>
    );
  const small = (mask: number, name: string) => (
    <span className={name}>
      {digitsIn(mask).map((digit) => (
        <i key={digit} style={spot(Math.floor((digit - 1) / 3), (digit - 1) % 3)}>
          {format(digit)}
        </i>
      ))}
    </span>
  );

  function labelOf(cell: number): string {
    const { row, column } = cells[cell];
    const [across, down] = runsOf[cell].map((run) => format(runs[run].sum));
    const small = digitsIn(fits.get(cell) ?? marks.notes[cell])
      .map(format)
      .join(' ');
    const isHinted = hint?.cell === cell && hint.reason !== 'wrong';
    return [
      `${ui.row} ${format(row + 1)}, ${ui.column} ${format(column + 1)}`,
      `${ui.across} ${across}, ${ui.down} ${down}`,
      marks.digits[cell]
        ? format(marks.digits[cell])
        : isHinted
          ? `${ui.hint}: ${format(hint.digit)}`
          : small && `${fits.has(cell) ? ui.hint : ui.notes}: ${small}`,
    ]
      .filter(Boolean)
      .join('. ');
  }

  function insideOf(cell: number) {
    const digit = marks.digits[cell];
    if (digit) return <span className="cab-digit">{format(digit)}</span>;
    if (hint?.cell === cell) return <span className="cab-digit is-hint">{format(hint.digit)}</span>;
    const fit = fits.get(cell);
    return fit ? small(fit, 'cab-notes is-hint') : small(marks.notes[cell], 'cab-notes');
  }

  return (
    <div
      ref={board}
      className={`cab-board${isDone ? ' is-done' : ''}`}
      role="group"
      aria-label={ui.boardLabel}
      dir="ltr"
      style={{ '--across': width, '--down': height } as CSSProperties}
      data-early-tap="ignore"
      onKeyDown={key}
    >
      {clues.map(({ row, column, across, down }) => (
        <span
          key={`${row}-${column}`}
          className={`cab-clue${across === undefined && down === undefined ? ' is-blank' : ''}`}
          style={spot(row, column)}
          aria-hidden="true"
        >
          {sumOf(across, 'across')}
          {sumOf(down, 'down')}
        </span>
      ))}
      {cells.map(({ row, column }, cell) => {
        const classes = [
          'cab-cell',
          inSight.has(cell) && 'is-line',
          chosen === cell && !isDone && 'is-chosen',
          hint?.cell === cell && (hint.reason === 'wrong' ? 'is-wrong' : 'is-because'),
        ];
        return (
          <button
            key={cell}
            type="button"
            data-cell={cell}
            className={classes.filter(Boolean).join(' ')}
            style={spot(row, column)}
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
