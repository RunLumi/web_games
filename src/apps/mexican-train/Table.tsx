import { endValue, isDouble, tiles, type Table as TableState } from './rules';

/** Where the pips of a number lie in a square two units wide. Nine and under use a 3 by 3 grid. */
const spots: readonly (readonly (readonly [number, number])[])[] = (() => {
  const grid = (columns: number[], rows: number[]) =>
    columns.flatMap((x) => rows.map((y) => [x, y] as const));
  const three = [-0.55, 0, 0.55];
  const corners = grid([-0.55, 0.55], [-0.55, 0.55]);
  const sides = grid([-0.55, 0.55], [0]);
  const middle = [[0, 0]] as const;
  const four = [-0.63, -0.21, 0.21, 0.63];
  return [
    [],
    middle,
    [corners[0], corners[3]],
    [corners[0], corners[3], ...middle],
    corners,
    [...corners, ...middle],
    [...corners, ...sides],
    [...corners, ...sides, ...middle],
    [...corners, ...sides, ...grid([0], [-0.55, 0.55])],
    grid(three, three),
    [...grid([-0.55, 0.55], four), [0, -0.3], [0, 0.3]],
    [...grid([-0.55, 0.55], four), ...grid([0], three)],
    grid(three, four),
  ];
})();

/** One half of a tile: pips in the colour of the number, or the number itself. */
type HalfProps = { x: number; y: number; value: number; digits?: (value: number) => string };

function Half({ x, y, value, digits }: HalfProps) {
  if (digits) {
    return (
      <text
        className={`mt-digit mt-n${value}`}
        x={x}
        y={y}
        dominantBaseline="central"
        textAnchor="middle"
      >
        {digits(value)}
      </text>
    );
  }
  const size = value > 9 ? 0.19 : 0.23;
  return (
    <g className={`mt-pips mt-n${value}`}>
      {spots[value].map(([dx, dy], index) => (
        <circle key={index} cx={x + dx * 0.95} cy={y + dy * 0.95} r={size} />
      ))}
    </g>
  );
}

type TileProps = {
  /** The number on the left, or on top for a standing tile. */
  a: number;
  b: number;
  /** Write numbers in the language's digits instead of drawing pips. */
  digits?: (value: number) => string;
  /** Doubles stand across the train. */
  standing?: boolean;
};

export function Tile({ a, b, digits, standing = false }: TileProps) {
  const [width, height] = standing ? [2, 4] : [4, 2];
  return (
    <svg
      className={standing ? 'mt-face is-standing' : 'mt-face'}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      focusable="false"
    >
      <rect className="mt-body" x={0.06} y={0.06} width={width - 0.12} height={height - 0.12} rx={0.3} />
      {standing ? (
        <line className="mt-seam" x1={0.4} y1={2} x2={1.6} y2={2} />
      ) : (
        <line className="mt-seam" x1={2} y1={0.4} x2={2} y2={1.6} />
      )}
      <Half x={1} y={1} value={a} digits={digits} />
      <Half x={standing ? 1 : 3} y={standing ? 3 : 1} value={b} digits={digits} />
    </svg>
  );
}

/** A tile held in a hand, low number on the left. */
export function HandTile({ tile, digits }: { tile: number; digits?: (value: number) => string }) {
  return <Tile a={tiles[tile][0]} b={tiles[tile][1]} digits={digits} />;
}

/** Only the newest tiles are drawn; the count says how many lie there. */
const SHOWN = 6;

export type Row = {
  /** Which train, in the rules' numbering. */
  train: number;
  name: string;
  /** What a screen reader is told about the train. */
  label: string;
  /** The owner's points and tiles in hand. The Mexican train has no owner. */
  owner?: { score: string; count: string; isTurn: boolean };
};

type TrainsProps = {
  table: TableState;
  rows: readonly Row[];
  label: string;
  openText: string;
  tilesText: string;
  scoreText: string;
  /** Trains the chosen tile can go to. */
  lit: readonly number[];
  hinted: number | null;
  /** The tile just laid. */
  last: number | null;
  isOver: boolean;
  asNumber: boolean;
  format: (value: number) => string;
  /** The label of the button on the end of a train. */
  endLabel: (row: Row, value: number) => string;
  onPick: (train: number) => void;
};

/** One row for each train, each with its newest tiles and the number its end shows. */
export function Trains({
  table,
  rows,
  label,
  openText,
  tilesText,
  scoreText,
  lit,
  hinted,
  last,
  isOver,
  asNumber,
  format,
  endLabel,
  onPick,
}: TrainsProps) {
  const mexican = table.trains.length - 1;
  return (
    <ul className="mt-trains" aria-label={label}>
      {rows.map((row) => {
        const { train, name, owner } = row;
        const { tiles: laid, isOpen } = table.trains[train];
        const value = endValue(table, train);
        const isLit = lit.includes(train);
        const mustCover = table.double === train && !isOver;
        return (
          <li
            key={train}
            className={`mt-train${train === mexican ? ' is-mexican' : ''}${owner?.isTurn ? ' is-turn' : ''}${isOpen && train !== mexican ? ' is-open' : ''}${mustCover ? ' must-cover' : ''}`}
          >
            <span className="mt-owner">
              <span className="mt-name">{name}</span>
              {owner && (
                <span className="mt-stats">
                  <span className="mt-count">
                    <span className="sr-only">{tilesText}: </span>
                    <span aria-hidden="true">▮ </span>
                    {owner.count}
                  </span>
                  <span className="mt-score">
                    <span className="sr-only">{scoreText}: </span>
                    {owner.score}
                  </span>
                </span>
              )}
              {isOpen && train !== mexican && <span className="mt-flag">{openText}</span>}
            </span>
            <span className="mt-rail" dir="ltr">
              <span className="sr-only">{row.label}</span>
              <span className="mt-cars" aria-hidden="true">
                {laid.slice(-SHOWN).map(({ tile, a, b }) => (
                  <span key={tile} className={tile === last ? 'mt-car is-last' : 'mt-car'}>
                    <Tile a={a} b={b} digits={asNumber ? format : undefined} standing={isDouble(tile)} />
                  </span>
                ))}
              </span>
              <span className="mt-length" aria-hidden="true">
                {laid.length ? format(laid.length) : ''}
              </span>
            </span>
            {!isOver && (
              <button
                type="button"
                className={`mt-end${isLit ? ' is-lit' : ''}${hinted === train ? ' is-hinted' : ''}`}
                data-train={train}
                data-early-tap="ignore"
                aria-disabled={!isLit}
                aria-label={endLabel(row, value)}
                onClick={isLit ? () => onPick(train) : undefined}
              >
                <span className={`mt-n${value}`} aria-hidden="true">
                  {format(value)}
                </span>
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
