import { useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import type { BoardView } from '../../lib/game/turn-game';
import { markOf, sideToMove } from '../../lib/game/turns';
import { XoMark } from '../../lib/game/xo-mark';
import { BOARDS, boardAfter, boardOf, canPlay as isLegal, placeOf, type GameState } from './rules';

type BoardProps = BoardView<GameState> & {
  label: string;
  nextBoardLabel: string;
  nextAnyLabel: string;
};

const arrows: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

const places = Array.from({ length: 9 }, (_, place) => place);
const CENTRE = 4 * 9 + 4;

/** Rows and columns run across all nine boards, 0 to 8, so arrow keys cross from one to the next. */
const rowOf = (cell: number) => Math.floor(boardOf(cell) / 3) * 3 + Math.floor(placeOf(cell) / 3);
const colOf = (cell: number) => (boardOf(cell) % 3) * 3 + (placeOf(cell) % 3);
const cellAt = (row: number, col: number) =>
  (Math.floor(row / 3) * 3 + Math.floor(col / 3)) * 9 + (row % 3) * 3 + (col % 3);

export function Board(props: BoardProps) {
  const { game, label, nextBoardLabel, nextAnyLabel, canPlay, aim, format, onAim, onPlay } = props;
  const [cursor, setCursor] = useState(CENTRE);
  /** The square under the mouse or the keyboard focus. */
  const [pointed, setPointed] = useState<number | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const touching = useRef(false);
  const last = game.moves.at(-1);
  const playing = game.status === 'playing';
  const next = sideToMove(game.moves.length);

  const considered = aim ?? pointed;
  const preview = canPlay && considered !== null && isLegal(game, considered) ? considered : null;
  const target = preview === null ? undefined : boardAfter(game, preview);

  function choose(event: MouseEvent, cell: number) {
    setCursor(cell);
    if (!canPlay || !isLegal(game, cell)) return;
    // Squares are smaller than a fingertip, so a finger aims first. A mouse or a key plays at once.
    const byFinger = touching.current && event.detail > 0;
    if (byFinger && aim !== cell) onAim(cell);
    else onPlay(cell);
  }

  function moveCursor(event: KeyboardEvent) {
    const step = arrows[event.key];
    if (!step) return;
    event.preventDefault();
    const clamp = (value: number) => Math.min(8, Math.max(0, value));
    const moved = cellAt(clamp(rowOf(cursor) + step[0]), clamp(colOf(cursor) + step[1]));
    setCursor(moved);
    grid.current?.querySelector<HTMLButtonElement>(`[data-cell="${moved}"]`)?.focus();
  }

  function renderSquare(cell: number) {
    const side = game.squares[cell];
    const classes = ['uttt-cell', cell === last && 'is-last', cell === aim && 'is-aimed'];
    const mark = side ? `: ${markOf(side)}` : '';
    return (
      <button
        key={cell}
        type="button"
        data-cell={cell}
        className={classes.filter(Boolean).join(' ')}
        tabIndex={cell === cursor ? 0 : -1}
        aria-label={`${format(boardOf(cell) + 1)}, ${format(placeOf(cell) + 1)}${mark}`}
        aria-pressed={cell === aim ? true : undefined}
        aria-disabled={!canPlay || !isLegal(game, cell)}
        onClick={(event) => choose(event, cell)}
        onFocus={() => setPointed(cell)}
        onBlur={() => setPointed(null)}
        onPointerEnter={(event) => event.pointerType === 'mouse' && setPointed(cell)}
        onPointerLeave={() => setPointed(null)}
      >
        {side ? (
          <XoMark side={side} className="uttt-mark" />
        ) : (
          cell === aim && <XoMark side={next} className="uttt-mark" />
        )}
      </button>
    );
  }

  function renderBoard(board: number) {
    const result = game.boards[board];
    const isOpen = playing && !result && (game.nextBoard === null || game.nextBoard === board);
    const isTarget = target === board || (target === null && !result);
    const classes = [
      'uttt-small',
      result === 3 ? 'is-full' : result && `is-won won-${result}`,
      isOpen && 'is-open',
      isTarget && 'is-target',
      game.line.includes(board) && 'is-winning',
    ];
    const outcome = result && `: ${result === 3 ? 'X = O' : markOf(result)}`;
    return (
      <div
        key={board}
        role="group"
        data-board={board}
        className={classes.filter(Boolean).join(' ')}
        aria-label={`${format(board + 1)}${outcome || ''}`}
      >
        {places.map((place) => renderSquare(board * 9 + place))}
        {(result === 1 || result === 2) && (
          <span className="uttt-seal">
            <XoMark side={result} className="uttt-mark" />
          </span>
        )}
      </div>
    );
  }

  return (
    <>
      <div
        ref={grid}
        className={`uttt-board${canPlay ? ' can-play' : ''}`}
        role="group"
        aria-label={label}
        data-early-tap="ignore"
        onPointerDown={(event) => (touching.current = event.pointerType !== 'mouse')}
        onKeyDown={moveCursor}
      >
        {Array.from({ length: BOARDS }, (_, board) => renderBoard(board))}
      </div>
      {/* Spoken with the status when a finger aims, so it is not announced again here. */}
      <p className="uttt-route" aria-hidden="true">
        {target === null && nextAnyLabel}
        {typeof target === 'number' && `${nextBoardLabel}: ${format(target + 1)}`}
      </p>
    </>
  );
}
