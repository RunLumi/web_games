import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Jumps } from './Board';
import { placeOf, squaresOf, type Board } from './rules';

/** Longer questions do not fit in a printed square and go to the list. Wide letters count twice. */
const isShort = (text: string) =>
  text.length + (text.match(/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/gu)?.length ?? 0) <=
  36;

type SheetProps = {
  board: Board;
  title: string;
  ui: Record<string, string>;
  lang: string;
  format: (value: number) => string;
};

/** The board on paper, with a second page for the answers and the long questions. The screen never shows it. */
export function Sheet({ board, title, ui, lang, format }: SheetProps) {
  const { size, jumps, notes } = board;
  const texts = new Map(notes.map(({ square, text }) => [square, text]));
  const hasList = notes.some(({ text, answer }) => answer || !isShort(text));
  const squares = Array.from({ length: squaresOf(size) }, (_, index) => index + 1);
  return createPortal(
    <div className="climb-sheets" lang={lang} aria-hidden="true">
      <section className="climb-page">
        <h1 dir="auto">{title}</h1>
        <div className="climb-paper" dir="ltr" style={{ '--size': size } as CSSProperties}>
          <svg viewBox={`0 0 ${size} ${size}`}>
            <Jumps size={size} jumps={jumps} />
          </svg>
          {squares.map((square) => {
            const { column, row } = placeOf(size, square);
            const text = texts.get(square);
            return (
              <div key={square} style={{ gridColumn: column + 1, gridRow: row + 1 }}>
                <b>{format(square)}</b>
                {text && <span dir="auto">{isShort(text) ? text : '?'}</span>}
              </div>
            );
          })}
        </div>
        <p dir="ltr">{`runlumi.app${window.location.pathname}`}</p>
      </section>
      {hasList && (
        <section className="climb-page">
          <h1 dir="auto">{`${title} – ${ui.answers}`}</h1>
          <ul>
            {notes.map(({ square, text, answer }) => (
              <li key={square}>
                <b>{format(square)}</b> <bdi>{text}</bdi>{' '}
                {answer && <strong dir="auto">{answer}</strong>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>,
    document.body,
  );
}
