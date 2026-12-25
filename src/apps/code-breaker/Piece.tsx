/** Each colour has a shape of its own, so nobody has to tell the colours apart. */
const shapes: readonly string[] = [
  // Triangle, square, diamond, plus, ring, moon, star, bars.
  'M12 5l8 14H4z',
  'M6 6h12v12H6z',
  'M12 3l8 9-8 9-8-9z',
  'M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z',
  'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 4.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z',
  'M15.5 3.8A8.6 8.6 0 1 0 20 16.2 8 8 0 0 1 15.5 3.8z',
  'M12 3l2.7 6 6.3.7-4.7 4.3 1.3 6.4L12 17.2l-5.6 3.2L7.7 14 3 9.7l6.3-.7z',
  'M5 5h4v14H5zM10.5 5h3v14h-3zM15 5h4v14h-4z',
];
export const colorNames = [
  'red',
  'blue',
  'yellow',
  'green',
  'purple',
  'orange',
  'white',
  'black',
] as const;

type PieceProps = { symbol: number; isDigit: boolean; format: (value: number) => string };

/** A coloured button from the tin, or a digit. Its name is told by what holds it. */
export function Piece({ symbol, isDigit, format }: PieceProps) {
  if (isDigit) {
    return (
      <span className="tin-piece is-digit" aria-hidden="true">
        {format(symbol)}
      </span>
    );
  }
  return (
    <span className="tin-piece" data-color={colorNames[symbol]} aria-hidden="true">
      <svg viewBox="0 0 24 24">
        <path d={shapes[symbol]} fillRule="evenodd" />
      </svg>
    </span>
  );
}
