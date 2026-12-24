import { useEffect, useRef, useState } from 'react';
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconArrowsShuffle,
  IconCrosshair,
  IconEyeOff,
  IconPlayerPlay,
  IconRefresh,
  IconShare3,
  IconTargetArrow,
} from '@tabler/icons-react';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { PassAndPlay } from '../../lib/game/pass-and-play';
import { platform } from '../../lib/game/platform';
import { shareResultLines } from '../../lib/game/share';
import { emptyRecord, parseRecord, recordResult, type TurnRecord } from '../../lib/game/turn-record';
import { levels, otherSide, type Level, type Side } from '../../lib/game/turns';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { chooseShot } from './computer';
import { FleetList } from './FleetList';
import { challengeFragment, readChallenge, type Challenge } from './link';
import { Placement } from './Placement';
import {
  createGame,
  fire,
  isSunk,
  lastShot,
  randomFleet,
  rules,
  ruleSets,
  seaView,
  type Fleet,
  type GameState,
  type Rule,
} from './rules';
import { Sea, squareName } from './Sea';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

const modes = ['computer', 'onePhone'] as const;
type Mode = (typeof modes)[number];
type Screen = 'place' | 'pass' | 'battle';

type Match = {
  mode: Mode;
  rule: Rule;
  screen: Screen;
  /** Who looks at the phone, or who takes it next. Always the first side against the computer. */
  viewer: Side;
  /** The ships being placed now. */
  draft: Fleet;
  /** The first player's ships, while the second one still places theirs. */
  firstFleet: Fleet | null;
  starts: Side;
  /** The computer's fleet comes from this seed. */
  seed: number;
  game: GameState | null;
  /** Who fired last. */
  shooter: Side | null;
};

const STORAGE_KEY = 'lumi.webgames.sea-battle.v1';
/** From here on, walking away from the computer counts as a loss. */
const SHOTS_THAT_COMMIT = 5;
/** Long enough to follow each shot of the computer. */
const COMPUTER_SHOT_MS = 700;
const ruleLabels: Record<Rule, string> = {
  classic: 'five',
  again: 'ten',
  salvo: 'salvo',
  small: 'small',
};
/** Where people learn the game with ten ships that never touch. */
const tenShipLanguages = new Set('ru uk be kk uz az hy ka mn pl lt lv et bg mk sr-latn'.split(' '));

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

function newMatch(mode: Mode, rule: Rule, starts: Side, seeds: readonly [number, number]): Match {
  return {
    mode,
    rule,
    screen: 'place',
    viewer: 1,
    draft: randomFleet(rule, seeds[0]),
    firstFleet: null,
    starts,
    seed: seeds[1],
    game: null,
    shooter: null,
  };
}

