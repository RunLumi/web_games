import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import type { BoardView } from '../../lib/game/turn-game';
import type { Side } from '../../lib/game/turns';
import { flipsOf, legalMoves, scoreOf, sizes, type GameState } from './rules';

type BoardProps = BoardView<GameState> & {
  label: string;
  passLabel: string;
  sideName: (side: Side) => string;
};

type Touch = { cell: number | null; startedAt: number; game: GameState };

const arrows: Record<string, readonly [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};
const sides: readonly Side[] = [1, 2];
/** A finger that rests this long is looking, not playing. */
const HOLD_MS = 450;
/** Half of a 44 px touch target. Squares are smaller than that on a narrow phone. */
const FINGER_REACH = 22;

export function Board({
  game,
  canPlay,
  format,
  nameOf,
  onPlay,
  label,
  passLabel,
  sideName,
}: BoardProps) {
  const size = sizes[game.rule];
  const [cursor, setCursor] = useState(0);
  /** The square under the finger, the mouse or the keyboard focus. */
  const [pointed, setPointed] = useState<number | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const touch = useRef<Touch | null>(null);
  const legal = new Set(canPlay ? legalMoves(game) : []);
  const focusable = Math.min(cursor, size * size - 1);
  const preview = new Set(canPlay && pointed !== null ? flipsOf(game, pointed) : []);
  const flipped = new Set(game.flipped);
  const last = game.moves.at(-1);
  const scores = scoreOf(game);

  /** The playable square nearest to the finger, when it is within reach. */
  function squareNear({ clientX, clientY }: PointerEvent): number | null {
    const { left, top, width } = grid.current!.getBoundingClientRect();
    const side = width / size;
    const distanceTo = (cell: number) =>
      Math.max(
        Math.abs(clientX - left - ((cell % size) + 0.5) * side),
        Math.abs(clientY - top - (Math.floor(cell / size) + 0.5) * side),
      );
    const [nearest] = [...legal].sort((a, b) => distanceTo(a) - distanceTo(b));
    const reach = Math.max(FINGER_REACH, side / 2);
    return nearest !== undefined && distanceTo(nearest) <= reach ? nearest : null;
  }

  function touchStart(event: PointerEvent) {
    if (event.pointerType === 'mouse') {
      touch.current = null;
      return;
    }
    // A second finger means a pinch, not a move.
    const cell = event.isPrimary ? squareNear(event) : null;
    touch.current = { cell, startedAt: event.timeStamp, game };
    setPointed(cell);
  }

  function touchEnd(event: PointerEvent) {
    if (event.pointerType !== 'mouse') setPointed(null);
  }

  function choose(event: MouseEvent, clicked: number) {
    // Keys send a click with no count.
    const started = event.detail > 0 ? touch.current : null;
    touch.current = null;
    if (started && event.timeStamp - started.startedAt > HOLD_MS) return;
    // The computer's reply can arrive between the touch and the click.
    if (started && started.game !== game) return;
    const cell = started ? started.cell : clicked;
    if (cell === null) return;
    setCursor(cell);
    if (legal.has(cell)) onPlay(cell);
  }

  function pressKey(event: KeyboardEvent) {
    const step = arrows[event.key];
    if (!step) return;
    event.preventDefault();
    const clamp = (value: number) => Math.min(size - 1, Math.max(0, value));
    const row = clamp(Math.floor(focusable / size) + step[0]);
    const target = row * size + clamp((focusable % size) + step[1]);
    setCursor(target);
    grid.current?.querySelector<HTMLButtonElement>(`[data-cell="${target}"]`)?.focus();
  }

  function renderSquare(cell: number) {
    const side = game.board[cell];
    const name = `${format(Math.floor(cell / size) + 1)}, ${format((cell % size) + 1)}`;
    const classes = [
      'reversi-square',
      cell === last && 'is-last',
      legal.has(cell) && 'is-legal',
      legal.has(cell) && cell === pointed && 'is-pointed',
      preview.has(cell) && 'will-turn',
    ];
    return (
      <button
        key={cell}
        type="button"
        data-cell={cell}
        className={classes.filter(Boolean).join(' ')}
        tabIndex={cell === focusable ? 0 : -1}
        aria-label={side ? `${name}: ${sideName(side)}` : name}
        aria-disabled={!legal.has(cell)}
        onClick={(event) => choose(event, cell)}
        onFocus={(event) => {
          if (!event.currentTarget.matches(':focus-visible')) return;
          setCursor(cell);
          setPointed(cell);
        }}
        onBlur={() => setPointed(null)}
        onPointerEnter={(event) => event.pointerType === 'mouse' && setPointed(cell)}
        onPointerLeave={(event) => event.pointerType === 'mouse' && setPointed(null)}
      >
        {side !== 0 && (
          <span
            key={side}
            className={`reversi-disc side-${side}${flipped.has(cell) ? ' is-turned' : ''}`}
          />
        )}
      </button>
    );
  }

  return (
    <>
      <div className="reversi-score">
        {sides.map((side) => (
          <span key={side} className={game.status === 'playing' && game.turn === side ? 'active' : ''}>
            <span className={`reversi-disc side-${side}`} aria-hidden="true" />
            <span>{nameOf(side)}</span>
            <strong>{format(scores[side - 1])}</strong>
          </span>
        ))}
      </div>
      {/* Always there, so the board does not move. The status line reads it out. */}
      <p className="reversi-pass" aria-hidden="true">
        {game.passed && `${nameOf(game.passed)}: ${passLabel}`}
      </p>
      <div
        ref={grid}
        className={`reversi-board${canPlay ? ' can-play' : ''}`}
        style={{ '--size': size } as CSSProperties}
        role="group"
        aria-label={label}
        data-early-tap="ignore"
        onPointerDown={touchStart}
        onPointerUp={touchEnd}
        onPointerCancel={touchEnd}
        onContextMenu={(event) => touch.current && event.preventDefault()}
        onKeyDown={pressKey}
      >
        {game.board.map((_, cell) => renderSquare(cell))}
      </div>
    </>
  );
}
