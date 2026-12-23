/** A piece seen from above. Rings mark the dark side and a crown marks a king, so color is never the only cue. */
export function Piece({ isDark, isKing = false }: { isDark: boolean; isKing?: boolean }) {
  return (
    <svg className={`checkers-piece ${isDark ? 'is-dark' : 'is-light'}`} viewBox="-50 -50 100 100">
      <circle className="checkers-edge" cy="5" r="42" />
      <circle className="checkers-top" r="42" />
      {isDark && <circle className="checkers-ring" r="31" />}
      {isKing && <path className="checkers-crown" d="M-23 15v-29l12 11L0-22 11-3l12-11v29z" />}
    </svg>
  );
}
