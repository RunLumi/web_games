import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { IconX } from '@tabler/icons-react';
import {
  CROSSED,
  FILLED,
  OPEN,
  paintCells,
  seenMarks,
  strokeCells,
  type Hint,
  type Mark,
  type Marks,
  type Puzzle,
} from './rules';
import { cellsOf, clueFor, isLineDone, type Clue, type Line } from './solver';

type BoardProps = {
  puzzle: Puzzle;
  marks: Marks;
  hint: Hint | null;
  tool: Mark;
  isDone: boolean;
  ui: Record<string, string>;
  format: (value: number) => string;
  onPaint: (cells: readonly number[], tool: Mark) => void;
};
type Stroke = { id: number; from: number; to: number; tool: Mark };

const RIGHT_BUTTON = 2;
/** Room for a clue, in the size of its digits: a digit, a gap and the space beside them. */
const [DIGIT, GAP, EDGE, LINE] = [0.62, 0.4, 0.5, 1.2];
/** Digits of other scripts come from fonts of the device, so they are measured once it is known. */
const WIDE_DIGIT = 0.8;
const MEASURE_PX = 100;
const widthOf = (clue: Clue, digit: number) =>
  clue.join('').length * digit + (clue.length - 1) * GAP + EDGE;

/** The widest digit in the font that this device really uses for the clues. */
function measureDigit(clue: Element, format: (value: number) => string): number | null {
  const pen = document.createElement('canvas').getContext('2d');
  if (!pen) return null;
  pen.font = `700 ${MEASURE_PX}px ${getComputedStyle(clue).fontFamily}`;
  const widths = Array.from({ length: 10 }, (_, digit) => pen.measureText(format(digit)).width);
  return Math.max(...widths) / MEASURE_PX;
}

/** The size of the clues beside the squares; `game.css` uses the same number. */
const CLUE_SCALE = 0.52;
/** Smaller squares cannot be hit, so the board is then moved with the finger instead. */
const MIN_SQUARE_PX = 20;
const BORDERS_PX = 6;

