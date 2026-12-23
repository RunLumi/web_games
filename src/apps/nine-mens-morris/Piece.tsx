import type { Side } from '../../lib/game/turns';

/** A millstone seen from above. The dark one has grooves, so color is never the only cue. */
export function Piece({ side }: { side: Side }) {
  return (
    <svg className={`morris-piece ${side === 1 ? 'is-light' : 'is-dark'}`} viewBox="-50 -50 100 100">
      <circle className="morris-edge" cy="4" r="43" />
      <circle className="morris-top" r="43" />
      {side === 2 && (
        <path
          className="morris-grooves"
          d="M0-34v17M0 17v17M-34 0h17M17 0h17M-24-24l12 12M12 12l12 12M24-24 12-12M-12 12l-12 12"
        />
      )}
      <circle className="morris-eye" r="8" />
    </svg>
  );
}
