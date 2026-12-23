import { useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { CELLS, SIZE, cellAt, sideToMove, type GameState, type Side } from './rules';

type BoardProps = {
  game: GameState;
  label: string;
  /** False while someone else is to move or the game is over. */
  canPlay: boolean;
  /** A square picked by touch and not yet played. */
  aim: number | null;
  format: (value: number) => string;
  onAim: (cell: number) => void;
  onPlay: (cell: number) => void;
};

const arrows: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

export function Mark({ side }: { side: Side }) {
  return (
    <svg className={`gomoku-mark side-${side}`} viewBox="0 0 24 24" aria-hidden="true">
      {side === 1 ? (
        <path d="M5.5 5.5 18.5 18.5 M18.5 5.5 5.5 18.5" />
      ) : (
        <circle cx="12" cy="12" r="7" />
      )}
    </svg>
  );
}

export function Board({ game, label, canPlay, aim, format, onAim, onPlay }: BoardProps) {
  const [cursor, setCursor] = useState(cellAt(7, 7));
  const grid = useRef<HTMLDivElement>(null);
  const touching = useRef(false);
  const last = game.moves.at(-1);
  const winning = new Set(game.line);
  const next = sideToMove(game.moves.length);

  function choose(event: MouseEvent, cell: number) {
    setCursor(cell);
    if (!canPlay || game.board[cell]) return;
    // Squares are smaller than a fingertip, so a finger aims first. A mouse or a key plays at once.
    const byFinger = touching.current && event.detail > 0;
    if (byFinger && aim !== cell) onAim(cell);
    else onPlay(cell);
  }

  function moveCursor(event: KeyboardEvent) {
    const step = arrows[event.key];
    if (!step) return;
    event.preventDefault();
    const clamp = (value: number) => Math.min(SIZE - 1, Math.max(0, value));
    const target = cellAt(clamp(Math.floor(cursor / SIZE) + step[0]), clamp((cursor % SIZE) + step[1]));
    setCursor(target);
    grid.current?.querySelector<HTMLButtonElement>(`[data-cell="${target}"]`)?.focus();
  }

  return (
    <div
      ref={grid}
      className={`gomoku-board${canPlay ? ' can-play' : ''}`}
      role="group"
      aria-label={label}
      data-early-tap="ignore"
      onPointerDown={(event) => (touching.current = event.pointerType !== 'mouse')}
      onKeyDown={moveCursor}
    >
      {aim !== null && (
        <span
          className="gomoku-aim"
          aria-hidden="true"
          style={{ gridRow: Math.floor(aim / SIZE) + 1, gridColumn: (aim % SIZE) + 1 }}
        />
      )}
      {Array.from({ length: CELLS }, (_, cell) => {
        const side = game.board[cell];
        const row = Math.floor(cell / SIZE) + 1;
        const col = (cell % SIZE) + 1;
        const classes = [
          'gomoku-cell',
          cell === last && 'is-last',
          winning.has(cell) && 'is-winning',
          cell === aim && 'is-aimed',
        ];
        const mark = side ? `: ${side === 1 ? 'X' : 'O'}` : '';
        return (
          <button
            key={cell}
            type="button"
            data-cell={cell}
            className={classes.filter(Boolean).join(' ')}
            style={{ gridRow: row, gridColumn: col }}
            tabIndex={cell === cursor ? 0 : -1}
            aria-label={`${format(row)}, ${format(col)}${mark}`}
            aria-pressed={cell === aim ? true : undefined}
            aria-disabled={!canPlay || side !== 0}
            onClick={(event) => choose(event, cell)}
          >
            {side ? <Mark side={side} /> : cell === aim && <Mark side={next} />}
          </button>
        );
      })}
    </div>
  );
}
