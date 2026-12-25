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
import {
  clashesOf,
  CROSS,
  EMPTY,
  fill,
  ruledOut,
  STAR,
  type Hint,
  type Marks,
  type Puzzle,
} from './rules';

type BoardProps = {
  puzzle: Puzzle;
  marks: Marks;
  hint: Hint | null;
  isDone: boolean;
  ui: Record<string, string>;
  format: (value: number) => string;
  onTap: (cell: number) => void;
  /** Crosses drawn or wiped away with one stroke, or one mark set with a key. */
  onPaint: (cells: readonly number[], mark: number) => void;
};
type Stroke = {
  id: number;
  from: number;
  /** Where the finger came down, on the screen. */
  x: number;
  y: number;
  /** The cell where the finger was last seen. */
  last: number;
  mark: number | null;
  cells: readonly number[];
};

/** A finger that moved further than this part of a cell draws. */
const DRAG_START = 0.45;

const steps: Record<string, readonly [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};
const keyMarks: Record<string, number> = {
  x: CROSS,
  s: STAR,
  '*': STAR,
  Backspace: EMPTY,
  Delete: EMPTY,
};

/** The cells after the first one up to the second: a quick finger skips some. */
function between(size: number, from: number, to: number): number[] {
  const [row, column] = [Math.floor(from / size), from % size];
  const [down, right] = [Math.floor(to / size) - row, (to % size) - column];
  const count = Math.max(Math.abs(down), Math.abs(right));
  return Array.from({ length: count }, (_, index) => {
    const part = (index + 1) / count;
    return Math.round(row + down * part) * size + Math.round(column + right * part);
  });
}

/** The seams between patches, as one path along the cell edges. */
function seamsOf({ size, areas }: Puzzle): string {
  const lines: string[] = [];
  areas.forEach((area, cell) => {
    const [row, column] = [Math.floor(cell / size), cell % size];
    if (column + 1 < size && areas[cell + 1] !== area) lines.push(`M${column + 1} ${row}v1`);
    if (row + 1 < size && areas[cell + size] !== area) lines.push(`M${column} ${row + 1}h1`);
  });
  return lines.join('');
}

export function Star() {
  return (
    <svg className="quilt-star" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.4l-6.1 3.4 1.4-6.8-5.1-4.7 6.9-.8z" />
    </svg>
  );
}
const Cross = () => (
  <svg className="quilt-cross" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 7l10 10M17 7L7 17" />
  </svg>
);

