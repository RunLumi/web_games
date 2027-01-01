import { useMemo, type CSSProperties } from 'react';
import { jumpFrom, middleOf, placeOf, squaresOf, type Board as BoardData, type Jump } from './rules';

type Point = { x: number; y: number };
const round = (value: number) => Math.round(value * 1000) / 1000;
/** Letters are set 100 times as large and made smaller: browsers fail at fonts below one pixel. */
const small = (x: number, y: number) => `translate(${round(x)} ${round(y)}) scale(0.01)`;

function shapeOf(size: number, [from, to]: Jump) {
  const [a, b] = [middleOf(size, from), middleOf(size, to)];
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const way = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
  const at = (along: number, aside: number): Point => ({
    x: round(a.x + way.x * along - way.y * aside),
    y: round(a.y + way.y * along + way.x * aside),
  });
  return { length, at };
}

function Ladder({ size, jump }: { size: number; jump: Jump }) {
  const { length, at } = shapeOf(size, jump);
  const rungs = Math.max(2, Math.round(length / 0.42));
  const line = (from: Point, to: Point) => `M${from.x} ${from.y}L${to.x} ${to.y}`;
  const rails =
    line(at(-0.12, 0.17), at(length + 0.12, 0.17)) + line(at(-0.12, -0.17), at(length + 0.12, -0.17));
  const steps = Array.from({ length: rungs }, (_, index) => {
    const along = ((index + 0.5) * length) / rungs;
    return line(at(along, 0.17), at(along, -0.17));
  }).join('');
  return (
    <g className="climb-ladder">
      <path className="climb-halo" d={rails + steps} />
      <path className="climb-rung" d={steps} />
      <path className="climb-rail" d={rails} />
    </g>
  );
}

function Snake({ size, jump, look }: { size: number; jump: Jump; look: number }) {
  const { length, at } = shapeOf(size, jump);
  const bends = Math.max(2, Math.round(length / 1.15));
  const points = Array.from({ length: bends * 8 + 1 }, (_, index) => {
    const part = index / (bends * 8);
    // Straight at the head, and widest in the middle.
    const swing = 0.2 * Math.sin(part * bends * Math.PI) * Math.min(1, part * 4, (1 - part) * 4 + 0.3);
    return at(part * length, swing);
  });
  const path = 'M' + points.map(({ x, y }) => `${x} ${y}`).join('L');
  const [head, eyes, tongue] = [
    at(-0.02, 0),
    [at(-0.08, 0.09), at(-0.08, -0.09)],
    [at(-0.2, 0), at(-0.38, 0)],
  ];
  return (
    <g className={`climb-snake is-look-${look % 3}`}>
      <path className="climb-halo" d={path} />
      <path
        className="climb-tongue"
        d={`M${tongue[0].x} ${tongue[0].y}L${tongue[1].x} ${tongue[1].y}`}
      />
      <path className="climb-body" d={path} />
      <path className="climb-scales" d={path} />
      <circle className="climb-head" cx={head.x} cy={head.y} r={0.23} />
      {eyes.map((eye, index) => (
        <circle key={index} className="climb-eye" cx={eye.x} cy={eye.y} r={0.055} />
      ))}
    </g>
  );
}

/** Ladders below, snakes above them. Also drawn on paper. */
export function Jumps({ size, jumps }: Pick<BoardData, 'size' | 'jumps'>) {
  return (
    <>
      {jumps
        .filter(([from, to]) => to > from)
        .map((jump) => (
          <Ladder key={jump[0]} size={size} jump={jump} />
        ))}
      {jumps
        .filter(([from, to]) => to < from)
        .map((jump, look) => (
          <Snake key={jump[0]} size={size} jump={jump} look={look} />
        ))}
    </>
  );
}

/** Room below the board for the pieces that have not started. */
const TRAY = 0.95;

type BoardProps = {
  board: BoardData;
  /** The square of every piece. */
  places?: readonly number[];
  turn?: number;
  asked?: number | null;
  label: string;
  format: (value: number) => string;
};

export function Board({ board, places = [], turn, asked, label, format }: BoardProps) {
  const { size, jumps, notes } = board;
  const last = squaresOf(size);
  const ground = useMemo(() => {
    const questions = new Set(notes.map(({ square }) => square));
    return Array.from({ length: last }, (_, index) => {
      const square = index + 1;
      const { column, row } = placeOf(size, square);
      const jump = jumpFrom({ jumps }, square);
      const look = [
        'climb-square',
        (column + row) % 2 ? 'is-odd' : '',
        questions.has(square) ? 'is-question' : '',
        square === last ? 'is-last' : '',
        jump ? 'is-jump' : '',
      ];
      return (
        <g key={square} className={look.filter(Boolean).join(' ')}>
          <rect x={column} y={row} width={1} height={1} />
        </g>
      );
    });
  }, [size, jumps, notes, last]);
  // Above the ladders and snakes, so that none of them hides a number or a question mark.
  const signs = useMemo(
    () => (
      <>
        {Array.from({ length: last }, (_, index) => {
          const { column, row } = placeOf(size, index + 1);
          return (
            <text key={index} className="climb-number" transform={small(column + 0.07, row + 0.29)}>
              {format(index + 1)}
            </text>
          );
        })}
        {notes.map(({ square }) => {
          const { column, row } = placeOf(size, square);
          return (
            <text key={-square} className="climb-mark" transform={small(column + 0.78, row + 0.88)}>
              ?
            </text>
          );
        })}
      </>
    ),
    [size, last, notes, format],
  );
  const drawn = useMemo(() => <Jumps size={size} jumps={jumps} />, [size, jumps]);

  return (
    <div className="climb-stage">
      <svg
        className="climb-board"
        data-size={size}
        viewBox={`-0.06 -0.06 ${size + 0.12} ${size + (places.length ? TRAY : 0) + 0.12}`}
        style={{ '--wide': size, '--tall': size + (places.length ? TRAY : 0) } as CSSProperties}
        direction="ltr"
        role="img"
        aria-label={label}
      >
        {ground}
        {drawn}
        {signs}
        <rect className="climb-frame" x={0} y={0} width={size} height={size} />
        {places.map((square, seat) => {
          const same = places.flatMap((other, index) => (other === square ? [index] : []));
          const order = same.indexOf(seat);
          const isAlone = same.length === 1 || square === 0;
          const middle = square ? middleOf(size, square) : { x: 0.5 + seat * 0.86, y: size + 0.52 };
          const aside = isAlone
            ? { x: 0, y: 0.04 }
            : {
                x: ((order % 3) - (Math.min(same.length, 3) - 1) / 2) * 0.32,
                y: order > 2 ? 0.25 : -0.03,
              };
          return (
            <g
              key={seat}
              className={`climb-piece is-seat-${seat}${turn === seat ? ' is-turn' : ''}`}
              data-seat={seat}
              data-square={square}
              style={{
                transform: `translate(${round(middle.x + aside.x)}px, ${round(middle.y + aside.y)}px) scale(${isAlone ? 1 : 0.68})`,
              }}
            >
              <circle r={0.35} />
              <text transform={small(0, 0.15)}>{format(seat + 1)}</text>
            </g>
          );
        })}
        {asked && (
          <rect
            className="climb-asked"
            x={placeOf(size, asked).column + 0.04}
            y={placeOf(size, asked).row + 0.04}
            width={0.92}
            height={0.92}
          />
        )}
      </svg>
    </div>
  );
}
