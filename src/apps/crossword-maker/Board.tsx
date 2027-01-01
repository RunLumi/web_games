import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { widestPart } from '../../lib/game/word-size';
import { isTurnedFor, type Entry, type Marks, type Puzzle } from './rules';

type BoardProps = {
  puzzle: Puzzle;
  marks: Marks;
  /** The chosen square and the word that runs through it. */
  cell: number;
  entry: Entry;
  /** The square that a hint has just filled. */
  given: number | null;
  isDone: boolean;
  ui: Record<string, string>;
  format: (value: number) => string;
  onTap: (cell: number) => void;
  onMove: (step: { down: number; along: number }) => void;
};

/** The small number in the first square of each word. */
export const numbersOf = ({ entries }: Puzzle) =>
  new Map(entries.map(({ cells, number }) => [cells[0], number]));

/** Joined letters and vowel signs beside a letter need more room than one letter. */
export const roomOf = (letter: string) => {
  const width = widestPart(letter || ' ');
  return width > 2 ? ' is-widest' : width > 1.5 ? ' is-wide' : '';
};

/** The squares. The board is one Tab stop; the arrow keys go from square to square. */
export function Board(props: BoardProps) {
  const { puzzle, marks, cell: chosen, entry, given, isDone, ui, format, onTap, onMove } = props;
  const { width, height, cells, entries } = puzzle;
  const board = useRef<HTMLDivElement | null>(null);
  const isTurned = isTurnedFor(puzzle);
  const numbers = numbersOf(puzzle);
  const inWord = new Set(entry.cells);

  // The focus follows the letters that are typed, but is never taken from another part of the page.
  useEffect(() => {
    const square = board.current?.querySelector<HTMLElement>(`[data-cell="${chosen}"]`);
    if (!square) return;
    if (board.current!.contains(document.activeElement)) square.focus({ preventScroll: true });
    // A large board is wider than a phone.
    const stage = board.current!.parentElement!;
    if (stage.scrollWidth > stage.clientWidth)
      square.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [chosen]);

  function key(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const ahead = isTurned ? 'ArrowLeft' : 'ArrowRight';
    const back = isTurned ? 'ArrowRight' : 'ArrowLeft';
    const step = {
      ArrowDown: { down: 1, along: 0 },
      ArrowUp: { down: -1, along: 0 },
      [ahead]: { down: 0, along: 1 },
      [back]: { down: 0, along: -1 },
    }[event.key];
    if (!step) return;
    event.preventDefault();
    onMove(step);
  }

  const labelOf = (cell: number) => {
    const words = entries
      .filter((one) => one.cells.includes(cell))
      .map((one) => `${format(one.number)} ${one.isDown ? ui.down : ui.across}: ${one.clue}`);
    const place = `${ui.row} ${format(Math.floor(cell / width) + 1)}, ${ui.column} ${format((cell % width) + 1)}`;
    return [marks[cell] || ui.emptySquare, place, ...words].join('. ');
  };

  return (
    <div className="pool-stage">
      <div
        ref={board}
        className={`pool-board${isDone ? ' is-done' : ''}`}
        role="group"
        aria-label={ui.boardLabel}
        dir={isTurned ? 'rtl' : 'ltr'}
        style={{ '--columns': width, '--rows': height } as CSSProperties}
        onKeyDown={key}
      >
        {cells.map((letter, cell) =>
          letter === null ? (
            <span key={cell} />
          ) : (
            <button
              key={cell}
              type="button"
              data-cell={cell}
              className={`pool-cell${roomOf(marks[cell])}${!isDone && inWord.has(cell) ? ' is-word' : ''}${!isDone && cell === chosen ? ' is-chosen' : ''}${cell === given ? ' is-given' : ''}`}
              tabIndex={cell === chosen ? 0 : -1}
              aria-pressed={cell === chosen}
              aria-label={labelOf(cell)}
              onClick={() => onTap(cell)}
            >
              {numbers.has(cell) && <small>{format(numbers.get(cell)!)}</small>}
              <span>{marks[cell]}</span>
            </button>
          ),
        )}
      </div>
    </div>
  );
}