/** The quilt. It is one Tab stop; the arrow keys go from cell to cell. */
export function Board(props: BoardProps) {
  const { puzzle, marks, hint, isDone, ui, format, onTap, onPaint } = props;
  const { size, areas } = puzzle;
  const [current, setCurrent] = useState(0);
  const [stroke, setStroke] = useState<Stroke | null>(null);
  const strokeRef = useRef<Stroke | null>(null);
  const quilt = useRef<HTMLDivElement | null>(null);
  /** The pointer has drawn, so the click that follows does nothing. */
  const isSpent = useRef(false);
  /** The cell where the pointer last came down. */
  const pressed = useRef<number | null>(null);
  const at = current < areas.length ? current : 0;
  const seams = useMemo(() => seamsOf(puzzle), [puzzle]);
  const out = useMemo(() => ruledOut(puzzle, marks), [puzzle, marks]);
  const clashes = useMemo(() => clashesOf(puzzle, marks), [puzzle, marks]);
  const shown = stroke && stroke.mark !== null ? fill(marks, stroke.cells, stroke.mark) : marks;

  const follow = (next: Stroke | null) => {
    strokeRef.current = next;
    setStroke(next);
  };

  // Another puzzle ends whatever was going on.
  useEffect(() => follow(null), [puzzle]);

  // On a phone a hint can lie outside the part of the board that is on the screen.
  useEffect(() => {
    if (!hint) return;
    quilt.current?.querySelector(`[data-cell="${hint.adds[0]}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [hint]);

  function cellAt({ clientX, clientY }: PointerEvent): number | null {
    const box = quilt.current!.getBoundingClientRect();
    const column = Math.floor(((clientX - box.left) / box.width) * size);
    const row = Math.floor(((clientY - box.top) / box.height) * size);
    return row >= 0 && column >= 0 && row < size && column < size ? row * size + column : null;
  }

  function press(event: PointerEvent<HTMLDivElement>) {
    // A second finger changes nothing about the first one.
    if (!event.isPrimary || strokeRef.current) return;
    isSpent.current = false;
    const from = cellAt(event);
    pressed.current = from;
    if (isDone || event.button !== 0 || from === null) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    // A stroke that starts on a star draws nothing, but it is no tap either.
    const mark = marks[from] === STAR ? null : marks[from] === CROSS ? EMPTY : CROSS;
    follow({
      id: event.pointerId,
      from,
      x: event.clientX,
      y: event.clientY,
      last: from,
      mark,
      cells: [],
    });
  }

  function move(event: PointerEvent) {
    const now = strokeRef.current;
    if (now?.id !== event.pointerId) return;
    const cell = cellAt(event);
    if (cell === null || cell === now.last) return;
    // A finger that only wobbles over an edge still taps.
    const side = quilt.current!.getBoundingClientRect().width / size;
    const isFar = Math.hypot(event.clientX - now.x, event.clientY - now.y) > side * DRAG_START;
    if (!isSpent.current && !isFar) return;
    isSpent.current = true;
    if (now.mark === null) return;
    // A stroke only changes cells like the first one, and never a star or a cross that is there anyway.
    const wanted = now.mark === CROSS ? EMPTY : CROSS;
    const fresh = [now.from, ...between(size, now.last, cell)].filter(
      (one) => marks[one] === wanted && (wanted === CROSS || !out.has(one)),
    );
    follow({ ...now, last: cell, cells: [...new Set([...now.cells, ...fresh])] });
  }

  function lift(event: PointerEvent) {
    const now = strokeRef.current;
    if (now?.id !== event.pointerId) return;
    follow(null);
    if (event.type === 'pointerup' && now.mark !== null && now.cells.length)
      onPaint(now.cells, now.mark);
  }

  /** Taps, Enter, Space and screen readers. */
  function click(event: MouseEvent) {
    if (isDone || (event.detail > 0 && isSpent.current)) return;
    // A captured pointer sends its click to the board, so the place where it came down says it.
    const cell =
      event.detail > 0
        ? pressed.current
        : Number((event.target as Element).closest<HTMLElement>('[data-cell]')?.dataset.cell ?? -1);
    if (cell === null || cell < 0) return;
    setCurrent(cell);
    onTap(cell);
  }

  function key(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = steps[event.key];
    if (step) {
      event.preventDefault();
      const row = Math.floor(at / size) + step[0];
      const column = (at % size) + step[1];
      if (row < 0 || column < 0 || row >= size || column >= size) return;
      quilt.current?.querySelector<HTMLElement>(`[data-cell="${row * size + column}"]`)?.focus();
      return;
    }
    const mark = keyMarks[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (mark === undefined || event.repeat || isDone) return;
    event.preventDefault();
    if (marks[at] !== mark) onPaint([at], mark);
  }

  const because = new Set(hint?.cells);
  const added = new Set(hint?.adds);
  const isWrong = hint?.reason === 'wrong';

  function labelOf(cell: number): string {
    const state =
      marks[cell] === STAR ? ui.star : marks[cell] === CROSS || out.has(cell) ? ui.cross : ui.empty;
    const place = `${ui.row} ${format(Math.floor(cell / size) + 1)}, ${ui.column} ${format((cell % size) + 1)}`;
    return `${place}. ${ui.area} ${format(areas[cell] + 1)}. ${state}`;
  }

  function insideOf(cell: number) {
    if (added.has(cell) && !isWrong) return hint!.isStar ? <Star /> : <Cross />;
    if (shown[cell] === STAR) return <Star />;
    return shown[cell] === CROSS || out.has(cell) ? <Cross /> : null;
  }

  return (
    <div
      ref={quilt}
      className={`quilt-board${isDone ? ' is-done' : ''}`}
      role="group"
      aria-label={ui.boardLabel}
      dir="ltr"
      style={{ '--across': size } as CSSProperties}
      data-early-tap="ignore"
      onKeyDown={key}
      onPointerDown={press}
      onPointerMove={move}
      onPointerUp={lift}
      onPointerCancel={lift}
      onClick={click}
    >
      {areas.map((area, cell) => {
        const classes = [
          'quilt-cell',
          `is-patch-${area}`,
          out.has(cell) && marks[cell] !== STAR && 'is-out',
          clashes.has(cell) && 'is-clash',
          because.has(cell) && !isWrong && 'is-because',
          added.has(cell) && (isWrong ? 'is-wrong' : 'is-hint'),
        ];
        return (
          <button
            key={cell}
            type="button"
            data-cell={cell}
            className={classes.filter(Boolean).join(' ')}
            tabIndex={cell === at ? 0 : -1}
            aria-label={labelOf(cell)}
            onFocus={() => setCurrent(cell)}
          >
            {insideOf(cell)}
          </button>
        );
      })}
      <svg className="quilt-seams" viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <path className="is-seam" d={seams} />
        <path className="is-thread" d={seams} />
      </svg>
    </div>
  );
}
