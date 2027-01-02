import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { cardFor, itemsOf, letterOf, LETTERS, type Deck } from './rules';

type SheetProps = {
  deck: Deck;
  codes: readonly string[];
  title: string;
  ui: Record<string, string>;
  lang: string;
  format: (value: number) => string;
};

/** Cards and a call sheet on paper. The screen never shows them. */
export function Sheet({ deck, codes, title, ui, lang, format }: SheetProps) {
  const text = (value: number) => (deck.kind === 'words' ? deck.words[value] : format(value));
  return createPortal(
    <div className="bingo-sheets" lang={lang} aria-hidden="true">
      <section className={`bingo-paper is-${deck.kind}`}>
        {codes.map((code) => {
          const card = cardFor(deck, code);
          return (
            <article key={code}>
              <h2 dir="auto">{title}</h2>
              <div
                className="bingo-grid"
                dir="ltr"
                style={{ '--columns': card.columns } as CSSProperties}
              >
                {deck.kind === '75' &&
                  LETTERS.map((letter) => (
                    <b key={letter} className="bingo-letter">
                      {letter}
                    </b>
                  ))}
                {card.cells.map((value, at) => (
                  <span key={at} className={at === card.free ? 'is-free' : ''}>
                    <bdi>{at === card.free ? ui.free : value === null ? '' : text(value)}</bdi>
                  </span>
                ))}
              </div>
              <p dir="ltr">{`${code} · runlumi.app${window.location.pathname}`}</p>
            </article>
          );
        })}
      </section>
      <section className="bingo-calls">
        <h2 dir="auto">{`${title} – ${ui.callList}`}</h2>
        <ul dir={deck.kind === 'words' ? undefined : 'ltr'}>
          {itemsOf(deck).map((value) => (
            <li key={value}>
              <span className="bingo-box" />
              <bdi>{deck.kind === '75' ? `${letterOf(value)} ${format(value)}` : text(value)}</bdi>
            </li>
          ))}
        </ul>
      </section>
    </div>,
    document.body,
  );
}
