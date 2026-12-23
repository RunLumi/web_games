import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import type { BoardView } from '../../lib/game/turn-game';
import type { Side } from '../../lib/game/turns';
import { Piece } from './Piece';
import {
  isDark,
  isKing,
  isUsed,
  legalMoves,
  readStep,
  ruleSets,
  scoreOf,
  sideOf,
  stepOf,
  type GameState,
  type Rule,
} from './rules';

type BoardProps = BoardView<GameState> & {
  label: string;
  kingLabel: string;
  sideName: (side: Side, rule: Rule) => string;
};

type Drag = { from: number; pointerId: number; startX: number; startY: number; game: GameState };

const arrows: Record<string, readonly [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};
const sides: readonly Side[] = [1, 2];
/** Half of a 44 px touch target. Squares are smaller than that on a narrow phone. */
const FINGER_REACH = 22;
/** Less than this is a tap with an unsteady finger, not a drag. */
const DRAG_START = 8;

export function Board({
  game,
  canPlay,
  mySide,
  format,
  nameOf,
  onPlay,
  label,
  kingLabel,
  sideName,
}: BoardProps) {
  const { rule, chain, board, taken } = game;
  const { size, straight: isStraight } = ruleSets[rule];
  const [picked, setPicked] = useState<{ cell: number; game: GameState } | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);

  // Your own pieces are always at the bottom.
  const isTurned = mySide === 2;
  const cells = board.map((_, index) => (isTurned ? board.length - 1 - index : index));
  const steps = canPlay ? legalMoves(game).map((step) => readStep(rule, step)) : [];
  const movable = new Set(steps.map(({ from }) => from));
  // A piece in the middle of a capture, or the only one that can move, needs no tap to be chosen.
  const only = movable.size === 1 ? [...movable][0] : null;
  const chosen = chain ?? (picked?.game === game ? picked.cell : only);
  const targets = new Set(steps.filter(({ from }) => from === chosen).map(({ to }) => to));
  const last = game.moves.length ? readStep(rule, game.moves[game.moves.length - 1]) : null;
  const scores = scoreOf(game);
  const focusable = cursor !== null && cursor < board.length ? cursor : cells[size * (size - 1)];

  const rowOf = (cell: number) => Math.floor(cell / size);
  const columnOf = (cell: number) => cell % size;

  /** The square to act on nearest to the pointer, when it is within reach of a finger. */
  function squareNear({ clientX, clientY, pointerType }: PointerEvent): number | null {
    const { left, top, width } = grid.current!.getBoundingClientRect();
    const side = width / size;
    const distanceTo = (cell: number) => {
      const place = isTurned ? board.length - 1 - cell : cell;
      return Math.max(
        Math.abs(clientX - left - (columnOf(place) + 0.5) * side),
        Math.abs(clientY - top - (rowOf(place) + 0.5) * side),
      );
    };
    const [nearest] = [...targets, ...movable].sort((a, b) => distanceTo(a) - distanceTo(b));
    const reach = pointerType === 'mouse' ? side / 2 : Math.max(FINGER_REACH, side / 2);
    return nearest !== undefined && distanceTo(nearest) <= reach ? nearest : null;
  }

  function act(cell: number) {
    setCursor(cell);
    if (chosen !== null && targets.has(cell)) {
      setPicked(null);
      onPlay(stepOf(rule, chosen, cell));
    } else if (movable.has(cell)) {
      setPicked({ cell, game });
    }
  }

  function pointerDown(event: PointerEvent) {
    // A second finger means a pinch, and other mouse buttons are not moves.
    if (!event.isPrimary || event.button !== 0) {
      cancelDrag();
      return;
    }
    const cell = squareNear(event);
    if (cell === null || !movable.has(cell)) return;
    drag.current = {
      from: cell,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      game,
    };
    setPicked({ cell, game });
  }

  function pointerMove(event: PointerEvent) {
    const started = drag.current;
    if (!started || started.pointerId !== event.pointerId) return;
    // The button was let go outside the board, before the drag had captured the pointer.
    if (event.buttons === 0) {
      cancelDrag();
      return;
    }
    const x = event.clientX - started.startX;
    const y = event.clientY - started.startY;
    if (!offset && Math.hypot(x, y) < DRAG_START) return;
    if (!offset) grid.current?.setPointerCapture(event.pointerId);
    setOffset({ x, y });
  }

  function pointerUp(event: PointerEvent) {
    const started = drag.current;
    const wasDragged = offset !== null;
    cancelDrag();
    if (!event.isPrimary || event.button !== 0) return;
    // The computer's reply can arrive between the touch and the release.
    if (started && started.game !== game) return;
    const cell = squareNear(event);
    if (cell === null) return;
    // A piece dropped on another piece of your own goes back to where it was.
    if (wasDragged && !targets.has(cell)) return;
    act(cell);
  }

  function cancelDrag() {
    drag.current = null;
    setOffset(null);
  }

  function pressKey(event: KeyboardEvent) {
    const step = arrows[event.key];
    if (!step) return;
    event.preventDefault();
    const clamp = (value: number) => Math.min(size - 1, Math.max(0, value));
    const sign = isTurned ? -1 : 1;
    const row = clamp(rowOf(focusable) + step[0] * sign);
    const target = row * size + clamp(columnOf(focusable) + step[1] * sign);
    setCursor(target);
    grid.current?.querySelector<HTMLButtonElement>(`[data-cell="${target}"]`)?.focus();
  }

  /** How far the piece that just moved has come, in squares, so it can slide in from there. */
  function slideOf(cell: number): CSSProperties | undefined {
    if (cell === chosen && offset) {
      return { transform: `translate(${offset.x}px, ${offset.y}px)`, animation: 'none' };
    }
    if (last?.to !== cell) return undefined;
    const sign = isTurned ? -1 : 1;
    return {
      '--from-x': (columnOf(last.from) - columnOf(cell)) * sign,
      '--from-y': (rowOf(last.from) - rowOf(cell)) * sign,
    } as CSSProperties;
  }

  function renderSquare(cell: number) {
    const square = board[cell];
    const side = sideOf(square);
    const place = `${format(rowOf(cell) + 1)}, ${format(columnOf(cell) + 1)}`;
    const what = side ? `: ${sideName(side, rule)}${isKing(square) ? `, ${kingLabel}` : ''}` : '';
    const classes = [
      'checkers-square',
      isUsed(rule, cell) && (isStraight ? 'is-lined' : 'is-dark'),
      movable.has(cell) && 'is-movable',
      cell === chosen && movable.has(cell) && 'is-chosen',
      targets.has(cell) && 'is-target',
      taken.includes(cell) && 'is-taken',
      (cell === last?.from || cell === last?.to) && 'is-last',
      cell === chosen && offset && 'is-dragged',
    ];
    return (
      <button
        key={cell}
        type="button"
        data-cell={cell}
        className={classes.filter(Boolean).join(' ')}
        tabIndex={cell === focusable ? 0 : -1}
        aria-label={place + what}
        aria-pressed={movable.has(cell) ? cell === chosen : undefined}
        aria-disabled={!movable.has(cell) && !targets.has(cell)}
        // Pointers are handled by the board. Keys and assistive tools send a click with no count.
        onClick={(event) => event.detail === 0 && act(cell)}
        onFocus={(event) => event.currentTarget.matches(':focus-visible') && setCursor(cell)}
      >
        {side && (
          <span
            key={cell === last?.to ? game.moves.length : 'still'}
            className={`checkers-holder${cell === last?.to ? ' is-moved' : ''}`}
            style={slideOf(cell)}
          >
            <Piece isDark={isDark(side, rule)} isKing={isKing(square)} />
          </span>
        )}
      </button>
    );
  }

  return (
    <>
      <div className="checkers-score">
        {sides.map((side) => (
          <span key={side} className={game.status === 'playing' && game.turn === side ? 'active' : ''}>
            <Piece isDark={isDark(side, rule)} />
            <span>{nameOf(side)}</span>
            <strong>{format(scores[side - 1])}</strong>
          </span>
        ))}
      </div>
      <div
        ref={grid}
        className="checkers-board"
        style={{ '--size': size } as CSSProperties}
        role="group"
        aria-label={label}
        data-early-tap="ignore"
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={cancelDrag}
        onContextMenu={(event) => drag.current && event.preventDefault()}
        onKeyDown={pressKey}
      >
        {cells.map(renderSquare)}
      </div>
    </>
  );
}
