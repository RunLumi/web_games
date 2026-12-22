import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconArrowsMaximize, IconArrowsMinimize, IconRefresh, IconShare3 } from '@tabler/icons-react';
import { platform } from '../../lib/game/platform';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { applyMove, createGame, type Edge, type Player } from './rules';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

export default function App({ lang, ui }: AppProps<Record<string, string>, Record<string, string>>) {
  const [game, setGame] = useState(() => createGame(3, 3));
  const [notice, setNotice] = useState('');
  const fullScreen = useGameFullscreen();
  const stateRef = useRef(game);
  const number = gameNumberFormatter(lang);
  const playerName = (player: Player) => `${ui.player} ${number.format(player + 1)}`;

  useEffect(() => {
    void platform.gameReady();
    return () => {
      void platform.gameplayStop();
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, []);

  useEffect(() => {
    stateRef.current = game;
    window.render_game_to_text = () => {
      const current = stateRef.current;
      return JSON.stringify({
        coordinateSystem:
          'row and column start at 1; row 1 is at the top; columns increase left to right',
        mode: current.status,
        board: { rows: current.rows, cols: current.cols },
        turn: current.turn + 1,
        scores: current.scores,
        moves: current.moves,
        fullScreen: fullScreen.active,
        horizontal: current.horizontal,
        vertical: current.vertical,
        boxes: current.boxes,
      });
    };
    window.advanceTime = () => undefined;
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, [game, fullScreen.active]);

  function draw(edge: Edge) {
    try {
      if (game.moves === 0) void platform.gameplayStart();
      const result = applyMove(game, edge);
      setGame(result.state);
      setNotice('');
      if (result.state.status === 'finished') void platform.gameplayStop();
    } catch {
      // A disabled edge cannot be played, but keep malformed input harmless.
    }
  }

  function newGame() {
    if (game.status === 'finished') void platform.gameplayStart();
    setGame(createGame(3, 3));
    setNotice('');
  }

  async function shareResult() {
    const message =
      game.status === 'finished'
        ? `${ui.resultTitle}: ${playerName(0)} ${game.scores[0]}–${game.scores[1]} ${playerName(1)}`
        : `${ui.resultTitle}: ${game.scores[0]}–${game.scores[1]}`;
    try {
      if (navigator.share) {
        await navigator.share({ text: message });
        setNotice(ui.resultShared);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(message);
        setNotice(ui.resultShared);
      } else {
        setNotice(ui.shareUnavailable);
      }
    } catch {
      setNotice(ui.shareUnavailable);
    }
  }

  const currentPlayer = playerName(game.turn);
  const winner = game.scores[0] === game.scores[1] ? null : game.scores[0] > game.scores[1] ? 0 : 1;
  const totalEdges = game.rows * (game.cols + 1) + game.cols * (game.rows + 1);
  const cells: ReactNode[] = [];

  for (let row = 0; row <= game.rows * 2; row++) {
    for (let col = 0; col <= game.cols * 2; col++) {
      if (row % 2 === 0 && col % 2 === 0) {
        cells.push(<span key={`dot-${row}-${col}`} className="dots-dot" aria-hidden="true" />);
      } else if (row % 2 === 0) {
        const edge: Edge = { orientation: 'horizontal', row: row / 2, col: (col - 1) / 2 };
        const drawn = game.horizontal[edge.row][edge.col];
        cells.push(
          <button
            key={`h-${edge.row}-${edge.col}`}
            type="button"
            className={`dots-edge horizontal${drawn ? ' drawn' : ''}`}
            disabled={drawn || game.status === 'finished'}
            aria-label={`${ui.drawHorizontal} ${number.format(edge.row + 1)}, ${number.format(edge.col + 1)}`}
            aria-pressed={drawn}
            onClick={() => draw(edge)}
          >
            <span aria-hidden="true" />
          </button>,
        );
      } else if (col % 2 === 0) {
        const edge: Edge = { orientation: 'vertical', row: (row - 1) / 2, col: col / 2 };
        const drawn = game.vertical[edge.row][edge.col];
        cells.push(
          <button
            key={`v-${edge.row}-${edge.col}`}
            type="button"
            className={`dots-edge vertical${drawn ? ' drawn' : ''}`}
            disabled={drawn || game.status === 'finished'}
            aria-label={`${ui.drawVertical} ${number.format(edge.row + 1)}, ${number.format(edge.col + 1)}`}
            aria-pressed={drawn}
            onClick={() => draw(edge)}
          >
            <span aria-hidden="true" />
          </button>,
        );
      } else {
        const boxRow = (row - 1) / 2;
        const boxCol = (col - 1) / 2;
        const owner = game.boxes[boxRow][boxCol];
        cells.push(
          <span key={`box-${boxRow}-${boxCol}`} className={`dots-box owner-${owner}`} aria-hidden="true">
            {owner >= 0 ? number.format(owner + 1) : ''}
          </span>,
        );
      }
    }
  }

  return (
    <section
      ref={fullScreen.ref}
      className={`dots-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      <div className="dots-score" aria-live="polite">
        <span className={game.turn === 0 && game.status === 'playing' ? 'active' : ''}>
          {playerName(0)} <strong>{number.format(game.scores[0])}</strong>
        </span>
        <span className={game.turn === 1 && game.status === 'playing' ? 'active' : ''}>
          {playerName(1)} <strong>{number.format(game.scores[1])}</strong>
        </span>
      </div>
      <p className="dots-status" role="status">
        {game.status === 'finished'
          ? winner === null
            ? ui.draw
            : `${ui.winner} ${playerName(winner)}`
          : `${ui.turn}: ${currentPlayer}`}
      </p>
      <div className="dots-grid" role="group" aria-label={ui.boardLabel}>
        {cells}
      </div>
      <p className="dots-moves">
        {ui.moves}: {number.format(game.moves)} / {number.format(totalEdges)}
      </p>
      <div className="dots-actions">
        <button className="btn primary" type="button" onClick={newGame}>
          <IconRefresh size={18} aria-hidden="true" />
          {ui.newGame}
        </button>
        <button className="btn secondary" type="button" onClick={shareResult}>
          <IconShare3 size={18} aria-hidden="true" />
          {ui.share}
        </button>
        <button
          className="dots-fullscreen"
          type="button"
          data-fullscreen-toggle
          aria-label={ui.fullscreen}
          title={ui.fullscreen}
          aria-pressed={fullScreen.active}
          onClick={() => void fullScreen.toggle()}
        >
          {fullScreen.active ? (
            <IconArrowsMinimize size={20} aria-hidden="true" />
          ) : (
            <IconArrowsMaximize size={20} aria-hidden="true" />
          )}
          <span className="sr-only">{ui.fullscreen}</span>
        </button>
      </div>
      {notice && (
        <p className="dots-notice" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
