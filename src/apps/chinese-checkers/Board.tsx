import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { goalOf } from './layout';
import { Marble } from './Marble';
import {
  layouts,
  legalMoves,
  moveOf,
  readMove,
  readRule,
  recentTracks,
  type GameState,
  type Seat,
  type Style,
} from './rules';

type BoardProps = {
  game: GameState;
  /** False while someone else is to move or the game is over. */
  canPlay: boolean;
  /** Turns the board so that the second player also starts at the bottom. */
  isTurned?: boolean;
  label: string;
  format: (value: number) => string;
  colorName: (seat: Seat) => string;
  onPlay: (move: number) => void;
};

/** The space between two rows, where holes in a row are 1 apart. */
const ROW = Math.sqrt(3) / 2;
const EDGE = 0.62;
/** How far from the middle of a hole a tap still counts, so small holes are easy to hit. */
const TAP_REACH = 0.85;
/** The size of a hole as drawn. A tap in one aims at that hole, so the reach to others is shorter. */
const HOLE_RADIUS = 0.3;
const TAP_REACH_FROM_HOLE = 0.65;
const HOP_MS = 150;
const LONGEST_MS = 900;

type Point = readonly [number, number];

/** A hole is named by its row from the top and its place in that row, as the player sees the board. */
export function holeName(
  style: Style,
  index: number,
  format: (value: number) => string,
  isTurned = false,
): string {
  const { holes, side } = layouts[style];
  // Half a turn puts the holes in exactly the opposite order.
  const hole = isTurned ? holes.length - 1 - index : index;
  const { z } = holes[hole];
  const place = hole - holes.findIndex((other) => other.z === z);
  return `${format(z + 2 * side + 1)}, ${format(place + 1)}`;
}

/** The hole an arrow key goes to: the next one in the row, or the nearest in the next row. */
function holeAhead(points: readonly Point[], from: number, key: string): number {
  const [x, y] = points[from];
  const isAhead = ([otherX, otherY]: Point) => {
    if (key === 'ArrowLeft') return otherY === y && otherX < x;
    if (key === 'ArrowRight') return otherY === y && otherX > x;
    return key === 'ArrowUp' ? otherY < y - 0.1 : otherY > y + 0.1;
  };
  const distance = ([otherX, otherY]: Point) => Math.abs(otherX - x) + 20 * Math.abs(otherY - y);
  return points.reduce(
    (best, point, hole) =>
      isAhead(point) && (best === from || distance(point) < distance(points[best])) ? hole : best,
    from,
  );
}

