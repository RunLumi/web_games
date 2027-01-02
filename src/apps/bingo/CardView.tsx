import type { CSSProperties } from 'react';
import type { Card } from './rules';

/** Letters of scripts that break between any two of them. */
const unspaced =
  /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}]/u;

/** How many letters must fit side by side: the longest word, and a few where any break will do. */
const longestOf = (text: string) =>
  Math.max(3, ...text.split(/[\s\-/]+/).map((part) => (unspaced.test(part) ? 4 : [...part].length)));

type CardViewProps = {
  card: Card;
  /** The letters over the columns of the 75-number card. */
  heads: readonly string[] | null;
  label: string;
  freeLabel: string;
  text: (value: number) => string;
  marks: readonly number[];
  /** The squares of complete lines. */
  won: readonly number[];
  /** Absent when the card is only shown. */
  onMark?: (at: number) => void;
  /** Before the saved card is read, the squares stay empty. */
  isBlank?: boolean;
  /** A card of typed words, whose squares grow with them. */
  isList?: boolean;
};

/**
 * A card on the screen. The 90-number ticket shows its five numbers of each row side by side: nine
 * columns would leave squares too small for a finger on a phone. The printed ticket keeps its blanks.
 */
export function CardView({
  card,
  heads,
  label,
  freeLabel,
  text,
  marks,
  won,
  onMark,
  isBlank,
  isList,
}: CardViewProps) {
  const isTicket = card.columns !== card.rows;
  const squares = card.cells.map((value, at) => ({ value, at }));
  const shown = isTicket ? squares.filter(({ value }) => value !== null) : squares;
  return (
    <div
      className={`bingo-card is-${isTicket ? 'ticket' : card.columns}${isList ? ' is-list' : ''}`}
      style={{ '--columns': card.columns } as CSSProperties}
      role="group"
      aria-label={label}
      dir="ltr"
    >
      {heads?.map((letter) => (
        <span key={letter} className="bingo-letter" aria-hidden="true">
          {letter}
        </span>
      ))}
      {shown.map(({ value, at }) => {
        if (at === card.free) {
          return (
            <span key={at} className="bingo-square is-marked is-free">
              <bdi>{freeLabel}</bdi>
            </span>
          );
        }
        const words = isBlank || value === null ? '' : text(value);
        const style = isList ? ({ '--longest': longestOf(words) } as CSSProperties) : undefined;
        const isMarked = marks.includes(at);
        const className = `bingo-square${isMarked ? ' is-marked' : ''}${won.includes(at) ? ' is-won' : ''}`;
        return onMark ? (
          <button
            key={at}
            type="button"
            className={className}
            style={style}
            data-square={at}
            data-early-tap="ignore"
            aria-pressed={isMarked}
            onClick={() => onMark(at)}
          >
            <bdi>{words}</bdi>
          </button>
        ) : (
          <span key={at} className={className} style={style} data-square={at}>
            <bdi>{words}</bdi>
          </span>
        );
      })}
    </div>
  );
}
