import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { widestPart } from '../../lib/game/word-size';
import { isRightToLeft } from '../../lib/game/letters';
import { cellsAlong, type Hint, type Line, type Marks, type Puzzle } from './rules';

type BoardProps = {
  puzzle: Puzzle;
  marks: Marks;
  hint: Hint | null;
  isDone: boolean;
  ui: Record<string, string>;
  format: (value: number) => string;
  /** Someone has marked a line with two ends. */
  onLine: (line: Line) => void;
  /** The letters under the finger, which hides them, or nothing. */
  onRead: (text: string) => void;
};
type Point = { down: number; along: number };
type Drag = { id: number; from: number; to: number; before: number | null; hasMoved: boolean };

/** Six pens. Neighbours in the list differ, and a crossing mixes them. */
export const PENS = 6;
const SPAN = 0.37;

/** Where the middle of a square is in the picture. Words of Arabic and Hebrew start at the right. */
const middleOf = (size: number, isTurned: boolean) => (cell: number) => ({
  x: (isTurned ? size - 1 - (cell % size) : cell % size) + 0.5,
  y: Math.floor(cell / size) + 0.5,
});

/** The strokes of the pens, also on the page with the answers. */
export function Strokes({ puzzle, marks }: { puzzle: Puzzle; marks: Marks }) {
  const middle = middleOf(puzzle.size, isTurnedFor(puzzle));
  return marks.map(({ word, line }) => {
    const [from, to] = line.map(middle);
    return (
      <line
        key={word}
        className={`seek-stroke is-pen-${word % PENS}`}
        x1={from.x}
        y1={from.y}
        x2={to.x}
        y2={to.y}
      />
    );
  });
}

/** In a list of both kinds, the direction of most words. */
export const isTurnedFor = ({ entries }: Puzzle): boolean =>
  entries.filter(({ text }) => isRightToLeft(text)).length * 2 > entries.length;

/** Joined letters and vowel signs beside a letter need more room than one letter. */
const roomOf = (letter: string) => {
  const width = widestPart(letter);
  return width > 2 ? ' is-widest' : width > 1.5 ? ' is-wide' : '';
};

