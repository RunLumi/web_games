import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { BoardView } from '../../lib/game/turn-game';
import { lastSide, otherSide, type Side } from '../../lib/game/turns';
import { Piece } from './Piece';
import {
  layouts,
  legalMoves,
  millPoints,
  ownerOf,
  phaseOf,
  readStep,
  scoreOf,
  stepOf,
  type GameState,
  type Rule,
} from './rules';

type BoardProps = BoardView<GameState> & {
  label: string;
  inHandLabel: string;
  sideName: (side: Side) => string;
};

const arrows: Record<string, readonly [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};
const sides: readonly Side[] = [1, 2];

/** A point is named by its row and column among all rows and columns of the board. */
export const placeName = (rule: Rule, point: number, format: (value: number) => string): string =>
  layouts[rule].points[point].map((place) => format(place + 1)).join(', ');

/** The nearest point straight ahead in this direction, or the same point at the edge. */
function pointAhead(rule: Rule, point: number, [down, right]: readonly [number, number]): number {
  const { points } = layouts[rule];
  const [row, column] = points[point];
  const distanceTo = ([otherRow, otherColumn]: readonly [number, number]) =>
    (otherRow - row) * down + (otherColumn - column) * right;
  const ahead = points
    .map((place, index) => ({ place, index, distance: distanceTo(place) }))
    .filter(({ place, distance }) => distance > 0 && (down ? place[1] === column : place[0] === row))
    .sort((a, b) => a.distance - b.distance);
  return ahead[0]?.index ?? point;
}

export function Board({
  game,
  canPlay,
  format,
  nameOf,
  onPlay,
  label,
  inHandLabel,
  sideName,
}: BoardProps) {
  const { rule, hand } = game;
  const { size, points, lines, pieces } = layouts[rule];
  const [picked, setPicked] = useState<{ point: number; game: GameState } | null>(null);
  const [cursor, setCursor] = useState(0);
  const board = useRef<HTMLDivElement>(null);

  const phase = phaseOf(game);
  const steps = canPlay ? legalMoves(game).map(readStep) : [];
  const isMoving = phase === 'move' || phase === 'fly';
  const movable = new Set(isMoving ? steps.map(({ from }) => from!) : []);
  const takeable = new Set(phase === 'take' ? steps.map(({ from }) => from!) : []);
  // The only piece that can move needs no tap to be chosen.
  const only = movable.size === 1 ? [...movable][0] : null;
  const chosen = isMoving ? (picked?.game === game ? picked.point : only) : null;
  const targets = new Set(
    steps.filter(({ from, to }) => to !== null && from === chosen).map(({ to }) => to!),
  );

  const last = game.moves.length ? readStep(game.moves[game.moves.length - 1]) : null;
  const lastTaken = last && last.to === null ? last.from : null;
  // The move that made the mill is the one before the piece was taken.
  const arrival = lastTaken === null ? last : readStep(game.moves[game.moves.length - 2]);
  const showsMill = game.isTaking || lastTaken !== null;
  const mill = new Set(showsMill && arrival ? millPoints(game, arrival.to!) : []);
  const scores = scoreOf(game);
  const focusable = cursor < points.length ? cursor : 0;

  function act(point: number) {
    setCursor(point);
    if (takeable.has(point)) onPlay(stepOf({ from: point, to: null }));
    else if (targets.has(point)) onPlay(stepOf({ from: chosen, to: point }));
    else if (movable.has(point)) setPicked({ point, game });
  }

  function pressKey(event: KeyboardEvent) {
    const direction = arrows[event.key];
    if (!direction) return;
    event.preventDefault();
    const target = pointAhead(rule, focusable, direction);
    setCursor(target);
    board.current?.querySelector<HTMLButtonElement>(`[data-cell="${target}"]`)?.focus();
  }

  /** How far the piece that just moved has come, in grid steps, so it can slide in from there. */
  function slideOf(point: number): CSSProperties | undefined {
    if (arrival?.to !== point || arrival.from === null || lastTaken !== null) return undefined;
    const [from, to] = [points[arrival.from], points[point]];
    return { '--from-x': from[1] - to[1], '--from-y': from[0] - to[0] } as CSSProperties;
  }

  function renderPoint([row, column]: readonly [number, number], point: number) {
    const side = ownerOf(game, point);
    const isNew = arrival?.to === point;
    const canAct = movable.has(point) || targets.has(point) || takeable.has(point);
    const classes = [
      'morris-point',
      movable.has(point) && 'is-movable',
      point === chosen && 'is-chosen',
      targets.has(point) && 'is-target',
      takeable.has(point) && 'is-takeable',
      point === lastTaken && 'is-taken',
      isNew && 'is-last',
    ];
    return (
      <button
        key={point}
        type="button"
        data-cell={point}
        className={classes.filter(Boolean).join(' ')}
        style={{ gridArea: `${row + 1} / ${column + 1}` }}
        tabIndex={point === focusable ? 0 : -1}
        aria-label={placeName(rule, point, format) + (side ? `: ${sideName(side)}` : '')}
        aria-pressed={movable.has(point) ? point === chosen : undefined}
        aria-disabled={!canAct}
        onClick={() => act(point)}
        onFocus={(event) => event.currentTarget.matches(':focus-visible') && setCursor(point)}
      >
        {side && (
          <span
            // Taking a piece must not play the move before it again.
            key={isNew ? `${game.moves.length - (lastTaken === null ? 0 : 1)}` : 'still'}
            className={`morris-holder${isNew ? (arrival.from === null ? ' is-placed' : ' is-moved') : ''}`}
            style={slideOf(point)}
          >
            <Piece side={side} />
          </span>
        )}
        {point === lastTaken && (
          <span className="morris-ghost">
            <Piece side={otherSide(lastSide(game))} />
          </span>
        )}
      </button>
    );
  }

  return (
    <>
      <div className="morris-score">
        {sides.map((side) => (
          <span key={side} className={game.status === 'playing' && game.turn === side ? 'active' : ''}>
            <Piece side={side} />
            <span>{nameOf(side)}</span>
            <strong>{format(scores[side - 1])}</strong>
            <span
              className={`morris-hand ${side === 1 ? 'is-light' : 'is-dark'}`}
              role="img"
              aria-label={`${inHandLabel}: ${format(hand[side])}`}
            >
              {Array.from({ length: pieces }, (_, index) => (
                <i key={index} className={index < hand[side] ? '' : 'is-used'} />
              ))}
            </span>
          </span>
        ))}
      </div>
      <div
        ref={board}
        className="morris-board"
        style={{ '--size': size } as CSSProperties}
        role="group"
        aria-label={label}
        data-early-tap="ignore"
        onKeyDown={pressKey}
      >
        <svg className="morris-lines" viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
          {lines.map((line) => {
            const [start, end] = [points[line[0]], points[line[line.length - 1]]];
            const isMade = line.length === 3 && line.every((point) => mill.has(point));
            return (
              <line
                key={line.join()}
                className={isMade ? 'is-mill' : ''}
                x1={start[1] + 0.5}
                y1={start[0] + 0.5}
                x2={end[1] + 0.5}
                y2={end[0] + 0.5}
              />
            );
          })}
          {points.map(([row, column]) => (
            <circle key={`${row},${column}`} cx={column + 0.5} cy={row + 0.5} r="0.12" />
          ))}
        </svg>
        {points.map(renderPoint)}
      </div>
    </>
  );
}
