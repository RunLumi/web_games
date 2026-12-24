import { useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import type { BoardView } from '../../lib/game/turn-game';
import { lastSide, otherSide, type Side } from '../../lib/game/turns';
import {
  landingOf,
  legalMoves,
  oppositeOf,
  pitNumberOf,
  pitsOf,
  sideOfPlace,
  storeOf,
  type GameState,
} from './rules';
import { useSowing } from './use-sowing';

type BoardProps = BoardView<GameState> & { label: string; againLabel: string };

type Touch = { startedAt: number; game: GameState; wasSowing: boolean };

/** A finger that rests this long is looking, not playing. */
const HOLD_MS = 450;
const pebbleColors = ['#fff6d6', '#ff9f80', '#8fd3e8', '#ffd76a'];
const GOLDEN_ANGLE = 2.39996;

/** Where one of `count` stones lies, and how large it is, around the middle of the pit. */
function pebbleAt(index: number, count: number) {
  // A few stones form a ring; more are laid out like seeds in a sunflower, so any number fits.
  const isRing = count <= 4;
  const spread = isRing ? 19 : Math.min(19, 42 / Math.sqrt(count));
  const distance = count === 1 ? 0 : isRing ? spread : spread * Math.sqrt(index);
  const angle = isRing ? (index / count) * 2 * Math.PI + 0.6 : index * GOLDEN_ANGLE;
  return {
    cx: (distance * Math.cos(angle)).toFixed(2),
    cy: (distance * Math.sin(angle)).toFixed(2),
    r: (spread * (isRing ? 0.66 : 0.78)).toFixed(2),
  };
}

function Pebbles({ count }: { count: number }) {
  return (
    <svg className="mancala-pebbles" viewBox="-40 -40 80 80" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <circle
          key={index}
          {...pebbleAt(index, count)}
          fill={pebbleColors[index % pebbleColors.length]}
          stroke="#25350f"
          strokeWidth="2"
        />
      ))}
    </svg>
  );
}

export function Board({ game, canPlay, mySide, format, nameOf, onPlay, label, againLabel }: BoardProps) {
  const { step, skip } = useSowing(game);
  const [cursor, setCursor] = useState<number | null>(null);
  /** The pit under the finger, the mouse or the keyboard focus. */
  const [pointed, setPointed] = useState<number | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const touch = useRef<Touch | null>(null);

  const farSide = otherSide(mySide);
  const nearPits = pitsOf(mySide);
  // Facing pits share a column: the far row runs the other way.
  const rows = [nearPits.map(oppositeOf), nearPits];
  const board = step?.board ?? game.board;
  const legal = new Set(canPlay && !step ? legalMoves(game) : []);
  const landing = pointed !== null && legal.has(pointed) ? landingOf(game, pointed) : null;
  const focusable = cursor ?? nearPits[0];

  const stateOf = (place: number) => [
    step?.place === place && 'is-sowing',
    !step && landing === null && game.landed === place && 'is-landed',
    landing === place && 'will-land',
  ];

  function touchStart(event: PointerEvent, pit: number) {
    if (event.pointerType === 'mouse') {
      touch.current = null;
      return;
    }
    touch.current = { startedAt: event.timeStamp, game, wasSowing: step !== null };
    // A second finger means a pinch, not a move.
    setPointed(event.isPrimary ? pit : null);
  }

  function touchEnd(event: PointerEvent) {
    if (event.pointerType !== 'mouse') setPointed(null);
  }

  function choose(event: MouseEvent, pit: number) {
    // Keys send a click with no count.
    const started = event.detail > 0 ? touch.current : null;
    touch.current = null;
    // While stones are moving, a tap only finishes the picture: the pits are not final yet.
    if (step) {
      skip();
      return;
    }
    if (started?.wasSowing) return;
    if (started && event.timeStamp - started.startedAt > HOLD_MS) return;
    // The computer's reply can arrive between the touch and the click.
    if (started && started.game !== game) return;
    setCursor(pit);
    if (legal.has(pit)) onPlay(pit);
  }

  function pressKey(event: KeyboardEvent) {
    const row = rows[1].includes(focusable) ? 1 : 0;
    const column = rows[row].indexOf(focusable);
    const targets: Record<string, number | undefined> = {
      ArrowLeft: rows[row][Math.max(0, column - 1)],
      ArrowRight: rows[row][Math.min(nearPits.length - 1, column + 1)],
      ArrowUp: rows[0][column],
      ArrowDown: rows[1][column],
    };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    setCursor(target);
    grid.current?.querySelector<HTMLButtonElement>(`[data-cell="${target}"]`)?.focus();
  }

  function renderPit(pit: number) {
    const side = sideOfPlace(pit);
    const classes = [
      'mancala-pit',
      side === farSide && 'is-far',
      legal.has(pit) && 'is-legal',
      legal.has(pit) && pit === pointed && 'is-pointed',
      ...stateOf(pit),
    ];
    return (
      <button
        key={pit}
        type="button"
        data-cell={pit}
        className={classes.filter(Boolean).join(' ')}
        tabIndex={pit === focusable ? 0 : -1}
        aria-label={`${nameOf(side)}, ${format(pitNumberOf(pit))}: ${format(board[pit])}`}
        aria-disabled={!legal.has(pit)}
        onClick={(event) => choose(event, pit)}
        onPointerDown={(event) => touchStart(event, pit)}
        onFocus={(event) => {
          if (!event.currentTarget.matches(':focus-visible')) return;
          setCursor(pit);
          setPointed(pit);
        }}
        onBlur={() => setPointed(null)}
        onPointerEnter={(event) => event.pointerType === 'mouse' && setPointed(pit)}
        onPointerLeave={(event) => event.pointerType === 'mouse' && setPointed(null)}
      >
        <Pebbles count={board[pit]} />
        <span className="mancala-count">{format(board[pit])}</span>
      </button>
    );
  }

  function renderStore(side: Side) {
    const place = storeOf(side);
    const classes = ['mancala-store', side === farSide ? 'is-far' : 'is-near', ...stateOf(place)];
    return (
      <div className={classes.filter(Boolean).join(' ')} data-store={side}>
        <span className={`mancala-mark side-${side}`} aria-hidden="true">
          {format(side)}
        </span>
        <span className="mancala-store-name">{nameOf(side)}</span>
        <span className="mancala-heap" aria-hidden="true">
          {Array.from({ length: board[place] }, (_, index) => (
            <span key={index} style={{ background: pebbleColors[index % pebbleColors.length] }} />
          ))}
        </span>
        <strong>{format(board[place])}</strong>
      </div>
    );
  }

  return (
    <>
      {/* Always there, so the board does not move. The status line reads it out. */}
      <p className="mancala-again" aria-hidden="true">
        {game.again && !step && `${nameOf(lastSide(game))}: ${againLabel}`}
      </p>
      <div
        ref={grid}
        className="mancala-board"
        role="group"
        aria-label={label}
        aria-busy={step !== null}
        data-early-tap="ignore"
        onPointerUp={touchEnd}
        onPointerCancel={touchEnd}
        onContextMenu={(event) => touch.current && event.preventDefault()}
        onKeyDown={pressKey}
      >
        {renderStore(farSide)}
        <div className="mancala-pits">{rows.flat().map(renderPit)}</div>
        {renderStore(mySide)}
      </div>
    </>
  );
}
