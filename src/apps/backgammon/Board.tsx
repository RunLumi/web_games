import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { otherSide, type Side } from '../../lib/game/turns';
import {
  BAR,
  countAt,
  END_TURN,
  OFF,
  pinnedOn,
  pointOf,
  routesFrom,
  stepsOf,
  type GameState,
} from './rules';

type BoardProps = {
  game: GameState;
  canPlay: boolean;
  ui: Record<string, string>;
  format: (value: number) => string;
  nameOf: (side: Side) => string;
  onPlay: (codes: readonly number[]) => void;
};

/** More checkers than this are written as a number on the last one. */
const STACK = 5;

/** Rows and columns of a point: on its side for phones, and lying flat for wide screens. */
function spotOf(point: number): CSSProperties {
  const isNear = point <= 12;
  // Counted from the edge both homes share; the bar takes the seventh place.
  const along = isNear ? point : 25 - point;
  const line = along <= 6 ? 14 - along : 13 - along;
  return {
    '--phone-row': line,
    '--phone-column': isNear ? 2 : 1,
    '--wide-row': isNear ? 2 : 1,
    '--wide-column': line,
  } as CSSProperties;
}

/** The points where the checkers of the turn before this step came to rest. */
function lastPoints(game: GameState): Set<number> {
  const points = new Set<number>();
  let index = game.moves.length - 1;
  if (game.moves[index] === END_TURN) index--;
  const side = game.movers[index];
  for (; index >= 0 && game.movers[index] === side && game.moves[index] !== END_TURN; index--) {
    const code = game.moves[index];
    const to = Math.floor(code / 10) - (code % 10);
    if (to > OFF) points.add(pointOf(game.rule, side, to));
  }
  return points;
}

