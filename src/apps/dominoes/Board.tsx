import type { Box, Half, Layout } from './layout';
import { tiles, type End } from './rules';

/** Where the pips of a number sit on a three by three grid, numbered row by row. */
const pipCells = [
  [],
  [4],
  [2, 6],
  [2, 4, 6],
  [0, 2, 6, 8],
  [0, 2, 4, 6, 8],
  [0, 2, 3, 5, 6, 8],
] as const;

/** The pips of one half, drawn two units square around its middle. */
export function Pips({ x, y, value, sideways }: Half & { sideways?: boolean }) {
  return (
    <>
      {pipCells[value].map((cell) => {
        const column = (cell % 3) - 1;
        const row = Math.floor(cell / 3) - 1;
        return (
          <circle
            key={cell}
            className="dom-pip"
            // Six pips stand in two rows when the tile lies flat.
            cx={x + (sideways ? -row : column) * 0.52}
            cy={y + (sideways ? column : row) * 0.52}
            r={0.2}
          />
        );
      })}
    </>
  );
}

const body = ({ x, y, w, h }: Box) => (
  <rect className="dom-body" x={x + 0.08} y={y + 0.08} width={w - 0.16} height={h - 0.16} rx={0.35} />
);

/** A tile lying flat, as held in a hand. */
export function Tile({ tile }: { tile: number }) {
  const [low, high] = tiles[tile];
  return (
    <svg className="dom-face" viewBox="0 0 4 2" aria-hidden="true" focusable="false">
      {body({ x: 0, y: 0, w: 4, h: 2 })}
      <line className="dom-seam" x1={2} y1={0.35} x2={2} y2={1.65} />
      <Pips x={1} y={1} value={low} sideways />
      <Pips x={3} y={1} value={high} sideways />
    </svg>
  );
}

type Props = {
  layout: Layout;
  label: string;
  /** The ends a chosen tile can go to, each lit and tappable. */
  lit: readonly End[];
  /** The one of them the hint points to. */
  hinted: End | null;
  /** The tile just laid. */
  last: number | null;
  /** Nothing more can be laid, so the ends are not marked. */
  isOver: boolean;
  onEnd: (end: End) => void;
};

const SHAPE = 6 / 5;
/** So that the first tiles are not drawn huge. */
const LEAST_WIDTH = 26;

export function Board({ layout, label, lit, hinted, last, isOver, onEnd }: Props) {
  const { laid, spots, bounds } = layout;
  const width = Math.max(LEAST_WIDTH, bounds.w + 2, (bounds.h + 2) * SHAPE);
  const height = width / SHAPE;
  const left = bounds.x + bounds.w / 2 - width / 2;
  const top = bounds.y + bounds.h / 2 - height / 2;
  return (
    <svg
      className="dom-table"
      viewBox={`${left} ${top} ${width} ${height}`}
      role="img"
      aria-label={label}
    >
      {laid.map(({ tile, box, halves }) => {
        const [near, far] = halves;
        // The seam lies across the line from one half to the other.
        const sideways = near.y === far.y;
        const middle = { x: (near.x + far.x) / 2, y: (near.y + far.y) / 2 };
        return (
          <g key={tile} className={tile === last ? 'dom-laid is-last' : 'dom-laid'}>
            {body(box)}
            <line
              className="dom-seam"
              x1={middle.x - (sideways ? 0 : 0.65)}
              y1={middle.y - (sideways ? 0.65 : 0)}
              x2={middle.x + (sideways ? 0 : 0.65)}
              y2={middle.y + (sideways ? 0.65 : 0)}
            />
            <Pips {...near} sideways={sideways} />
            <Pips {...far} sideways={sideways} />
          </g>
        );
      })}
      {(isOver ? [] : spots).map(({ end, value, box }) => {
        const isLit = lit.includes(end);
        return (
          <g
            key={end}
            data-end={end}
            className={`dom-spot${isLit ? ' is-lit' : ''}${hinted === end ? ' is-hinted' : ''}`}
            onClick={isLit ? () => onEnd(end) : undefined}
          >
            <rect x={box.x + 0.12} y={box.y + 0.12} width={1.76} height={1.76} rx={0.3} />
            <Pips x={box.x + 1} y={box.y + 1} value={value} />
          </g>
        );
      })}
    </svg>
  );
}