/** The letters. The board is one Tab stop; the arrow keys go from square to square. */
export function Board({ puzzle, marks, hint, isDone, ui, format, onLine, onRead }: BoardProps) {
  const { size, cells } = puzzle;
  const board = useRef<HTMLDivElement | null>(null);
  const drag = useRef<Drag | null>(null);
  /** The first letter of a word, chosen by a tap or a key. */
  const [chosen, setChosen] = useState<number | null>(null);
  const [aim, setAim] = useState<Line | null>(null);
  const [focused, setFocused] = useState(0);
  const isTurned = isTurnedFor(puzzle);
  const middle = middleOf(size, isTurned);
  const tabStop = focused < cells.length ? focused : 0;
  const found = new Set(marks.flatMap(({ line }) => cellsAlong(size, line) ?? []));

  useEffect(() => {
    drag.current = null;
    setChosen(null);
    setAim(null);
    setFocused(0);
  }, [puzzle]);
  // On a phone a hint can lie outside the part of the board that is on the screen.
  useEffect(() => {
    if (!hint) return;
    board.current?.querySelector(`[data-cell="${hint.line[0]}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [hint]);

  function pointOf(event: PointerEvent): Point {
    const box = board.current!.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * size;
    return {
      down: ((event.clientY - box.top) / box.height) * size,
      along: isTurned ? size - x : x,
    };
  }

  /** The line from a square in the nearest of the eight directions, as far as the finger has gone. */
  function aimAt(from: number, { down, along }: Point): number {
    const row = Math.floor(from / size);
    const column = from % size;
    const [y, x] = [down - row - 0.5, along - column - 0.5];
    if (Math.hypot(x, y) < 0.5) return from;
    const eighth = Math.round(Math.atan2(y, x) / (Math.PI / 4));
    const angle = (eighth * Math.PI) / 4;
    const [stepDown, stepAlong] = [Math.round(Math.sin(angle)), Math.round(Math.cos(angle))];
    const reach = (x * stepAlong + y * stepDown) / (stepAlong ** 2 + stepDown ** 2);
    const room = (step: number, at: number) =>
      step > 0 ? size - 1 - at : step < 0 ? at : Number.POSITIVE_INFINITY;
    const length = Math.min(Math.round(reach), room(stepDown, row), room(stepAlong, column));
    return from + length * (stepDown * size + stepAlong);
  }

  const read = (line: Line) =>
    onRead(
      cellsAlong(size, line)!
        .map((cell) => cells[cell])
        .join(' '),
    );

  function press(event: PointerEvent) {
    // A second finger on the board does nothing until the first one is gone.
    if (isDone || drag.current || event.button > 0) return;
    const { down, along } = pointOf(event);
    const [row, column] = [Math.floor(down), Math.floor(along)];
    if (row < 0 || column < 0 || row >= size || column >= size) return;
    const from = row * size + column;
    drag.current = { id: event.pointerId, from, to: from, before: chosen, hasMoved: false };
    board.current!.setPointerCapture(event.pointerId);
    setChosen(from);
    read([from, from]);
  }

  function move(event: PointerEvent) {
    const now = drag.current;
    if (now?.id !== event.pointerId) return;
    const to = aimAt(now.from, pointOf(event));
    if (to === now.to) return;
    now.to = to;
    now.hasMoved = true;
    setAim([now.from, to]);
    read([now.from, to]);
  }

  function release(event: PointerEvent) {
    const now = drag.current;
    if (now?.id !== event.pointerId) return;
    drag.current = null;
    setAim(null);
    onRead('');
    if (event.type !== 'pointerup') setChosen(null);
    else if (!now.hasMoved) tap(now.from, now.before);
    else {
      setChosen(null);
      if (now.to !== now.from) onLine([now.from, now.to]);
    }
  }

  /** The second of two taps ends the word, when both are in one line. */
  function tap(cell: number, before: number | null) {
    if (before === cell) setChosen(null);
    else if (before !== null && cellsAlong(size, [before, cell])) {
      setChosen(null);
      onLine([before, cell]);
    } else setChosen(cell);
  }

  function click(event: MouseEvent, cell: number) {
    // Only keys and assistive technology still have something to do here.
    if (event.detail === 0 && !isDone) tap(cell, chosen);
  }

  function key(event: KeyboardEvent) {
    const ahead = isTurned ? 'ArrowLeft' : 'ArrowRight';
    const back = isTurned ? 'ArrowRight' : 'ArrowLeft';
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape' && chosen !== null) {
      setChosen(null);
      return;
    }
    if (!['ArrowUp', 'ArrowDown', ahead, back].includes(event.key)) return;
    event.preventDefault();
    const row =
      Math.floor(tabStop / size) + Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
    const column = (tabStop % size) + Number(event.key === ahead) - Number(event.key === back);
    if (row < 0 || column < 0 || row >= size || column >= size) return;
    board.current?.querySelector<HTMLElement>(`[data-cell="${row * size + column}"]`)?.focus();
  }

  const labelOf = (cell: number) =>
    [
      cells[cell],
      `${ui.row} ${format(Math.floor(cell / size) + 1)}, ${ui.column} ${format((cell % size) + 1)}`,
      hint?.line[0] === cell && ui.hint,
    ]
      .filter(Boolean)
      .join('. ');
  const start = hint && middle(hint.line[0]);
  const [aimFrom, aimTo] = (aim ?? []).map(middle);

  return (
    <div
      ref={board}
      className={`seek-board${isDone ? ' is-done' : ''}`}
      role="group"
      aria-label={ui.boardLabel}
      dir={isTurned ? 'rtl' : 'ltr'}
      style={{ '--size': size } as CSSProperties}
      data-early-tap="ignore"
      onKeyDown={key}
      onPointerDown={press}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <svg className="seek-ink" viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <Strokes puzzle={puzzle} marks={marks} />
        {aimFrom && (
          <line className="seek-aim" x1={aimFrom.x} y1={aimFrom.y} x2={aimTo.x} y2={aimTo.y} />
        )}
        {start && <circle className="seek-start" cx={start.x} cy={start.y} r={SPAN + 0.04} />}
      </svg>
      {cells.map((letter, cell) => (
        <button
          key={cell}
          type="button"
          data-cell={cell}
          className={`seek-cell${roomOf(letter)}${found.has(cell) ? ' is-found' : ''}${chosen === cell ? ' is-chosen' : ''}`}
          tabIndex={cell === tabStop ? 0 : -1}
          aria-pressed={chosen === cell}
          aria-label={labelOf(cell)}
          onFocus={() => setFocused(cell)}
          onClick={(event) => click(event, cell)}
        >
          {letter}
        </button>
      ))}
    </div>
  );
}
