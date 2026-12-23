import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import type { BoardView } from '../../lib/game/turn-game';
import type { Side } from '../../lib/game/turns';
import { edgeOf, latestTurn, lineCount, lineOf, scoreOf, sizes, type DotsGame } from './match';
import type { Orientation } from './rules';

type BoardProps = BoardView<DotsGame> & {
  label: string;
  movesLabel: string;
  lineLabels: Record<Orientation, string>;
};

const sides: readonly Side[] = [1, 2];

export function Board({
  game,
  canPlay,
  format,
  nameOf,
  onPlay,
  label,
  movesLabel,
  lineLabels,
}: BoardProps) {
  const { rule, moves, movers, board } = game;
  const tracks = sizes[rule] * 2 + 1;
  const latest = latestTurn(game);
  const drawnBy = new Map(moves.map((line, index) => [line, movers[index]]));

  /** A held Enter key would go on to press the button again. */
  function pressKey(event: KeyboardEvent) {
    if (event.key === 'Enter' && event.repeat) event.preventDefault();
  }

  function renderLine(line: number): ReactNode {
    const { orientation, row, col } = edgeOf(rule, line);
    const side = drawnBy.get(line);
    const classes = [
      'dots-edge',
      orientation,
      side && `drawn side-${side}`,
      latest.includes(line) && 'is-last',
    ];
    // A drawn or waiting line stays focusable by script, so keyboard players keep their place.
    return (
      <button
        key={line}
        type="button"
        data-line={line}
        className={classes.filter(Boolean).join(' ')}
        tabIndex={side ? -1 : 0}
        aria-disabled={Boolean(side) || !canPlay}
        aria-label={`${lineLabels[orientation]} ${format(row + 1)}, ${format(col + 1)}`}
        aria-pressed={Boolean(side)}
        onClick={() => canPlay && !side && onPlay(line)}
      >
        <span aria-hidden="true" />
      </button>
    );
  }

  function renderTrack(index: number): ReactNode {
    const row = Math.floor(index / tracks);
    const col = index % tracks;
    const boxRow = Math.floor(row / 2);
    const boxCol = Math.floor(col / 2);
    if (row % 2 === 0 && col % 2 === 0) {
      return <span key={`dot-${index}`} className="dots-dot" aria-hidden="true" />;
    }
    if (row % 2 === 0) {
      return renderLine(lineOf(rule, { orientation: 'horizontal', row: boxRow, col: boxCol }));
    }
    if (col % 2 === 0) {
      return renderLine(lineOf(rule, { orientation: 'vertical', row: boxRow, col: boxCol }));
    }
    const owner = board.boxes[boxRow][boxCol];
    return (
      <span key={`box-${index}`} className={`dots-box owner-${owner}`} aria-hidden="true">
        {owner >= 0 && format(owner + 1)}
      </span>
    );
  }

  return (
    <>
      <div className="dots-score">
        {sides.map((side) => (
          <span key={side} className={game.status === 'playing' && game.turn === side ? 'active' : ''}>
            {nameOf(side)} <strong>{format(scoreOf(game)[side - 1])}</strong>
          </span>
        ))}
      </div>
      <div className="dots-board-scroll" style={{ '--tracks': tracks } as CSSProperties}>
        <div className="dots-grid" role="group" aria-label={label} onKeyDown={pressKey}>
          {Array.from({ length: tracks * tracks }, (_, index) => renderTrack(index))}
        </div>
      </div>
      <p className="dots-moves">
        {movesLabel}: {format(moves.length)} / {format(lineCount(rule))}
      </p>
    </>
  );
}