export function Board({ game, canPlay, ui, format, nameOf, onPlay }: BoardProps) {
  const [picked, setPicked] = useState<{ game: GameState; place: number } | null>(null);
  const [cursor, setCursor] = useState('1');
  const board = useRef<HTMLDivElement>(null);
  const { rule, turn } = game;

  const sources = new Set(canPlay ? stepsOf(game).map(({ from }) => from) : []);
  // A checker on the bar has to move first, so it is picked already.
  const from = sources.has(BAR) ? BAR : picked?.game === game ? picked.place : null;
  const routes = from === null ? [] : routesFrom(game, from);
  const last = lastPoints(game);

  function choose(place: number) {
    // Undo can bring this very board back, and then nothing should be picked.
    setPicked(null);
    const route = routes.find(({ to }) => to === place);
    if (route) onPlay(route.codes);
    else if (sources.has(place) && place !== from) {
      const ways = routesFrom(game, place);
      if (ways.length === 1) onPlay(ways[0].codes);
      else setPicked({ game, place });
    }
  }

  /** Arrow keys go to the nearest place on the screen, so they fit both layouts. */
  function pressKey(event: KeyboardEvent) {
    const direction = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[event.key];
    const current = (event.target as HTMLElement).closest<HTMLElement>('[data-place]');
    if (!direction || !current) return;
    event.preventDefault();
    const box = current.getBoundingClientRect();
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    let nearest: { element: HTMLElement; distance: number } | null = null;
    for (const element of board.current?.querySelectorAll<HTMLElement>('[data-place]') ?? []) {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      const [awayX, awayY] = [(left + right) / 2 - x, (top + bottom) / 2 - y];
      const ahead = awayX * direction[0] + awayY * direction[1];
      // The bar is far wider than a point: it counts as straight ahead when it covers the way.
      const isStraight = direction[0] ? top < y && y < bottom : left < x && x < right;
      const aside = isStraight ? 0 : Math.abs(direction[0] ? awayY : awayX);
      const distance = ahead + aside * 3;
      if (ahead > 4 && (!nearest || distance < nearest.distance)) nearest = { element, distance };
    }
    if (!nearest) return;
    setCursor(nearest.element.dataset.place!);
    nearest.element.focus();
  }

  const classesOf = (place: number) => [
    sources.has(place) && 'is-source',
    from === place && 'is-picked',
    routes.some(({ to }) => to === place) && 'is-target',
  ];
  const join = (...classes: (string | false)[]) => classes.filter(Boolean).join(' ');
  const press = (id: string, place: number) => ({
    type: 'button' as const,
    'data-place': id,
    tabIndex: cursor === id ? 0 : -1,
    'aria-pressed': from === place,
    'aria-disabled': !sources.has(place) && !routes.some(({ to }) => to === place),
    onFocus: () => setCursor(id),
    onClick: () => choose(place),
  });

  function stack(side: Side, count: number, room = STACK) {
    return Array.from({ length: Math.min(count, room) }, (_, index) => (
      <span key={`${side}-${index}`} className={`backgammon-checker side-${side}`}>
        {index === room - 1 && count > room && format(count)}
      </span>
    ));
  }

  function renderPoint(point: number) {
    const place = pointOf(rule, turn, point);
    const pinned = pinnedOn(game.board, point) as Side | 0;
    const held = ([1, 2] as const)
      .map((side) => ({ side, count: countAt(game.board, side, pointOf(rule, side, point)) }))
      .filter(({ count }) => count > 0)
      // The pinned checker lies at the bottom.
      .sort((a, b) => Number(b.side === pinned) - Number(a.side === pinned));
    const names = held.map(
      ({ side, count }) => `${nameOf(side)} ${format(count)}${side === pinned ? ` (${ui.pinned})` : ''}`,
    );
    const isTarget = routes.some(({ to }) => to === place);
    return (
      <button
        key={point}
        {...press(String(point), place)}
        className={join(
          'backgammon-point',
          point <= 12 ? 'is-near' : 'is-far',
          point % 2 === 0 && 'is-even',
          last.has(point) && 'is-last',
          ...classesOf(place),
        )}
        style={spotOf(point)}
        aria-label={`${ui.point} ${format(point)}${names.length ? `: ${names.join(', ')}` : ''}${isTarget ? ' ✓' : ''}`}
      >
        <span className="backgammon-number" aria-hidden="true">
          {format(point)}
        </span>
        <span className="backgammon-stack" aria-hidden="true">
          {held.map(({ side, count }) =>
            stack(side, count, pinned && side !== pinned ? STACK - 1 : STACK),
          )}
        </span>
      </button>
    );
  }

  const onBar = (side: Side) => countAt(game.board, side, BAR);
  const offOf = (side: Side) => countAt(game.board, side, OFF);
  const describe = (name: string, count: (side: Side) => number) =>
    `${name}: ${([1, 2] as const).map((side) => `${nameOf(side)} ${format(count(side))}`).join(', ')}`;

  return (
    <div
      ref={board}
      className="backgammon-board"
      role="group"
      aria-label={ui.boardLabel}
      data-early-tap="ignore"
      onKeyDown={pressKey}
    >
      {Array.from({ length: 24 }, (_, index) => renderPoint(index + 1))}
      <button
        {...press('bar', BAR)}
        className={join('backgammon-bar', ...classesOf(BAR))}
        aria-label={describe(ui.bar, onBar)}
      >
        {([otherSide(turn), turn] as const).map((side) => (
          <span key={side} className="backgammon-stack" aria-hidden="true">
            {stack(side, onBar(side))}
          </span>
        ))}
      </button>
      <button
        {...press('off', OFF)}
        className={join('backgammon-off', ...classesOf(OFF))}
        aria-label={describe(ui.off, offOf)}
      >
        {([2, 1] as const).map((side) => (
          <span key={side} className={`backgammon-tray side-${side}`} aria-hidden="true">
            <i>
              {Array.from({ length: offOf(side) }, (_, index) => (
                <b key={index} />
              ))}
            </i>
            {format(offOf(side))}
          </span>
        ))}
      </button>
    </div>
  );
}
