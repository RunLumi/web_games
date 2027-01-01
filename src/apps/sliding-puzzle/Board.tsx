import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react';
import { goalCell, lineTo, type Hint, type Tiles } from './rules';

type BoardProps = {
  size: number;
  tiles: Tiles;
  hint: Hint | null;
  isDone: boolean;
  ui: Record<string, string>;
  format: (value: number) => string;
  place: (cell: number) => string;
  /** This cell was pressed. It may be the gap or a tile that cannot slide. */
  onPress: (cell: number) => void;
};

/** Where the tile that an arrow key moves stands, seen from the gap. */
const steps: Record<string, readonly [number, number]> = {
  ArrowUp: [1, 0],
  ArrowDown: [-1, 0],
  ArrowLeft: [0, 1],
  ArrowRight: [0, -1],
};

/** The plates in their frame. The board is one Tab stop; an arrow key moves a plate into the gap. */
export function Board({ size, tiles, hint, isDone, ui, format, place, onPress }: BoardProps) {
  const board = useRef<HTMLDivElement | null>(null);
  /** The plate has moved when the finger came down, so the click that follows does nothing. */
  const isSpent = useRef(false);
  const gap = tiles.indexOf(0);

  // On a phone a hint can lie outside the part of the board that is on the screen.
  useEffect(() => {
    if (hint) board.current?.scrollIntoView({ block: 'nearest' });
  }, [hint]);

  function key(event: KeyboardEvent) {
    // A key that is held down would slide the tile to and fro.
    if (event.key === 'Enter' && event.repeat) event.preventDefault();
    const step = steps[event.key];
    if (!step || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    const [row, column] = [Math.floor(gap / size) + step[0], (gap % size) + step[1]];
    if (isDone || row < 0 || column < 0 || row >= size || column >= size) return;
    onPress(row * size + column);
  }

  /** Enter, Space and screen readers, which may send no pointer before the click. */
  function click(event: MouseEvent) {
    const wasSpent = isSpent.current;
    isSpent.current = false;
    if (isDone || (event.detail > 0 && wasSpent)) return;
    const plate = (event.target as Element).closest<HTMLElement>('[data-tile]');
    if (plate) onPress(tiles.indexOf(Number(plate.dataset.tile)));
  }

  const at = (cell: number) =>
    ({ '--row': Math.floor(cell / size), '--column': cell % size }) as CSSProperties;
  const numbers = Array.from({ length: tiles.length - 1 }, (_, index) => index + 1);

  return (
    <div
      ref={board}
      className={`plate-board${isDone ? ' is-done' : ''}`}
      role="group"
      tabIndex={0}
      dir="ltr"
      aria-label={`${ui.boardLabel}. ${ui.empty}: ${place(gap)}`}
      data-early-tap="ignore"
      style={{ '--across': size } as CSSProperties}
      onKeyDown={key}
      onClick={click}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onPress(gap);
      }}
    >
      {/* The order in the page never changes, so that every plate glides to its new place. */}
      {numbers.map((tile) => {
        const cell = tiles.indexOf(tile);
        const classes = [
          'plate',
          goalCell(size, tile) === cell && 'is-home',
          lineTo(size, tiles, cell).length > 0 && 'is-free',
          hint?.tiles.includes(tile) && 'is-hint',
        ];
        return (
          <button
            key={`${size}-${tile}`}
            type="button"
            tabIndex={-1}
            data-tile={tile}
            data-cell={cell}
            className={classes.filter(Boolean).join(' ')}
            style={at(cell)}
            aria-label={`${format(tile)}. ${place(cell)}`}
            onPointerDown={(event) => {
              if (isDone || event.button !== 0) return;
              isSpent.current = true;
              onPress(cell);
            }}
          >
            <span>{format(tile)}</span>
          </button>
        );
      })}
      {hint?.goals.map((cell, index) => (
        <i key={cell} className="plate-goal" data-goal={cell} style={at(cell)} aria-hidden="true">
          {format(hint.tiles[index])}
        </i>
      ))}
    </div>
  );
}
