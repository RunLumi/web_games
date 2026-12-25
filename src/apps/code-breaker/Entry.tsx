import type { KeyboardEvent } from 'react';
import { kinds, type Draft } from './rules';
import { Piece } from './Piece';

type EntryProps = {
  kind: number;
  draft: Draft;
  /** The place that the next key fills, or null when the row is full. */
  active: number | null;
  ui: Record<string, string>;
  format: (value: number) => string;
  nameOf: (symbol: number) => string;
  onChoose: (place: number) => void;
  onPut: (symbol: number) => void;
};

/** The row that is being filled in, and the keys that fill it. */
export function Entry({ kind, draft, active, ui, format, nameOf, onChoose, onPut }: EntryProps) {
  const { symbols, level, repeats } = kinds[kind];
  const isDigit = level === 'digits';

  function move(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step || event.altKey || event.ctrlKey || event.metaKey) return;
    const { place } = (event.target as HTMLElement).dataset;
    // The keys move the ring on while the focus stays; in a full row there is no ring.
    const from = active ?? Number(place ?? 0);
    const next = Math.min(draft.length - 1, Math.max(0, from + step));
    event.preventDefault();
    onChoose(next);
    event.currentTarget.querySelector<HTMLElement>(`[data-place="${next}"]`)?.focus();
  }

  return (
    <>
      <div
        className="tin-draft"
        role="group"
        aria-label={ui.yourGuess}
        dir="ltr"
        onKeyDown={move}
        data-early-tap="ignore"
      >
        {draft.map((symbol, place) => (
          <button
            key={place}
            type="button"
            className="tin-slot"
            data-place={place}
            tabIndex={place === (active ?? 0) ? 0 : -1}
            aria-pressed={place === active}
            aria-label={`${format(place + 1)}: ${symbol === null ? '–' : nameOf(symbol)}`}
            onClick={() => onChoose(place)}
          >
            {symbol !== null && <Piece symbol={symbol} isDigit={isDigit} format={format} />}
          </button>
        ))}
      </div>
      <div className={`tin-keys is-${symbols}`} dir="ltr" data-early-tap="ignore">
        {Array.from({ length: symbols }, (_, symbol) => (
          <button
            key={symbol}
            type="button"
            data-key={symbol}
            className={!repeats && draft.includes(symbol) ? 'is-used' : undefined}
            aria-label={nameOf(symbol)}
            title={isDigit ? undefined : nameOf(symbol)}
            onClick={() => onPut(symbol)}
          >
            <Piece symbol={symbol} isDigit={isDigit} format={format} />
          </button>
        ))}
      </div>
    </>
  );
}
