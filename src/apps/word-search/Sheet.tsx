import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { isTurnedFor, Strokes } from './Board';
import type { Puzzle } from './rules';

type SheetProps = { puzzle: Puzzle; title: string; ui: Record<string, string>; lang: string };

/** Two sheets of paper: the puzzle, and the answers. The screen never shows them. */
export function Sheet({ puzzle, title, ui, lang }: SheetProps) {
  const dir = isTurnedFor(puzzle) ? 'rtl' : 'ltr';
  const answers = puzzle.entries.map(({ line }, word) => ({ word, line }));
  const page = (isAnswer: boolean) => (
    <section className="seek-page">
      <h1 dir="auto">{isAnswer ? `${title} – ${ui.answers}` : title}</h1>
      <div className="seek-print-board" dir={dir} style={{ '--size': puzzle.size } as CSSProperties}>
        {isAnswer && (
          <svg viewBox={`0 0 ${puzzle.size} ${puzzle.size}`}>
            <Strokes puzzle={puzzle} marks={answers} />
          </svg>
        )}
        {puzzle.cells.map((letter, cell) => (
          <span key={cell}>{letter}</span>
        ))}
      </div>
      <ul dir={dir}>
        {puzzle.entries.map(({ text }) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
      <p dir="ltr">{`runlumi.app${window.location.pathname}`}</p>
    </section>
  );
  return createPortal(
    <div className="seek-sheets" lang={lang} aria-hidden="true">
      {page(false)}
      {page(true)}
    </div>,
    document.body,
  );
}
