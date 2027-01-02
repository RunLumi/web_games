import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { numbersOf, roomOf } from './Board';
import { Clue } from './Clue';
import { isTurnedFor, type Puzzle } from './rules';

type SheetProps = {
  puzzle: Puzzle;
  title: string;
  ui: Record<string, string>;
  lang: string;
  format: (value: number) => string;
};

/** Two sheets of paper: the puzzle, and the answers. The screen never shows them. */
export function Sheet({ puzzle, title, ui, lang, format }: SheetProps) {
  const dir = isTurnedFor(puzzle) ? 'rtl' : 'ltr';
  const numbers = numbersOf(puzzle);
  const page = (isAnswer: boolean) => (
    <section className="pool-page">
      <h1 dir="auto">{isAnswer ? `${title} – ${ui.answers}` : title}</h1>
      <div
        className="pool-print-board"
        dir={dir}
        style={{ '--columns': puzzle.width, '--rows': puzzle.height } as CSSProperties}
      >
        {puzzle.cells.map((letter, cell) =>
          letter === null ? (
            <i key={cell} />
          ) : (
            <span key={cell} className={roomOf(letter)}>
              {numbers.has(cell) && <small>{format(numbers.get(cell)!)}</small>}
              {isAnswer && letter}
            </span>
          ),
        )}
      </div>
      {!isAnswer && (
        <div className="pool-print-clues" dir={dir}>
          {[false, true].map((isDown) => {
            const words = puzzle.entries.filter((entry) => entry.isDown === isDown);
            return (
              words.length > 0 && (
                <section key={String(isDown)}>
                  <h2>{isDown ? ui.down : ui.across}</h2>
                  {words.map(({ number, clue, letters }) => (
                    <p key={number}>
                      <b>{format(number)}</b> <Clue text={clue} /> ({format(letters.length)})
                    </p>
                  ))}
                </section>
              )
            );
          })}
        </div>
      )}
      <p className="pool-address" dir="ltr">{`runlumi.app${window.location.pathname}`}</p>
    </section>
  );
  return createPortal(
    <div className="pool-sheets" lang={lang} aria-hidden="true">
      {page(false)}
      {page(true)}
    </div>,
    document.body,
  );
}
