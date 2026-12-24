import { memo, useRef, useState, type KeyboardEvent } from 'react';
import type { Board, Miss } from './rules';

type PanesProps = {
  board: Board;
  lit: number | null;
  /** The two lights that ended the game. */
  miss: Miss | null;
  words: { wrong: string; right: string };
  isOpen: boolean;
  label: string;
  format: (value: number) => string;
  onTap: (tile: number) => void;
};

/** One shape for each of the four coloured lights, so they never differ by colour alone. */
const shapes = [
  <circle key="circle" cx="50" cy="50" r="24" />,
  <path key="triangle" d="M50 23 78 73H22Z" />,
  <path key="square" d="M28 28h44v44H28Z" />,
  <path key="diamond" d="M50 18 80 50 50 82 20 50Z" />,
];

/** The window. It is one Tab stop; the arrow keys move and, up to nine lights, digits tap. */
export const Panes = memo(function Panes({
  board,
  lit,
  miss,
  words,
  isOpen,
  label,
  format,
  onTap,
}: PanesProps) {
  const size = Math.sqrt(board);
  const [current, setCurrent] = useState(0);
  const panes = useRef<(HTMLButtonElement | null)[]>([]);

  function handleKey(event: KeyboardEvent) {
    // A held Enter would go on tapping, also when it was pressed on Start.
    if (event.key === 'Enter' && event.repeat) event.preventDefault();
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const digit = /^[1-9]$/.test(event.key) ? Number(event.key) - 1 : -1;
    if (digit >= 0 && digit < board && board <= 9) {
      event.preventDefault();
      if (!event.repeat && isOpen) onTap(digit);
      return;
    }
    const row = Math.floor(current / size);
    const column = current % size;
    const target = {
      ArrowLeft: column > 0 ? current - 1 : current,
      ArrowRight: column < size - 1 ? current + 1 : current,
      ArrowUp: row > 0 ? current - size : current,
      ArrowDown: row < size - 1 ? current + size : current,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    setCurrent(target);
    panes.current[target]?.focus();
  }

  return (
    <div className="sequence-panes" role="group" aria-label={label} dir="ltr" onKeyDown={handleKey}>
      {Array.from({ length: board }, (_, pane) => {
        const mark = miss?.right === pane ? '✓' : miss?.tapped === pane ? '✕' : '';
        const word = mark && (mark === '✓' ? words.right : words.wrong);
        const states = [
          board === 4 && `is-colour-${pane}`,
          (lit === pane || miss?.right === pane) && 'is-lit',
          mark === '✕' && 'is-wrong',
        ];
        return (
          <button
            key={pane}
            ref={(button) => {
              panes.current[pane] = button;
            }}
            type="button"
            className={['sequence-pane', ...states].filter(Boolean).join(' ')}
            data-pane={pane}
            tabIndex={pane === Math.min(current, board - 1) ? 0 : -1}
            aria-label={`${format(pane + 1)}${word && `, ${word}`}`}
            aria-disabled={!isOpen}
            onFocus={() => setCurrent(pane)}
            onClick={() => isOpen && onTap(pane)}
          >
            {board === 4 && (
              <svg viewBox="0 0 100 100" aria-hidden="true">
                {shapes[pane]}
              </svg>
            )}
            {mark && <b aria-hidden="true">{mark}</b>}
          </button>
        );
      })}
    </div>
  );
});