/** The picture with its clues. It is one Tab stop; the arrow keys reach every square and clue. */
export function Board({ puzzle, marks, hint, tool, isDone, ui, format, onPaint }: BoardProps) {
  const { size, clues, picture } = puzzle;
  // Row 0 and column 0 hold the clues.
  const [current, setCurrent] = useState({ row: 1, column: 1 });
  const [stroke, setStroke] = useState<Stroke | null>(null);
  const strokeRef = useRef<Stroke | null>(null);
  const grid = useRef<HTMLDivElement | null>(null);
  /** The pointer has done its work, so the click that follows does nothing. */
  const isSpent = useRef(false);
  /** A board wider than the screen is moved with the finger, and a tap marks one square. */
  const [isWider, setIsWider] = useState(false);
  const at = current.row > size || current.column > size ? { row: 1, column: 1 } : current;

  const painted = stroke
    ? paintCells(marks, strokeCells(size, stroke.from, stroke.to), stroke.tool)
    : marks;
  const seen = isDone ? marks : seenMarks(puzzle, painted);

  const follow = (next: Stroke | null) => {
    strokeRef.current = next;
    setStroke(next);
  };

  const hasOwnDigits = format(8) !== '8';
  const [ownDigit, setOwnDigit] = useState(WIDE_DIGIT);
  const digit = hasOwnDigits ? ownDigit : DIGIT;
  const gutter = Math.max(...clues.rows.map((runs) => widthOf(runs, digit)));
  const across = size + gutter * CLUE_SCALE;

  useLayoutEffect(() => {
    const sample = grid.current?.querySelector('.tile-clue');
    const width = hasOwnDigits && sample ? measureDigit(sample, format) : null;
    if (width) setOwnDigit(Math.max(DIGIT, width));
  }, [hasOwnDigits, format, puzzle]);

  useLayoutEffect(() => {
    const stage = grid.current?.parentElement;
    if (!stage) return;
    const measure = () => setIsWider(stage.clientWidth - BORDERS_PX < across * MIN_SQUARE_PX);
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(stage);
    return () => watcher.disconnect();
  }, [across]);

  // Another picture ends a stroke that is still going on.
  useEffect(() => follow(null), [puzzle]);

  // On a phone a hint can lie outside the part of the board that is on the screen.
  useEffect(() => {
    if (!hint) return;
    grid.current
      ?.querySelector(`[data-square="${hint.cells[0]}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [hint]);

  /** The square under a point, or the closest one. */
  function cellAt(x: number, y: number): number {
    const first = grid.current?.querySelector('[data-square]')?.getBoundingClientRect();
    if (!first) return 0;
    const step = (distance: number, side: number) =>
      Math.max(0, Math.min(size - 1, Math.floor(distance / side)));
    return step(y - first.top, first.height) * size + step(x - first.left, first.width);
  }

  function press(event: PointerEvent<HTMLDivElement>) {
    // A second finger changes nothing about the first one.
    if (!event.isPrimary || strokeRef.current) return;
    isSpent.current = false;
    const isOnSquare = (event.target as Element).closest('[data-square]');
    const isRight = event.button === RIGHT_BUTTON;
    if (isDone || !isOnSquare || (event.button !== 0 && !isRight)) return;
    if (isWider && event.pointerType !== 'mouse') return;
    const cell = cellAt(event.clientX, event.clientY);
    isSpent.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    follow({ id: event.pointerId, from: cell, to: cell, tool: isRight ? CROSSED : tool });
  }

  function move(event: PointerEvent) {
    const now = strokeRef.current;
    if (now?.id !== event.pointerId) return;
    const cell = cellAt(event.clientX, event.clientY);
    if (cell === now.to) return;
    follow({ ...now, to: cell });
    const end = strokeCells(size, now.from, cell).at(-1) ?? cell;
    setCurrent({ row: Math.floor(end / size) + 1, column: (end % size) + 1 });
  }

  function lift(event: PointerEvent) {
    const now = strokeRef.current;
    if (now?.id !== event.pointerId) return;
    follow(null);
    if (event.type === 'pointerup') onPaint(strokeCells(size, now.from, now.to), now.tool);
  }

  /** Keys, screen readers and taps on a board that is moved with the finger. */
  function click(event: MouseEvent) {
    const isPointer = event.detail > 0;
    if (isPointer && isSpent.current) return;
    const square = (event.target as Element).closest<HTMLElement>('[data-square]');
    if (isDone || !square) return;
    // Phones move a near miss to another square; the finger itself says which one was meant.
    const cell = isPointer ? cellAt(event.clientX, event.clientY) : Number(square.dataset.square);
    onPaint([cell], tool);
  }

  function key(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // The code finds the same key on keyboards that write other letters.
    if (event.code === 'KeyX' || event.key.toLowerCase() === 'x') {
      event.preventDefault();
      const isSquare = at.row > 0 && at.column > 0;
      if (!event.repeat && !isDone && isSquare) onPaint([(at.row - 1) * size + at.column - 1], CROSSED);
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
    const row = Math.min(size, Math.max(0, at.row + down));
    const column = Math.min(size, Math.max(0, at.column + right));
    if (row || column) {
      grid.current?.querySelector<HTMLElement>(`[data-place="${row}-${column}"]`)?.focus();
    }
  }

  const names = { [OPEN]: ui.empty, [FILLED]: ui.filled, [CROSSED]: ui.crossed };
  const place = (row: number, column: number) => ({
    'data-place': `${row}-${column}`,
    tabIndex: row === at.row && column === at.column ? 0 : -1,
    onFocus: () => setCurrent({ row, column }),
  });

  function clue(line: Line) {
    const isMet = isDone || isLineDone(size, clues, painted, line);
    const { isRow, index } = line;
    const runs = clueFor(clues, line);
    const isHinted = hint?.line?.isRow === isRow && hint.line.index === index;
    const classes = [
      'tile-clue',
      isRow ? 'is-row' : 'is-column',
      isMet && 'is-met',
      !isDone && (isRow ? at.row : at.column) === index + 1 && 'is-here',
      index > 0 && index % 5 === 0 && 'is-fifth',
      isHinted && 'is-because',
    ];
    return (
      <div
        key={`${isRow}-${index}`}
        {...place(isRow ? index + 1 : 0, isRow ? 0 : index + 1)}
        role="img"
        className={classes.filter(Boolean).join(' ')}
        aria-label={`${isRow ? ui.row : ui.column} ${format(index + 1)}: ${runs.map(format).join(', ')}${isMet ? ` (${ui.filled})` : ''}`}
      >
        {runs.map((run, step) => (
          <span key={step}>{format(run)}</span>
        ))}
      </div>
    );
  }

  const because = new Set(hint?.line ? cellsOf(size, hint.line) : []);
  function square(cell: number) {
    const [row, column] = [Math.floor(cell / size), cell % size];
    const mark = seen[cell];
    const isHint = hint?.cells.includes(cell);
    const classes = [
      'tile-square',
      mark === FILLED && 'is-filled',
      isDone && picture[cell] > 0 && `is-glaze-${picture[cell]}`,
      row > 0 && row % 5 === 0 && 'is-fifth-row',
      column > 0 && column % 5 === 0 && 'is-fifth-column',
      because.has(cell) && 'is-because',
      isHint &&
        (hint?.reason === 'wrong' ? 'is-wrong' : hint?.isFilled ? 'is-hint' : 'is-hint is-empty'),
    ];
    return (
      <button
        key={cell}
        type="button"
        data-square={cell}
        {...place(row + 1, column + 1)}
        className={classes.filter(Boolean).join(' ')}
        aria-label={`${ui.row} ${format(row + 1)}, ${ui.column} ${format(column + 1)}: ${names[mark]}`}
      >
        {!isDone && (mark === CROSSED || (isHint && !hint?.isFilled && hint?.reason !== 'wrong')) && (
          <IconX aria-hidden="true" className={marks[cell] === CROSSED ? '' : 'is-soft'} />
        )}
      </button>
    );
  }

  const style = {
    '--size': size,
    '--gutter': gutter,
    '--head': Math.max(...clues.columns.map((runs) => runs.length)) * LINE + EDGE,
  } as CSSProperties;

  return (
    <div
      ref={grid}
      className={`tile-board${isWider ? ' is-wider' : ''}${isDone ? ' is-done' : ''}`}
      role="group"
      aria-label={ui.boardLabel}
      dir="ltr"
      style={style}
      data-early-tap="ignore"
      onKeyDown={key}
      onPointerDown={press}
      onPointerMove={move}
      onPointerUp={lift}
      onPointerCancel={lift}
      onClick={click}
      onContextMenu={(event) => event.preventDefault()}
    >
      <span className="tile-corner" aria-hidden="true" />
      {clues.columns.map((_, index) => clue({ isRow: false, index }))}
      {clues.rows.map((_, index) => [
        clue({ isRow: true, index }),
        ...cellsOf(size, { isRow: true, index }).map(square),
      ])}
    </div>
  );
}
