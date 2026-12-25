import { useEffect, useRef } from 'react';
import { kinds, type Answer, type Clue } from './rules';
import { Piece } from './Piece';

type RowsProps = {
  kind: number;
  clues: readonly Clue[];
  /** The row whose answer a hint is about. */
  marked: number | null;
  ui: Record<string, string>;
  format: (value: number) => string;
  nameOf: (symbol: number) => string;
};

/** So many rows are always there, so the board does not grow under the first guesses. */
const MIN_ROWS = 6;

/** Full dots for the right place, rings for the wrong one, and a dash when nothing is right. */
export function Pegs({ placed, misplaced }: Answer) {
  return (
    <span className="tin-pegs" aria-hidden="true">
      {Array.from({ length: placed }, (_, index) => (
        <i key={`placed${index}`} className="is-placed" />
      ))}
      {Array.from({ length: misplaced }, (_, index) => (
        <i key={`misplaced${index}`} className="is-misplaced" />
      ))}
      {placed + misplaced === 0 && <i className="is-none" />}
    </span>
  );
}

/** Every guess with its answer, the oldest first. */
export function Rows({ kind, clues, marked, ui, format, nameOf }: RowsProps) {
  const { places, level } = kinds[kind];
  const isDigit = level === 'digits';
  const list = useRef<HTMLOListElement | null>(null);

  // On a small screen the row that matters can lie under the keys or above the screen.
  useEffect(() => {
    const at = marked ?? clues.length - 1;
    if (at >= 0) list.current?.children[at]?.scrollIntoView({ block: 'nearest' });
  }, [clues.length, marked]);

  return (
    <ol className="tin-rows" ref={list} dir="ltr">
      {clues.map(({ guess, answer }, row) => (
        <li key={row} className={row === marked ? 'is-marked' : undefined} data-row={row}>
          <span className="sr-only">
            {`${guess.map(nameOf).join(', ')}. ${ui.placed}: ${format(answer.placed)}. ${ui.misplaced}: ${format(answer.misplaced)}.`}
          </span>
          <span className="tin-number" aria-hidden="true">
            {format(row + 1)}
          </span>
          {guess.map((symbol, place) => (
            <Piece key={place} symbol={symbol} isDigit={isDigit} format={format} />
          ))}
          <Pegs {...answer} />
        </li>
      ))}
      {Array.from({ length: Math.max(0, MIN_ROWS - clues.length) }, (_, index) => (
        <li key={`empty${index}`} className="is-empty" aria-hidden="true">
          <span className="tin-number">{format(clues.length + index + 1)}</span>
          {Array.from({ length: places }, (_, place) => (
            <span key={place} className="tin-hole" />
          ))}
          <span className="tin-pegs" />
        </li>
      ))}
    </ol>
  );
}