export default function App({ lang, ui, next }: AppProps) {
  const defaultRule: Rule = tenShipLanguages.has(lang) ? 'again' : 'classic';
  const [record, setRecord] = useState<TurnRecord<Rule>>(() => emptyRecord(defaultRule));
  // The page is built with fixed ships; the player's own come as soon as the game loads.
  const [match, setMatch] = useState<Match>(() => newMatch('computer', defaultRule, 1, [1, 2]));
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [notice, setNotice] = useState('');
  const fullScreen = useGameFullscreen();
  const finished = useRef<GameState | null>(null);
  const openedLink = useRef('');
  useEarlyTaps();

  const { mode, rule, screen, viewer, draft, game, shooter } = match;
  const { level } = record;
  const streak = record.streaks[level];
  const format = gameNumberFormatter(lang).format;
  const winner = game?.winner ?? null;
  const isBattle = screen === 'battle' && game !== null;
  const canFire = isBattle && !winner && game.turn === viewer;
  const isComputerTurn = mode === 'computer' && isBattle && !winner && game.turn === 2;
  const mustPass = mode === 'onePhone' && isBattle && !winner && game.turn !== viewer;
  const myShots = game?.shots[viewer - 1].length ?? 0;

  function store(changed: TurnRecord<Rule>) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(changed));
    } catch {
      // The streak then lasts only as long as this page.
    }
  }

  function saveRecord(changed: TurnRecord<Rule>) {
    setRecord(changed);
    store(changed);
  }

  // A challenge can be opened again with its fleet known, so it never counts for the streak.
  const isCounted = mode === 'computer' && !challenge;
  const isCommitted = (changed: GameState | null) =>
    isCounted && changed !== null && !changed.winner && changed.shots[0].length >= SHOTS_THAT_COMMIT;

  function leaveChallenge() {
    setChallenge(null);
    openedLink.current = '';
    // A reload should not bring the challenge back.
    if (readChallenge(window.location.hash)) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  function start(changedMode: Mode, changedRule: Rule, starts: Side = 1) {
    leaveChallenge();
    setMatch(newMatch(changedMode, changedRule, starts, [randomSeed(), randomSeed()]));
    setNotice('');
  }

  useEffect(() => {
    void platform.gameReady();
    let saved: string | null = null;
    const openPage = () => {
      try {
        saved = window.localStorage.getItem(STORAGE_KEY);
      } catch {
        // Storage is optional.
      }
      const loaded = parseRecord(saved, rules, defaultRule);
      setRecord(loaded);
      const linked = readChallenge(window.location.hash);
      setChallenge(linked);
      openedLink.current = linked ? window.location.hash : '';
      setNotice('');
      setMatch(
        newMatch('computer', linked?.rule ?? loaded.rule, 1, [
          randomSeed(),
          linked?.seed ?? randomSeed(),
        ]),
      );
    };
    const openLink = () => {
      const { hash } = window.location;
      // Back past the skip link repeats the fragment and must not end the game being played.
      if (hash !== openedLink.current && readChallenge(hash)) openPage();
    };
    openPage();
    window.addEventListener('hashchange', openLink);
    return () => {
      window.removeEventListener('hashchange', openLink);
      void platform.gameplayStop();
    };
  }, [defaultRule]);

  // Ships must not stay on the screen of a shared phone that was put away.
  useEffect(() => {
    if (mode !== 'onePhone' || screen === 'pass' || winner) return;
    const hide = () => {
      if (document.visibilityState === 'visible') return;
      // After the last shot of a turn the phone already belongs to the other player.
      setMatch((now) => ({ ...now, screen: 'pass', viewer: now.game?.turn ?? now.viewer }));
    };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [mode, screen, winner]);

  function shoot(cell: number) {
    if (!game || winner) return;
    const changed = fire(game, cell);
    setMatch({ ...match, game: changed, shooter: game.turn });
    if (changed.winner) void platform.gameplayStop();
    if (!isCounted) return;
    if (!changed.winner) {
      // A committed game is stored as lost until it ends, so closing the page also leaves it.
      store(isCommitted(changed) ? recordResult(record, level, 'lost') : record);
      return;
    }
    if (finished.current === changed) return;
    finished.current = changed;
    saveRecord(recordResult(record, level, changed.winner === 1 ? 'won' : 'lost'));
  }

  const shootLatest = useRef(shoot);
  useEffect(() => {
    shootLatest.current = shoot;
  });
  useEffect(() => {
    if (!isComputerTurn || !game) return;
    const timer = window.setTimeout(() => {
      // The computer is given only what it has seen of the player's sea.
      shootLatest.current(chooseShot(seaView(game, 2), level, match.seed));
    }, COMPUTER_SHOT_MS);
    return () => window.clearTimeout(timer);
  }, [isComputerTurn, game, level, match.seed]);

  // The button that changed the screen is gone; without this the keyboard starts at the top again.
  const shownScreen = useRef(screen);
  useEffect(() => {
    if (shownScreen.current === screen) return;
    shownScreen.current = screen;
    const { activeElement } = document;
    if (activeElement && activeElement !== document.body) return;
    const target = {
      pass: '.pass-handoff button',
      place: '[data-ship]',
      battle: '[data-cell][tabindex="0"]',
    };
    fullScreen.ref.current?.querySelector<HTMLElement>(target[screen])?.focus({ preventScroll: true });
  }, [screen, fullScreen.ref]);

  function confirmShips() {
    if (mode === 'computer') {
      void platform.gameplayStart();
      setMatch({
        ...match,
        screen: 'battle',
        game: createGame(rule, [draft, randomFleet(rule, match.seed)], match.starts),
      });
    } else if (!match.firstFleet) {
      setMatch({
        ...match,
        screen: 'pass',
        viewer: 2,
        firstFleet: draft,
        draft: randomFleet(rule, randomSeed()),
      });
    } else {
      void platform.gameplayStart();
      setMatch({
        ...match,
        screen: 'pass',
        viewer: match.starts,
        game: createGame(rule, [match.firstFleet, draft], match.starts),
      });
    }
  }

  function newGame() {
    if (isCommitted(game)) saveRecord(recordResult(record, level, 'lost'));
    // The first shot changes sides, but only after a finished game.
    start(mode, rule, winner ? otherSide(match.starts) : match.starts);
  }

  async function shareResult() {
    if (!game || !winner) return;
    const shots = game.shots[winner - 1].length;
    const counted = `${ui.shots}: ${format(shots)}`;
    if (mode === 'onePhone') {
      setNotice(await shareResultLines([ui.gameName, `${ui.winner} ${nameOf(winner)}`, counted], ui));
      return;
    }
    const opponent = `${ui.computer} (${ui[level]})`;
    const lines =
      winner === 1
        ? [
            ui.gameName,
            `${opponent}: 1–0`,
            counted,
            ...(isCounted && streak.now > 1 ? [`${ui.streak}: ${format(streak.now)}`] : []),
          ]
        : [ui.gameName, `${opponent}: 0–1`];
    const fragment = winner === 1 ? challengeFragment({ rule, seed: match.seed, shots }) : '';
    setNotice(await shareResultLines(lines, ui, fragment));
  }

  function nameOf(side: Side) {
    if (mode === 'onePhone') return `${ui.player} ${format(side)}`;
    return side === 1 ? ui.you : ui.computer;
  }

  const mine = game && seaView(game, otherSide(viewer));
  const theirs = game && seaView(game, viewer);
  const lastFired = game && shooter ? lastShot(game, shooter) : null;

  useEffect(() => {
    // Only what the person holding the phone can see; nothing at all while it changes hands.
    const isHidden = screen === 'pass';
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: winner ? 'won' : screen,
        opponent: mode,
        level,
        rule,
        coordinateSystem: 'squares are numbered row by row from the top left',
        size: ruleSets[rule].size,
        viewer,
        turn: game?.turn ?? null,
        shotsLeft: game?.left ?? null,
        winner,
        ships: isHidden ? undefined : game ? game.fleets[viewer - 1] : draft,
        otherSea: isHidden ? undefined : theirs,
        mySea: isHidden ? undefined : mine?.marks,
        shots: game?.shots.map((shots) => shots.length) ?? [0, 0],
        toBeat: challenge?.shots ?? null,
        streak,
        fullScreen: fullScreen.active,
      });
    window.advanceTime = () => undefined;
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  });

  const statusText = winner
    ? `${ui.winner} ${nameOf(winner)}`
    : game
      ? `${ui.turn}: ${nameOf(game.turn)}`
      : mode === 'onePhone'
        ? nameOf(viewer)
        : ui.mySea;
  const shotText =
    lastFired && shooter
      ? `${nameOf(shooter)}: ${ui[lastFired.result]}${lastFired.length ? ` (${format(lastFired.length)})` : ''}`
      : ui.fireHint;
  const markNames = { miss: ui.miss, hit: ui.hit, sunk: ui.sunk };
  const showsSalvo = canFire && ruleSets[rule].shots === 'salvo';

  const fullScreenButton = (
    <button
      className="sea-button sea-icon"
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
  );
  const newGameButton = (
    <button
      className={`sea-button${winner ? ' sea-main' : ''}`}
      type="button"
      data-early-tap="ignore"
      onClick={newGame}
    >
      <IconRefresh size={20} aria-hidden="true" />
      {ui.newGame}
    </button>
  );
  const dare = challenge && (
    <p className="sea-dare">
      <IconTargetArrow size={20} aria-hidden="true" />
      <span>
        {ui.target}: <strong>{format(challenge.shots)}</strong>
      </span>
    </p>
  );

  return (
    <section
      ref={fullScreen.ref}
      className={`sea-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.gameName}
    >
      {screen === 'pass' && (
        <>
          <PassAndPlay
            className="sea-pass"
            mode="handoff"
            playerLabel={`${ui.passTo} ${nameOf(viewer)}`}
            handoffIcon={<IconEyeOff size={40} aria-hidden="true" />}
            revealLabel={ui.showSea}
            hideLabel={ui.hideAndPass}
            onReveal={() => setMatch({ ...match, screen: game ? 'battle' : 'place' })}
            onHide={() => undefined}
          >
            {null}
          </PassAndPlay>
          <div className="sea-actions">
            {newGameButton}
            {fullScreenButton}
          </div>
        </>
      )}

      {screen === 'place' && (
        <>
          {!match.firstFleet && (
            <fieldset className="sea-choice" data-early-tap="ignore">
              <legend className="sr-only">{ui.opponent}</legend>
              {modes.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={mode === id}
                  onClick={() => mode !== id && start(id, record.rule)}
                >
                  {ui[id]}
                </button>
              ))}
            </fieldset>
          )}
          <p className="sea-status" role="status">
            <span>{statusText}</span>
            <span className="sea-hint">{ui.placeHint}</span>
          </p>
          {dare}
          <Placement
            rule={rule}
            fleet={draft}
            label={ui.mySea}
            format={format}
            onChange={(changed) => setMatch({ ...match, draft: changed })}
          />
          <div className="sea-actions">
            <button className="sea-button sea-main" type="button" onClick={confirmShips}>
              <IconPlayerPlay size={20} className="rtl-flip" aria-hidden="true" />
              {ui.start}
            </button>
            <button
              className="sea-button"
              type="button"
              data-early-tap="ignore"
              onClick={() => setMatch({ ...match, draft: randomFleet(rule, randomSeed()) })}
            >
              <IconArrowsShuffle size={20} aria-hidden="true" />
              {ui.shuffle}
            </button>
            {fullScreenButton}
          </div>
          {mode === 'computer' && (
            <>
              <fieldset className="sea-choice" data-early-tap="ignore">
                <legend className="sr-only">{ui.level}</legend>
                {levels.map((id: Level) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={level === id}
                    onClick={() => level !== id && saveRecord({ ...record, level: id })}
                  >
                    {ui[id]}
                  </button>
                ))}
              </fieldset>
              {isCounted && (
                <p className="sea-streak">
                  <span>
                    {ui.streak}: <strong>{format(streak.now)}</strong>
                  </span>
                  <span>
                    {ui.best}: <strong>{format(streak.best)}</strong>
                  </span>
                </p>
              )}
            </>
          )}
          {!match.firstFleet && (
            <label className="sea-rule">
              <span>{ui.rules}</span>
              <select
                value={rule}
                onChange={(event) => {
                  const changed = event.target.value as Rule;
                  saveRecord({ ...record, rule: changed });
                  start(mode, changed, match.starts);
                }}
              >
                {rules.map((id) => (
                  <option key={id} value={id}>
                    {ui[ruleLabels[id]]}
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      )}

      {isBattle && mine && theirs && (
        <>
          <p className="sea-status" role="status">
            <span>
              {statusText}
              {showsSalvo && (
                <span
                  className="sea-left"
                  role="img"
                  aria-label={`${ui.shotsLeft}: ${format(game.left)}`}
                  title={ui.shotsLeft}
                >
                  <IconCrosshair size={20} aria-hidden="true" />
                  {format(game.left)}
                </span>
              )}
            </span>
            <span className={`sea-hint${lastFired ? ` is-${lastFired.result}` : ''}`}>{shotText}</span>
            {lastFired && (
              <span className="sr-only">{squareName(lastFired.cell, ruleSets[rule].size, format)}</span>
            )}
          </p>
          {dare}
          <div className="sea-seas">
            <div className="sea-theirs">
              <p className="sea-caption">
                <span>{mode === 'onePhone' ? nameOf(otherSide(viewer)) : ui.enemySea}</span>
                <FleetList rule={rule} afloat={theirs.afloat} label={ui.enemySea} format={format} />
              </p>
              <Sea
                view={theirs}
                label={ui.enemySea}
                ships={
                  winner
                    ? game.fleets[otherSide(viewer) - 1].filter(
                        (ship) => !isSunk(ship, game.shots[viewer - 1]),
                      )
                    : undefined
                }
                last={game.shots[viewer - 1].at(-1) ?? null}
                markNames={markNames}
                format={format}
                canFire={canFire}
                onFire={shoot}
              />
            </div>
            <div className="sea-mine">
              <Sea
                view={mine}
                label={ui.mySea}
                ships={game.fleets[viewer - 1]}
                last={game.shots[otherSide(viewer) - 1].at(-1) ?? null}
                markNames={markNames}
                format={format}
              />
              <p className="sea-caption">
                <span>{ui.mySea}</span>
                <FleetList rule={rule} afloat={mine.afloat} label={ui.mySea} format={format} />
                <span className="sea-count">
                  {ui.shots}: <strong>{format(myShots)}</strong>
                </span>
              </p>
            </div>
          </div>
          <div className="sea-actions">
            {mustPass && (
              <button
                className="sea-button sea-main"
                type="button"
                onClick={() => setMatch({ ...match, screen: 'pass', viewer: game.turn })}
              >
                <IconEyeOff size={20} aria-hidden="true" />
                {ui.hideAndPass}
              </button>
            )}
            {winner && (
              <button className="sea-button" type="button" onClick={() => void shareResult()}>
                <IconShare3 size={20} aria-hidden="true" />
                {ui.share}
              </button>
            )}
            {newGameButton}
            {fullScreenButton}
          </div>
          {notice && (
            <p className="sea-notice" role="status">
              {notice}
            </p>
          )}
          {winner && <NextGames label={ui.relatedGames} games={next} />}
        </>
      )}
    </section>
  );
}