export function Board({
  game,
  canPlay,
  isTurned = false,
  label,
  format,
  colorName,
  onPlay,
}: BoardProps) {
  const { style, seats } = readRule(game.rule);
  const { holes, side, corners } = layouts[style];
  const [picked, setPicked] = useState<{ hole: number; game: GameState } | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const shownMoves = useRef(game.moves.length);

  const flip = isTurned ? -1 : 1;
  const points: Point[] = holes.map(({ x, z }) => [flip * (x + z / 2), flip * z * ROW]);
  const halfWidth = 1.5 * side + EDGE;
  const halfHeight = 2 * side * ROW + EDGE;

  const steps = canPlay ? legalMoves(game).map(readMove) : [];
  const movable = new Set(steps.map(({ from }) => from));
  const chosen = picked?.game === game ? picked.hole : null;
  const targets = new Set(steps.filter(({ from }) => from === chosen).map(({ to }) => to));
  const goal = new Set(canPlay ? corners[goalOf(seats, game.turn)] : []);
  // With several opponents, every move since the player's own last one stays visible.
  const tracks = recentTracks(game, seats - 1);
  const homeRow = isTurned ? 0 : holes.length - 1;
  const focusable = cursor !== null && cursor < holes.length ? cursor : homeRow;

  useLayoutEffect(() => {
    const isNewMove = game.moves.length === shownMoves.current + 1;
    shownMoves.current = game.moves.length;
    const path = tracks[0]?.path;
    if (!isNewMove || !path || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const end = path[path.length - 1];
    const marble = board.current?.querySelector<HTMLElement>(`[data-cell="${end}"] .marble-ball`);
    if (!marble) return;
    // Above the marbles it hops over.
    const holder = marble.parentElement!;
    holder.style.zIndex = '2';
    // Percentages follow the marble's own size, so the way fits a board of any width.
    const unit = 100 / 0.86;
    const animation = marble.animate(
      path.map((hole) => ({
        transform: `translate(${(points[hole][0] - points[end][0]) * unit}%, ${(points[hole][1] - points[end][1]) * unit}%)`,
      })),
      { duration: Math.min(LONGEST_MS, HOP_MS * (path.length - 1) + 60), easing: 'ease-in-out' },
    );
    const settle = () => holder.style.removeProperty('z-index');
    animation.addEventListener('finish', settle);
    return () => {
      animation.cancel();
      settle();
    };
  }, [game]);

  function act(hole: number) {
    setCursor(hole);
    if (chosen !== null && targets.has(hole)) onPlay(moveOf({ from: chosen, to: hole }));
    else if (hole === chosen) setPicked(null);
    else if (movable.has(hole)) setPicked({ hole, game });
  }

  function tap(event: MouseEvent<HTMLDivElement>) {
    const button = (event.target as Element).closest<HTMLElement>('[data-cell]');
    const direct = button ? Number(button.dataset.cell) : null;
    // Keys and assistive technology press one exact hole and have no position.
    if (direct !== null && (event.detail === 0 || movable.has(direct) || targets.has(direct))) {
      act(direct);
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * 2 * halfWidth - halfWidth;
    const y = ((event.clientY - box.top) / box.height) * 2 * halfHeight - halfHeight;
    const distance = (hole: number) => Math.hypot(points[hole][0] - x, points[hole][1] - y);
    // Measured, because browsers move a finger's near miss to the closest button themselves.
    const isInHole = points.some((_, hole) => distance(hole) <= HOLE_RADIUS);
    const reach = isInHole ? TAP_REACH_FROM_HOLE : TAP_REACH;
    const near = [...movable, ...targets]
      .filter((hole) => distance(hole) <= reach)
      .sort((a, b) => distance(a) - distance(b))[0];
    if (near !== undefined) act(near);
    else setPicked(null);
  }

  function pressKey(event: KeyboardEvent) {
    if (event.key === 'Escape' && chosen !== null) {
      event.stopPropagation();
      setPicked(null);
      return;
    }
    if (!event.key.startsWith('Arrow')) return;
    event.preventDefault();
    const target = holeAhead(points, focusable, event.key);
    setCursor(target);
    board.current?.querySelector<HTMLButtonElement>(`[data-cell="${target}"]`)?.focus();
  }

  const tip = (corner: number): Point => {
    const { tipDistance } = layouts[style];
    return points[tipDistance[corner].indexOf(0)];
  };
  const triangle = (tips: readonly number[]) => tips.map((corner) => tip(corner).join()).join(' ');

  function renderHole(owner: number, hole: number) {
    const seat = owner as Seat | 0;
    const canAct = movable.has(hole) || targets.has(hole);
    const classes = [
      'marble-hole',
      goal.has(hole) && `is-goal seat-${game.turn}`,
      movable.has(hole) && 'is-movable',
      hole === chosen && 'is-chosen',
      targets.has(hole) && `is-target seat-${game.turn}`,
    ];
    return (
      <button
        key={hole}
        type="button"
        data-cell={hole}
        className={classes.filter(Boolean).join(' ')}
        style={{
          left: `${((points[hole][0] + halfWidth - 0.5) / (2 * halfWidth)) * 100}%`,
          top: `${((points[hole][1] + halfHeight - 0.5) / (2 * halfHeight)) * 100}%`,
        }}
        tabIndex={hole === focusable ? 0 : -1}
        aria-label={holeName(style, hole, format, isTurned) + (seat ? `: ${colorName(seat)}` : '')}
        aria-pressed={movable.has(hole) ? hole === chosen : undefined}
        aria-disabled={!canAct}
        onFocus={(event) => event.currentTarget.matches(':focus-visible') && setCursor(hole)}
      >
        {seat !== 0 && <Marble seat={seat} />}
      </button>
    );
  }

  return (
    <div
      ref={board}
      className="marble-board"
      style={
        {
          '--hole': `${100 / (2 * halfWidth)}%`,
          aspectRatio: `${halfWidth} / ${halfHeight}`,
        } as CSSProperties
      }
      role="group"
      aria-label={label}
      data-early-tap="ignore"
      onClick={tap}
      onKeyDown={pressKey}
    >
      <svg
        className="marble-star"
        viewBox={`${-halfWidth} ${-halfHeight} ${2 * halfWidth} ${2 * halfHeight}`}
        aria-hidden="true"
      >
        <polygon points={triangle([0, 2, 4])} />
        <polygon points={triangle([1, 3, 5])} />
        {points.map(([x, y], hole) => (
          <circle key={hole} cx={x} cy={y} r={HOLE_RADIUS} />
        ))}
        {tracks.toReversed().map(({ seat, path }) => (
          <g key={path.join()} className={`marble-track seat-${seat}`}>
            <polyline points={path.map((hole) => points[hole].join()).join(' ')} />
            <circle cx={points[path[0]][0]} cy={points[path[0]][1]} r="0.2" />
          </g>
        ))}
      </svg>
      {game.holes.map(renderHole)}
    </div>
  );
}
