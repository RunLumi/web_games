import type { Side } from './turns';

/** An X or an O drawn with strokes. Each game sets its own colors through `side-1` and `side-2`. */
export function XoMark({ side, className }: { side: Side; className: string }) {
  return (
    <svg className={`${className} side-${side}`} viewBox="0 0 24 24" aria-hidden="true">
      {side === 1 ? (
        <path d="M5.5 5.5 18.5 18.5 M18.5 5.5 5.5 18.5" />
      ) : (
        <circle cx="12" cy="12" r="7" />
      )}
    </svg>
  );
}
