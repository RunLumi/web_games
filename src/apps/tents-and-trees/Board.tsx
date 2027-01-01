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
  EMPTY,
  fill,
  GRASS,
  ruledOut,
  TENT,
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
  /** Grass laid or taken away with one stroke, or one mark set with a key. */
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
  t: TENT,
  x: GRASS,
  g: GRASS,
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

export const Tent = () => (
  <svg className="camp-tent" viewBox="0 0 24 24" aria-hidden="true">
    <path className="is-cloth" d="M12 3.5 22 20.5H2z" />
    <path className="is-door" d="M12 10.5 16 20.5H8z" />
    <path className="is-pole" d="M12 3.5 10.6 1.4M12 3.5l1.4-2.1" />
  </svg>
);
const Tree = () => (
  <svg className="camp-tree" viewBox="0 0 24 24" aria-hidden="true">
    <path className="is-trunk" d="M10.4 17h3.2v5.5h-3.2z" />
    <path className="is-crown" d="M12 1.5 17 8h-2.3l4 5h-2.5l4.3 5.5h-17L7.8 13H5.3l4-5H7z" />
  </svg>
);
const Grass = () => (
  <svg className="camp-grass" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 17V9.5M8.5 17 6.5 12M15.5 17l2-5" />
  </svg>
);

/** The map with its numbers. The squares are one Tab stop; the arrow keys go from square to square. */
export function Board(props: BoardProps) {
  const { puzzle, marks, hint, isDone, ui, format, onTap, onPaint } = props;
  const { size, trees, counts } = puzzle;
  const [current, setCurrent] = useState(0);
  const [stroke, setStroke] = useState<Stroke | null>(null);
  const strokeRef = useRef<Stroke | null>(null);
  const board = useRef<HTMLDivElement | null>(null);
  /** The pointer has drawn, so the click that follows does nothing. */
  const isSpent = useRef(false);
  /** The cell where the pointer last came down. */
  const pressed = useRef<number | null>(null);
  const at = current < marks.length ? current : 0;
  const isTree = useMemo(() => new Set(trees), [trees]);
  const out = useMemo(() => ruledOut(puzzle, marks), [puzzle, marks]);
  const clashes = useMemo(() => clashesOf(puzzle, marks), [puzzle, marks]);
  const shown = stroke && stroke.mark !== null ? fill(puzzle, marks, stroke.cells, stroke.mark) : marks;
  const pitched = counts.map(
    (_, line) =>
      marks.filter(
        (mark, cell) =>
          mark === TENT &&
          (line < size ? Math.floor(cell / size) === line : cell % size === line - size),
      ).length,
  );

  const follow = (next: Stroke | null) => {
    strokeRef.current = next;
    setStroke(next);
  };

  // Another puzzle ends whatever was going on.
  useEffect(() => follow(null), [puzzle]);

  // On a phone a hint can lie outside the part of the board that is on the screen.
  useEffect(() => {
    if (!hint) return;
    board.current?.querySelector(`[data-cell="${hint.adds[0]}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [hint]);

  function cellAt({ clientX, clientY }: PointerEvent): number | null {
    const box = board.current!.getBoundingClientRect();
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
    // A stroke that starts on a tent draws nothing, but it is no tap either.
    const mark = marks[from] === TENT ? null : marks[from] === GRASS ? EMPTY : GRASS;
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
    if (cell === now.last) return;
    // A finger that only wobbles over an edge still taps.
    const side = board.current!.getBoundingClientRect().width / size;
    const isFar = Math.hypot(event.clientX - now.x, event.clientY - now.y) > side * DRAG_START;
    if (!isSpent.current && !isFar) return;
    // Leaving the map takes a tap back too.
    isSpent.current = true;
    if (cell === null || now.mark === null) return;
    // A stroke only changes squares like the first one, and never a tent, a tree or what is grass anyway.
    const wanted = now.mark === GRASS ? EMPTY : GRASS;
    const fresh = [now.from, ...between(size, now.last, cell)].filter(
      (one) => marks[one] === wanted && !isTree.has(one) && (wanted === GRASS || !out.has(one)),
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
      board.current?.querySelector<HTMLElement>(`[data-cell="${row * size + column}"]`)?.focus();
      return;
    }
    const mark = keyMarks[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (mark === undefined || event.repeat || isDone || isTree.has(at)) return;
    event.preventDefault();
    if (marks[at] !== mark) onPaint([at], mark);
  }

  const because = new Set(hint?.cells);
  const added = new Set(hint?.adds);
  const isWrong = hint?.reason === 'wrong';

  function labelOf(cell: number): string {
    const state = isTree.has(cell)
      ? ui.tree
      : marks[cell] === TENT
        ? ui.tent
        : marks[cell] === GRASS || out.has(cell)
          ? ui.grass
          : ui.empty;
    const [row, column] = [Math.floor(cell / size), cell % size];
    const lineOf = (name: string, place: number, line: number) =>
      `${name} ${format(place + 1)} (${format(pitched[line])}/${format(counts[line])})`;
    return [
      `${lineOf(ui.row, row, row)}, ${lineOf(ui.column, column, size + column)}`,
      state,
      clashes.has(cell) && ui.clash.replace(/[.。।]$/, ''),
      added.has(cell) && `${ui.hint}: ${isWrong ? ui.empty : hint!.isTent ? ui.tent : ui.grass}`,
    ]
      .filter(Boolean)
      .join('. ');
  }

  function insideOf(cell: number) {
    if (isTree.has(cell)) return <Tree />;
    if (added.has(cell) && !isWrong) return hint!.isTent ? <Tent /> : <Grass />;
    if (shown[cell] === TENT) return <Tent />;
    return shown[cell] === GRASS || out.has(cell) ? <Grass /> : null;
  }

  const numbersOf = (from: number, side: string) => (
    <div className={`camp-counts is-${side}`} aria-hidden="true">
      {counts.slice(from, from + size).map((count, index) => {
        const line = from + index;
        const look = [
          pitched[line] === count && 'is-met',
          pitched[line] > count && 'is-over',
          hint?.line === line && 'is-because',
        ];
        return (
          <span key={line} data-line={line} className={look.filter(Boolean).join(' ')}>
            {format(count)}
          </span>
        );
      })}
    </div>
  );

  return (
    <div className="camp-map" dir="ltr" style={{ '--across': size } as CSSProperties}>
      {numbersOf(size, 'top')}
      {numbersOf(0, 'side')}
      <div
        ref={board}
        className={`camp-board${isDone ? ' is-done' : ''}`}
        role="group"
        aria-label={ui.boardLabel}
        data-early-tap="ignore"
        onKeyDown={key}
        onPointerDown={press}
        onPointerMove={move}
        onPointerUp={lift}
        onPointerCancel={lift}
        onClick={click}
      >
        {marks.map((_, cell) => {
          const isGrass = shown[cell] === GRASS || (out.has(cell) && shown[cell] !== TENT);
          const classes = [
            'camp-cell',
            isTree.has(cell) && 'is-tree',
            isGrass && 'is-grass',
            isGrass && shown[cell] !== GRASS && 'is-out',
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
      </div>
    </div>
  );
}
