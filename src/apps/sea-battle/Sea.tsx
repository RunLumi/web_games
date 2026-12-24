import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { ruleSets, type Fleet, type SeaView, type Ship } from './rules';

export const arrows: Readonly<Record<string, readonly [down: number, right: number]>> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/** Where a ship lies on the grid of its board. */
export function shipArea(ship: Ship, size: number): CSSProperties {
  const [first, last] = [ship[0], ship[ship.length - 1]];
  const row = Math.floor(first / size) + 1;
  const column = (first % size) + 1;
  const isDown = last - first >= size;
  return {
    gridArea: `${row} / ${column} / span ${isDown ? ship.length : 1} / span ${isDown ? 1 : ship.length}`,
  };
}

/** A square is named by its row and column, as in the rules below the game. */
export const squareName = (cell: number, size: number, format: (value: number) => string): string =>
  `${format(Math.floor(cell / size) + 1)}, ${format((cell % size) + 1)}`;

/** The length of a ship and the squares at its two ends. */
export function shipName(ship: Ship, size: number, format: (value: number) => string): string {
  const ends = ship.length > 1 ? [ship[0], ship[ship.length - 1]] : [ship[0]];
  return `${format(ship.length)}: ${ends.map((cell) => squareName(cell, size, format)).join(' – ')}`;
}

type SeaProps = {
  view: SeaView;
  label: string;
  /** Ships to draw: a player's own, or the ones left when the game is over. */
  ships?: Fleet;
  /** The latest shot at this sea. */
  last: number | null;
  /** Names for the marks a player can meet, for screen readers. */
  markNames: Readonly<{ miss: string; hit: string; sunk: string }>;
  format: (value: number) => string;
  /** Without it the sea is only a picture. */
  onFire?: (cell: number) => void;
  canFire?: boolean;
};

export function Sea({
  view,
  label,
  ships = [],
  last,
  markNames,
  format,
  onFire,
  canFire = false,
}: SeaProps) {
  const { size } = ruleSets[view.rule];
  const board = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState(0);
  const focusable = cursor < size * size ? cursor : 0;

  const nameOf = (cell: number) => {
    const mark = view.marks[cell];
    const name = mark === 'unknown' ? '' : `: ${markNames[mark === 'clear' ? 'miss' : mark]}`;
    return squareName(cell, size, format) + name;
  };

  function pressKey(event: KeyboardEvent) {
    const step = arrows[event.key];
    if (!step) return;
    event.preventDefault();
    const row = Math.min(size - 1, Math.max(0, Math.floor(focusable / size) + step[0]));
    const column = Math.min(size - 1, Math.max(0, (focusable % size) + step[1]));
    setCursor(row * size + column);
    board.current?.querySelector<HTMLElement>(`[data-cell="${row * size + column}"]`)?.focus();
  }

  const shipShapes = ships.map((ship) => (
    <span key={ship[0]} className="sea-ship" style={shipArea(ship, size)} aria-hidden="true" />
  ));
  const boardStyle = { '--size': size } as CSSProperties;
  const classOf = (cell: number) =>
    `sea-square is-${view.marks[cell]}${cell === last ? ' is-last' : ''}`;
  const areaOf = (cell: number) => ({
    gridArea: `${Math.floor(cell / size) + 1} / ${(cell % size) + 1}`,
  });

  if (!onFire) {
    const seen = [
      ...ships.map((ship) => shipName(ship, size, format)),
      ...view.marks.flatMap((mark, cell) =>
        mark === 'unknown' || mark === 'clear' ? [] : [nameOf(cell)],
      ),
    ];
    return (
      <div className="sea-board" style={boardStyle} role="img" aria-label={[label, ...seen].join('. ')}>
        {shipShapes}
        {view.marks.map((_, cell) => (
          <span key={cell} className={classOf(cell)} style={areaOf(cell)} />
        ))}
      </div>
    );
  }

  return (
    <div
      ref={board}
      className={`sea-board is-target${canFire ? ' is-open' : ''}`}
      style={boardStyle}
      role="group"
      aria-label={label}
      data-early-tap="ignore"
      onKeyDown={pressKey}
    >
      {shipShapes}
      {view.marks.map((mark, cell) => (
        <button
          key={cell}
          type="button"
          data-cell={cell}
          className={classOf(cell)}
          style={areaOf(cell)}
          tabIndex={cell === focusable ? 0 : -1}
          aria-label={nameOf(cell)}
          aria-disabled={!canFire || mark !== 'unknown'}
          onClick={() => {
            setCursor(cell);
            if (canFire && mark === 'unknown') onFire(cell);
          }}
          onFocus={(event) => event.currentTarget.matches(':focus-visible') && setCursor(cell)}
        />
      ))}
    </div>
  );
}
