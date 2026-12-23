import { useEffect, useRef, useState } from 'react';
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconCat,
  IconDoorExit,
  IconHexagon,
  IconRefresh,
  IconRoute,
  IconShare3,
  IconX,
} from '@tabler/icons-react';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { platform } from '../../lib/game/platform';
import { shareResultLines } from '../../lib/game/share';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { applyBlock, createGame, getBoardCells, isBoundaryCell } from './rules';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

function newSeed() {
  const values = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(values);
  else values[0] = Date.now() >>> 0;
  return values[0];
}

export default function App({
  lang,
  ui,
  next,
}: AppProps<Record<string, string>, Record<string, string>>) {
  const fullScreen = useGameFullscreen();
  useEarlyTaps();
  // The prerendered page cannot know the seed, so the walls appear once the game loads.
  const [game, setGame] = useState(() => ({ ...createGame(0), blocked: [] as number[] }));
  const [notice, setNotice] = useState('');
  const stateRef = useRef(game);
  const number = gameNumberFormatter(lang);
  const cells = getBoardCells(game.radius);
  const blocked = new Set(game.blocked);
  const rows = new Map<number, { index: number; q: number; r: number }[]>();
  cells.forEach((cell, index) => {
    const row = rows.get(cell.r) ?? [];
    row.push({ index, ...cell });
    rows.set(cell.r, row);
  });

  useEffect(() => {
    setGame(createGame(newSeed()));
    void platform.gameReady();
    return () => {
      void platform.gameplayStop();
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, []);

  useEffect(() => {
    stateRef.current = game;
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: stateRef.current.status,
        seed: stateRef.current.seed,
        radius: stateRef.current.radius,
        cells: getBoardCells(stateRef.current.radius),
        runner: stateRef.current.runner,
        blocked: stateRef.current.blocked,
        moves: stateRef.current.moves,
        fullScreen: fullScreen.active,
      });
    window.advanceTime = () => undefined;
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, [game, fullScreen.active]);

  function blockCell(index: number) {
    try {
      if (game.moves === 0) void platform.gameplayStart();
      const next = applyBlock(game, index);
      setGame(next);
      if (next.status !== 'playing') void platform.gameplayStop();
    } catch {
      // Disabled cells cannot be played; keep malformed input harmless.
    }
  }

  function newGame() {
    if (game.status === 'playing' && game.moves > 0) void platform.gameplayStop();
    setGame(createGame(newSeed(), game.radius));
    setNotice('');
  }

  const statusLabel =
    game.status === 'won' ? ui.trapped : game.status === 'lost' ? ui.escaped : ui.blockHint;

  async function shareResult() {
    const moves = `${ui.moves}: ${number.format(game.moves)}`;
    setNotice(await shareResultLines([ui.gameName, statusLabel, moves], ui));
  }

  return (
    <section
      ref={fullScreen.ref}
      className={`hex-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      <header className="hex-topbar">
        <span className="hex-mark" aria-hidden="true">
          <IconHexagon size={22} stroke={1.8} />
        </span>
        <span className="hex-game-name">{ui.gameName}</span>
        <button
          className="hex-fullscreen"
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
        </button>
      </header>

      <div className={`hex-status${game.status === 'playing' ? '' : ' is-finished'}`} role="status">
        <span className="hex-status-label">
          {game.status === 'playing' ? (
            <IconRoute size={17} aria-hidden="true" />
          ) : game.status === 'won' ? (
            <IconCat size={17} aria-hidden="true" />
          ) : (
            <IconDoorExit size={17} aria-hidden="true" />
          )}
          {statusLabel}
        </span>
        <span className="hex-move-count">
          {ui.moves} {number.format(game.moves)}
        </span>
      </div>

      <div className="hex-board" role="group" aria-label={ui.boardLabel} data-early-tap="ignore">
        {[...rows.entries()].map(([row, rowCells]) => (
          <div className="hex-row" key={row}>
            {rowCells.map(({ index, q, r }) => {
              const runner = index === game.runner;
              const isBlocked = blocked.has(index);
              const boundary = isBoundaryCell({ q, r }, game.radius);
              const label = runner
                ? `${ui.runner} ${number.format(index + 1)}`
                : isBlocked
                  ? `${ui.blocked} ${number.format(index + 1)}`
                  : `${ui.blockCell} ${number.format(index + 1)}`;
              return (
                <button
                  key={index}
                  type="button"
                  className={`hex-cell${boundary ? ' is-boundary' : ''}${runner ? ' is-runner' : ''}${isBlocked ? ' is-blocked' : ''}`}
                  data-cell-index={index}
                  aria-label={label}
                  aria-pressed={isBlocked}
                  disabled={game.status !== 'playing' || runner || isBlocked}
                  onClick={() => blockCell(index)}
                >
                  {runner ? (
                    <IconCat size={26} stroke={2} aria-hidden="true" />
                  ) : isBlocked ? (
                    <IconX size={19} stroke={2.2} aria-hidden="true" />
                  ) : null}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="hex-actions">
        <button className="hex-new-game" type="button" onClick={newGame}>
          <IconRefresh size={18} aria-hidden="true" />
          {ui.newGame}
        </button>
        {game.status !== 'playing' && (
          <button className="hex-share" type="button" onClick={() => void shareResult()}>
            <IconShare3 size={18} aria-hidden="true" />
            {ui.share}
          </button>
        )}
      </div>
      {notice && (
        <p className="hex-notice" role="status">
          {notice}
        </p>
      )}
      {game.status !== 'playing' && <NextGames label={ui.relatedGames} games={next} />}
    </section>
  );
}
