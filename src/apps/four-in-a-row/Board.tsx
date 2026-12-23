import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import type { BoardView } from '../../lib/game/turn-game';
import { markOf, sideToMove } from '../../lib/game/turns';
import { XoMark } from '../../lib/game/xo-mark';
import { canPlay as isLegal, landingSpace, sizes, type GameState } from './rules';

type BoardProps = BoardView<GameState> & { label: string; columnLabel: string };

const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };
/** A finger let go this far from the board has changed its mind. */
const LET_GO_MARGIN = 48;
/** Browsers send a click just after a touch that has already played. */
const CLICK_AFTER_TOUCH_MS = 700;

const range = (length: number) => Array.from({ length }, (_, index) => index);

export function Board({ game, canPlay, format, onPlay, label, columnLabel }: BoardProps) {
  const { columns, rows } = sizes[game.rule];
  const [cursor, setCursor] = useState(3);
  /** The column under the finger, the mouse or the keyboard focus. */
  const [pointed, setPointed] = useState<number | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const touching = useRef(false);
  const touchedAt = useRef(-Infinity);
  const scrollTouchStart = useRef<{ x: number; y: number } | null>(null);
  const scrollTouchMoved = useRef(false);
  const ignoreScrollClick = useRef(false);
  /** The game a touch began on. A reply that arrives during the touch cancels it. */
  const touchedGame = useRef<GameState | null>(null);
  const focusable = Math.min(cursor, columns - 1);
  const winning = new Set(game.line);
  const lastColumn = game.moves.at(-1);
  // The newest disc is the topmost one in the column played last.
  const lastSpace =
    lastColumn === undefined
      ? -1
      : range(rows)
          .map((row) => row * columns + lastColumn)
          .find((space) => game.board[space])!;
  const landing = canPlay && pointed !== null ? landingSpace(game, pointed) : null;

  function play(column: number) {
    setCursor(column);
    if (canPlay && isLegal(game, column)) onPlay(column);
  }

  /** The column at this point, or null when it is too far from the board. */
  function columnAt({ clientX, clientY }: PointerEvent): number | null {
    const { left, right, top, bottom, width } = grid.current!.getBoundingClientRect();
    if (clientX < left - LET_GO_MARGIN || clientX > right + LET_GO_MARGIN) return null;
    if (clientY < top - LET_GO_MARGIN || clientY > bottom + LET_GO_MARGIN) return null;
    const column = Math.floor(((clientX - left) / width) * columns);
    return Math.min(columns - 1, Math.max(0, column));
  }

  function touchStart(event: PointerEvent) {
    const byTouch = event.pointerType !== 'mouse';
    if (byTouch && !event.isPrimary) {
      // A second finger means a pinch, not a move.
      touching.current = false;
      scrollTouchStart.current = null;
      scrollTouchMoved.current = false;
      setPointed(null);
      return;
    }

    const boardScroll = grid.current?.closest('.fourrow-board-scroll') as HTMLElement | null;
    if (byTouch && boardScroll && boardScroll.scrollWidth > boardScroll.clientWidth + 1) {
      // The large board scrolls horizontally when its 44 px columns cannot all fit.
      // A tap still triggers the column's normal click handler.
      scrollTouchStart.current = { x: event.clientX, y: event.clientY };
      scrollTouchMoved.current = false;
      ignoreScrollClick.current = false;
      touching.current = false;
      touchedGame.current = null;
      touchedAt.current = -Infinity;
      setPointed(null);
      return;
    }

    scrollTouchStart.current = null;
    scrollTouchMoved.current = false;
    touching.current = byTouch;
    touchedGame.current = canPlay ? game : null;
    if (byTouch) setPointed(columnAt(event));
  }

  function touchMove(event: PointerEvent) {
    if (scrollTouchStart.current && event.isPrimary) {
      const distance = Math.hypot(
        event.clientX - scrollTouchStart.current.x,
        event.clientY - scrollTouchStart.current.y,
      );
      if (distance > 8) scrollTouchMoved.current = true;
      return;
    }
    if (touching.current && event.isPrimary) setPointed(columnAt(event));
  }

  function touchEnd(event: PointerEvent) {
    if (scrollTouchStart.current && event.isPrimary) {
      if (scrollTouchMoved.current) ignoreScrollClick.current = true;
      scrollTouchStart.current = null;
      scrollTouchMoved.current = false;
      return;
    }
    if (!touching.current || !event.isPrimary) return;
    touching.current = false;
    touchedAt.current = event.timeStamp;
    setPointed(null);
    const column = columnAt(event);
    if (column !== null && touchedGame.current === game) play(column);
  }

  function touchCancel(event: PointerEvent) {
    if (scrollTouchStart.current) {
      ignoreScrollClick.current = true;
      scrollTouchStart.current = null;
      scrollTouchMoved.current = false;
      return;
    }
    touching.current = false;
    setPointed(null);
    touchedAt.current = event.timeStamp;
  }

  function click(event: MouseEvent, column: number) {
    // Keys send a click with no count, so they always play.
    if (event.detail > 0 && ignoreScrollClick.current) {
      ignoreScrollClick.current = false;
      return;
    }
    if (event.detail > 0 && event.timeStamp - touchedAt.current < CLICK_AFTER_TOUCH_MS) return;
    play(column);
  }

  function pressKey(event: KeyboardEvent) {
    // A held Enter key would drop a disc on every repeat.
    if (event.key === 'Enter' && event.repeat) event.preventDefault();
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    const moved = Math.min(columns - 1, Math.max(0, focusable + step));
    setCursor(moved);
    grid.current?.querySelector<HTMLButtonElement>(`[data-column="${moved}"]`)?.focus();
  }

  function renderSpace(space: number) {
    const side = game.board[space];
    const isLanding = space === landing;
    const shown = side || (isLanding ? sideToMove(game.moves.length) : 0);
    const classes = [
      'fourrow-disc',
      `disc-${shown}`,
      isLanding && 'is-landing',
      space === lastSpace && 'is-last',
      winning.has(space) && 'is-winning',
    ];
    const fall = { '--fall': Math.floor(space / columns) + 1 } as CSSProperties;
    return (
      <span key={space} className="fourrow-space" data-space={space}>
        {shown !== 0 && (
          <span
            key={isLanding ? 'landing' : 'disc'}
            className={classes.filter(Boolean).join(' ')}
            style={fall}
          >
            <XoMark side={shown} className="fourrow-mark" />
          </span>
        )}
      </span>
    );
  }

  function renderColumn(column: number) {
    const spaces = range(rows).map((row) => row * columns + column);
    const discs = spaces
      .toReversed()
      .flatMap((space) => (game.board[space] ? [markOf(game.board[space])] : []));
    const contents = discs.length ? `: ${discs.join(', ')}` : '';
    return (
      <button
        key={column}
        type="button"
        data-column={column}
        className={`fourrow-column${landing !== null && column === pointed ? ' is-pointed' : ''}`}
        tabIndex={column === focusable ? 0 : -1}
        aria-label={`${columnLabel} ${format(column + 1)}${contents}`}
        aria-disabled={!canPlay || !isLegal(game, column)}
        onClick={(event) => click(event, column)}
        onFocus={(event) => event.currentTarget.matches(':focus-visible') && setPointed(column)}
        onBlur={() => setPointed(null)}
        onPointerEnter={(event) => event.pointerType === 'mouse' && setPointed(column)}
        onPointerLeave={(event) => event.pointerType === 'mouse' && setPointed(null)}
      >
        {spaces.map(renderSpace)}
      </button>
    );
  }

  return (
    <div className={`fourrow-board-scroll${game.rule === 'large' ? ' is-large' : ''}`}>
      <div
        ref={grid}
        className={`fourrow-board${canPlay ? ' can-play' : ''}${game.line.length ? ' is-won' : ''}${game.rule === 'large' ? ' is-large' : ''}`}
        style={
          {
            '--columns': columns,
            '--rows': rows,
            '--touch-width': `${columns * 44}px`,
          } as CSSProperties
        }
        role="group"
        aria-label={label}
        data-early-tap="ignore"
        onPointerDown={touchStart}
        onPointerMove={touchMove}
        onPointerUp={touchEnd}
        onPointerCancel={touchCancel}
        onKeyDown={pressKey}
      >
        {range(columns).map(renderColumn)}
      </div>
    </div>
  );
}
