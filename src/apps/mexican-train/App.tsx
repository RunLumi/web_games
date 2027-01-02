import { useEffect, useRef, useState } from 'react';
import {
  IconArrowBigRight,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconBulb,
  IconEyeOff,
  IconRefresh,
  IconShare3,
  IconSquarePlus,
  IconTargetArrow,
} from '@tabler/icons-react';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { PassAndPlay } from '../../lib/game/pass-and-play';
import { platform } from '../../lib/game/platform';
import { shareResultLines } from '../../lib/game/share';
import { recordResult } from '../../lib/game/turn-record';
import { levels, type Level } from '../../lib/game/turns';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { advise, chooseMove, longestChain, type Why } from './computer';
import { challengeFragment, readChallenge, type Challenge } from './link';
import {
  dealRound,
  DRAW,
  endValue,
  isPlay,
  legalMoves,
  lengths,
  lowest,
  PASS,
  pipsLeft,
  play,
  playMove,
  roundsIn,
  sets,
  tileOf,
  tiles,
  totalsOf,
  trainOf,
  viewOf,
  type Length,
  type Round,
  type SetSize,
} from './rules';
import {
  dealOf,
  emptySettings,
  GAME_KEY,
  modes,
  parseSettings,
  resume,
  STORAGE_KEY,
  type Saved,
  type Mode,
  type SetKey,
  type Settings,
} from './saves';
import { Scorepad } from './Scorepad';
import { HandTile, Trains, type Row } from './Table';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

type Tab = 'play' | 'sheet';
const SHEET_HASH = '#sheet';
/** Long enough to follow each move of the computers. */
const COMPUTER_MS = 700;
const others = [1, 2, 3] as const;

type Match = {
  mode: Mode;
  set: SetSize;
  length: Length;
  players: number;
  level: Level;
  seed: number;
  /** The pips each player was left with in each finished round. */
  scores: readonly (readonly number[])[];
  /** The moves of this round, so that it can be made again. */
  moves: readonly number[];
  round: Round;
  /** Who looks at the phone, or who takes it next. Always the first player against computers. */
  viewer: number;
  /** The tiles are hidden while the phone changes hands. */
  covered: boolean;
};

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

const placeAt = (mode: Mode, round: Round) => ({
  viewer: mode === 'onePhone' ? round.turn : 0,
  covered: mode === 'onePhone',
});

function readSettings(): Settings {
  try {
    return parseSettings(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return parseSettings(null);
  }
}

/** A saved game, with the phone covered if it is shared and the round is still on. */
const resumed = (old: Saved & { round: Round }): Match => ({
  ...old,
  viewer: old.mode === 'onePhone' ? old.round.turn : 0,
  covered: old.mode === 'onePhone' && !old.round.result,
});

function newMatch(
  mode: Mode,
  set: SetSize,
  length: Length,
  players: number,
  level: Level,
  seed: number,
): Match {
  const round = dealOf({ set, players, seed }, 0);
  return {
    mode,
    set,
    length,
    players,
    level,
    seed,
    scores: [],
    moves: [],
    round,
    ...placeAt(mode, round),
  };
}

export default function App({ lang, ui, next }: AppProps) {
  const [tab, setTab] = useState<Tab>('play');
  const [settings, setSettings] = useState<Settings>(emptySettings);
  // The page is built with a fixed deal; the player's own comes as soon as the game loads.
  const [match, setMatch] = useState<Match>(() => newMatch('computer', 12, 'short', 4, 'easy', 1));
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [hint, setHint] = useState<{ move: number; why: Why | null } | null>(null);
  const [refused, setRefused] = useState<{ tile: number; times: number } | null>(null);
  const [showChain, setShowChain] = useState(false);
  const [notice, setNotice] = useState('');
  const [isReady, setReady] = useState(false);
  const fullScreen = useGameFullscreen();
  const openedLink = useRef('');
  /** Set by the player's own actions, so that the page never takes the focus by itself. */
  const refocus = useRef(false);
  useEarlyTaps();

  const { mode, set, length, players, level, round, scores, viewer, covered } = match;
  const { result, turn, trains } = round;
  const format = gameNumberFormatter(lang).format;
  const digits = settings.showNumbers ? format : undefined;
  const rounds = challenge ? 1 : roundsIn(set, length);
  const leftNow = result ? pipsLeft(round) : null;
  const finished = leftNow ? [...scores, leftNow] : scores;
  const totals = totalsOf(finished, players);
  const isOver = result !== null && finished.length >= rounds;
  const leading = isOver ? lowest(totals) : [];
  const streak = settings.streaks[level];
  const isHumanTurn = !result && !covered && turn === viewer;
  const isComputerTurn = mode === 'computer' && !result && turn !== 0;
  const hand = round.hands[viewer];
  const moves = isHumanTurn ? legalMoves(round) : [];
  const playable = new Set(moves.filter(isPlay).map(tileOf));
  const trainsFor = (tile: number) =>
    moves.filter((move) => isPlay(move) && tileOf(move) === tile).map(trainOf);
  const lit = selected !== null && playable.has(selected) ? trainsFor(selected) : [];
  const hintTile = hint && isPlay(hint.move) && isHumanTurn ? tileOf(hint.move) : null;
  const hintTrain = hint && isPlay(hint.move) && isHumanTurn ? trainOf(hint.move) : null;
  const lastTile = round.last && isPlay(round.last.move) ? tileOf(round.last.move) : null;
  // A challenge can be opened again with its deal known, so it never counts for the streak.
  const isCounted = mode === 'computer' && !challenge;
  const chain = showChain && !covered && !result ? longestChain(hand, endValue(round, viewer)) : [];
  const ordered = chain.length ? [...chain, ...hand.filter((tile) => !chain.includes(tile))] : hand;
  const mexican = players;

  const nameOf = (seat: number) => {
    if (mode === 'onePhone') return `${ui.player} ${format(seat + 1)}`;
    if (seat === 0) return ui.you;
    return players > 2 ? `${ui.computer} ${format(seat)}` : ui.computer;
  };
  const trainName = (train: number) => (train === mexican ? ui.mexicanTrain : nameOf(train));
  const tileName = (tile: number) => `${format(tiles[tile][0])}-${format(tiles[tile][1])}`;
  const namesOf = (seats: readonly number[]) => seats.map(nameOf).join(', ');

  function store(key: string, value: unknown) {
    try {
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // The game then lasts only as long as this page.
    }
  }

  function save(changed: Settings) {
    setSettings(changed);
    store(STORAGE_KEY, changed);
  }

  /** Walking away from a game with a finished round counts as a loss. */
  const isCommitted = () => isCounted && !isOver && (scores.length > 0 || result !== null);

  function clearChoice() {
    setSelected(null);
    setHint(null);
    setRefused(null);
    setNotice('');
  }

  function leaveChallenge() {
    setChallenge(null);
    openedLink.current = '';
    // A reload should not bring the challenge back.
    if (readChallenge(window.location.hash)) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  function savedGame() {
    try {
      return resume(window.localStorage.getItem(GAME_KEY));
    } catch {
      return null;
    }
  }

  /** A new game. Changing a setting starts one too. */
  function start(changed: Partial<Settings> & { mode?: Mode; set?: SetSize } = {}) {
    // A dare is played beside the game that was in progress, which is still saved.
    const old = challenge ? savedGame() : null;
    if (old && !Object.keys(changed).length) {
      leaveChallenge();
      clearChoice();
      setSettings(readSettings());
      setMatch(resumed(old));
      return;
    }
    const { mode: changedMode = mode, set: changedSet, ...values } = changed;
    // The game that gives way: the saved one behind a dare, or else the one on the screen.
    const isLost = challenge
      ? old !== null && old.mode === 'computer' && (old.scores.length > 0 || old.round.result !== null)
      : isCommitted();
    const lostAt = old?.level ?? level;
    const base = isLost ? { ...settings, ...recordResult(settings, lostAt, 'lost') } : settings;
    const kept: Settings = {
      ...base,
      rule: String(changedSet ?? Number(settings.rule)) as SetKey,
      ...values,
    };
    save(kept);
    leaveChallenge();
    clearChoice();
    setMatch(
      newMatch(
        changedMode,
        Number(kept.rule) as SetSize,
        kept.length,
        kept.others + 1,
        kept.level,
        randomSeed(),
      ),
    );
  }

  function nextRound() {
    refocus.current = true;
    clearChoice();
    if (isOver) {
      start();
      return;
    }
    const done = [...scores, pipsLeft(round)];
    const dealt = dealOf(match, done.length);
    setMatch({ ...match, scores: done, moves: [], round: dealt, ...placeAt(mode, dealt) });
  }

  function apply(move: number) {
    const changed = play(round, move);
    const handsOver = mode === 'onePhone' && !changed.result && changed.turn !== viewer;
    // The button that was pressed is about to go, so the keyboard needs a new place.
    if (isHumanTurn) refocus.current = true;
    setMatch({
      ...match,
      round: changed,
      moves: [...match.moves, move],
      covered: handsOver,
      viewer: handsOver ? changed.turn : viewer,
    });
    setSelected(null);
    setHint(null);
    setRefused(null);
    if (!match.moves.length && !scores.length) void platform.gameplayStart();
    if (!changed.result) return;
    const done = [...scores, pipsLeft(changed)];
    if (done.length < rounds) return;
    void platform.gameplayStop();
    if (!isCounted) return;
    const best = lowest(totalsOf(done, players));
    const outcome = best.includes(0) ? (best.length === 1 ? 'won' : 'draw') : 'lost';
    save({ ...settings, ...recordResult(settings, level, outcome) });
  }

  function choose(tile: number) {
    if (!isHumanTurn) return;
    if (!playable.has(tile)) {
      setRefused((old) => ({ tile, times: (old?.times ?? 0) + 1 }));
      setSelected(null);
      return;
    }
    setRefused(null);
    if (hintTile !== tile) setHint(null);
    if (selected === tile) {
      setSelected(null);
      return;
    }
    const options = trainsFor(tile);
    if (options.length === 1) apply(playMove(tile, options[0]));
    else setSelected(tile);
  }

  function pickTrain(train: number) {
    if (selected !== null && lit.includes(train)) apply(playMove(selected, train));
  }

  function giveHint() {
    if (!isHumanTurn) return;
    const advice = advise(viewOf(round));
    if (!isPlay(advice.move)) return;
    setHint(advice);
    setRefused(null);
    setSelected(trainsFor(tileOf(advice.move)).length > 1 ? tileOf(advice.move) : null);
  }

  async function shareResult() {
    if (!result) return;
    const lines = [ui.gameName];
    let fragment = '';
    // A round the player went out of against computers is a dare: the same tiles, more to leave.
    if (mode === 'computer' && result.winner === 0) {
      const points = leftNow!.reduce((sum, pips) => sum + pips, 0);
      fragment = challengeFragment({
        set,
        players,
        engine: round.engine,
        starter: round.starter,
        level,
        seed: round.seed,
        points,
      });
      lines.push(`${ui.target}: ${format(points)}`);
    }
    if (isOver)
      lines.push(`${ui.gameWon} ${namesOf(leading)} · ${ui.total} ${format(totals[leading[0]])}`);
    else if (!fragment && result.winner !== null)
      lines.push(`${ui.roundWinner} ${nameOf(result.winner)}`);
    setNotice(await shareResultLines(lines, ui, fragment));
  }

  function showTab(changed: Tab) {
    setTab(changed);
    setNotice('');
    const { pathname, search } = window.location;
    const hash = changed === 'sheet' ? SHEET_HASH : openedLink.current;
    window.history.replaceState(null, '', pathname + search + hash);
  }

  useEffect(() => {
    void platform.gameReady();
    const openPage = () => {
      let saved: string | null = null;
      let game: string | null = null;
      try {
        saved = window.localStorage.getItem(STORAGE_KEY);
        game = window.localStorage.getItem(GAME_KEY);
      } catch {
        // Storage is optional.
      }
      const loaded = parseSettings(saved);
      const linked = readChallenge(window.location.hash);
      openedLink.current = linked ? window.location.hash : '';
      setTab(window.location.hash === SHEET_HASH ? 'sheet' : 'play');
      setChallenge(linked);
      setSelected(null);
      setHint(null);
      setRefused(null);
      setNotice('');
      if (linked) {
        // A new game after a dare keeps the dare's set, level and number of players.
        setSettings({
          ...loaded,
          rule: String(linked.set) as SetKey,
          level: linked.level,
          others: linked.players - 1,
        });
        const round = dealRound(linked.set, linked.players, linked.engine, linked.seed, linked.starter);
        setMatch({
          mode: 'computer',
          set: linked.set,
          length: 'short',
          players: linked.players,
          level: linked.level,
          seed: linked.seed,
          scores: [],
          moves: [],
          round,
          viewer: 0,
          covered: false,
        });
      } else {
        setSettings(loaded);
        const old = resume(game);
        setMatch(
          old
            ? resumed(old)
            : newMatch(
                'computer',
                Number(loaded.rule) as SetSize,
                loaded.length,
                loaded.others + 1,
                loaded.level,
                randomSeed(),
              ),
        );
      }
      setReady(true);
    };
    const openLink = () => {
      const { hash } = window.location;
      if (hash === SHEET_HASH) setTab('sheet');
      // Back past the skip link repeats the fragment and must not end the game being played.
      else if (hash !== openedLink.current && readChallenge(hash)) openPage();
    };
    openPage();
    window.addEventListener('hashchange', openLink);
    return () => {
      window.removeEventListener('hashchange', openLink);
      void platform.gameplayStop();
    };
  }, []);

  // The game in progress is kept, so that a closed page opens where it was left.
  useEffect(() => {
    if (!isReady || challenge) return;
    const { mode, set, length, players, level, seed, scores, moves } = match;
    store(GAME_KEY, isOver ? null : { mode, set, length, players, level, seed, scores, moves });
  }, [isReady, match, challenge, isOver]);

  // Tiles must not stay on the screen of a shared phone that was put away.
  useEffect(() => {
    if (mode !== 'onePhone' || covered || result) return;
    const hide = () => {
      if (document.visibilityState === 'visible') return;
      setSelected(null);
      setHint(null);
      setMatch((now) => ({ ...now, covered: true, viewer: now.round.turn }));
    };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [mode, covered, result]);

  const applyLatest = useRef(apply);
  useEffect(() => {
    applyLatest.current = apply;
  });
  useEffect(() => {
    // The computers wait while the score sheet is open.
    if (!isComputerTurn || !isReady || tab !== 'play') return;
    const timer = window.setTimeout(() => {
      // The computer is given only what its own seat can see.
      applyLatest.current(chooseMove(viewOf(round), level, round.seed));
    }, COMPUTER_MS);
    return () => window.clearTimeout(timer);
  }, [isComputerTurn, isReady, tab, round, level]);

  useEffect(() => {
    if (!refocus.current || !(result || covered || isHumanTurn)) return;
    refocus.current = false;
    const { activeElement } = document;
    if (activeElement && activeElement !== document.body) return;
    const target = '.pass-handoff button, .mt-held.is-playable, .mt-actions .mt-main';
    fullScreen.ref.current?.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
  });

  useEffect(() => {
    // Only what the person holding the phone can see.
    window.render_game_to_text = () =>
      JSON.stringify({
        tab,
        mode: result ? (isOver ? 'gameover' : 'over') : covered ? 'pass' : 'play',
        opponent: mode,
        level,
        set,
        length,
        players,
        round: scores.length,
        engine: round.engine,
        turn,
        viewer,
        trains: trains.map((train) => ({
          open: train.isOpen,
          tiles: train.tiles.map(({ a, b }) => `${a}-${b}`),
        })),
        double: round.double,
        hand: covered ? undefined : hand.map((tile) => tiles[tile].join('-')),
        playable: covered ? undefined : [...playable].map((tile) => tiles[tile].join('-')),
        counts: round.hands.map((held) => held.length),
        boneyard: round.boneyard.length,
        totals,
        result,
        toBeat: challenge?.points ?? null,
        streak,
        fullScreen: fullScreen.active,
      });
    window.advanceTime = () => undefined;
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  });

  const actionText = () => {
    const { last } = round;
    if (!last) return '';
    const who = nameOf(last.seat);
    if (last.move === DRAW) return `${who}: ${ui.drew}`;
    if (last.move === PASS) return `${who}: ${ui.passed}`;
    return `${who}: ${tileName(tileOf(last.move))} · ${trainName(trainOf(last.move))}`;
  };

  const statusText = () => {
    if (result) {
      if (isOver) return `${ui.gameWon} ${namesOf(leading)}`;
      return result.winner === null ? ui.blocked : `${ui.roundWinner} ${nameOf(result.winner)}`;
    }
    if (covered) return nameOf(viewer);
    if (!isHumanTurn) return `${ui.turn}: ${nameOf(turn)}`;
    if (refused) return ui.noFit;
    if (hint && isPlay(hint.move)) {
      const where = `${ui.hint}: ${tileName(tileOf(hint.move))}, ${trainName(trainOf(hint.move))}`;
      const why = hint.why;
      return why ? `${where}: ${ui[`why${why[0].toUpperCase()}${why.slice(1)}`]}` : where;
    }
    if (moves[0] === DRAW)
      return round.double !== null ? `${ui.coverDouble}. ${ui.noMatch}` : ui.noMatch;
    if (moves[0] === PASS) return ui.mustPass;
    if (lit.length > 1) return ui.pickTrain;
    if (round.double !== null) return ui.coverDouble;
    return ui.matchHint;
  };

  // The Mexican train first, then the others, and one's own train nearest the hand.
  const seats = [...Array(players).keys()].map((step) => (viewer + 1 + step) % players);
  const rows: Row[] = [mexican, ...seats].map((train) => ({
    train,
    name: trainName(train),
    owner:
      train === mexican
        ? undefined
        : {
            score: format(totals[train]),
            count: format(round.hands[train].length),
            isTurn: !result && turn === train,
          },
    label: [
      `${trainName(train)}: ${trains[train].tiles.map(({ a, b }) => `${format(a)}-${format(b)}`).join(', ')}`,
      `${ui.end} ${format(endValue(round, train))}`,
      train !== mexican && trains[train].isOpen && ui.open,
    ]
      .filter(Boolean)
      .join('. '),
  }));

  const fullScreenButton = (
    <button
      className="mt-button mt-icon"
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
    <button className="mt-button" type="button" data-early-tap="ignore" onClick={() => start()}>
      <IconRefresh size={20} aria-hidden="true" />
      {ui.newGame}
    </button>
  );

  const choice = <T extends string | number>(
    legend: string,
    options: readonly T[],
    current: T,
    label: (option: T) => string,
    pick: (option: T) => void,
  ) => (
    <fieldset className="mt-choice" data-early-tap="ignore">
      <legend className="sr-only">{legend}</legend>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={current === option}
          onClick={() => current !== option && pick(option)}
        >
          {label(option)}
        </button>
      ))}
    </fieldset>
  );

  return (
    <section
      ref={fullScreen.ref}
      className={`mt-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.gameName}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && selected !== null) setSelected(null);
      }}
    >
      {choice(
        ui.gameName,
        ['play', 'sheet'] as const,
        tab,
        (id) => ui[`${id}Tab`],
        (id) => showTab(id),
      )}

      {tab === 'sheet' ? (
        <>
          <Scorepad lang={lang} ui={ui} format={format} />
          <div className="mt-actions">{fullScreenButton}</div>
        </>
      ) : (
        <>
          <p className="mt-head">
            <span>
              {ui.round} <strong>{format(Math.min(scores.length + 1, rounds))}</strong>
              <bdi dir="ltr">/{format(rounds)}</bdi>
            </span>
            <span>
              {ui.station}{' '}
              <strong>
                <bdi dir="ltr">
                  {format(round.engine)}-{format(round.engine)}
                </bdi>
              </strong>
            </span>
            <span>
              {ui.boneyard} <strong>{format(round.boneyard.length)}</strong>
            </span>
          </p>

          {challenge !== null && challenge.points > 0 && (
            <p className="mt-dare">
              <IconTargetArrow size={20} aria-hidden="true" />
              <span>
                {ui.target}: <strong>{format(challenge.points)}</strong>
              </span>
            </p>
          )}

          <Trains
            table={round}
            rows={rows}
            label={ui.boardLabel}
            openText={ui.open}
            tilesText={ui.tiles}
            scoreText={ui.score}
            lit={lit}
            hinted={hintTrain}
            last={lastTile}
            isOver={result !== null}
            asNumber={settings.showNumbers}
            format={format}
            endLabel={(row, value) => `${row.name}, ${ui.end} ${format(value)}`}
            onPick={pickTrain}
          />

          <p className="mt-status" role="status">
            <span>{statusText()}</span>
            <span className="mt-last">{actionText()}</span>
          </p>

          {covered && !result && (
            <PassAndPlay
              className="mt-pass"
              mode="handoff"
              playerLabel={`${ui.passTo} ${nameOf(viewer)}`}
              handoffIcon={<IconEyeOff size={36} aria-hidden="true" />}
              revealLabel={ui.showTiles}
              hideLabel={ui.hideAndPass}
              onReveal={() => {
                refocus.current = true;
                setMatch({ ...match, covered: false });
              }}
              onHide={() => undefined}
            >
              {null}
            </PassAndPlay>
          )}

          {!covered && !result && (
            <div className="mt-hand" role="group" aria-label={ui.yourTiles} data-early-tap="ignore">
              {ordered.map((tile) => {
                const canPlay = playable.has(tile);
                const isRefused = refused?.tile === tile;
                const isHinted = hintTile === tile;
                const place = chain.indexOf(tile) + 1;
                return (
                  <button
                    key={tile}
                    type="button"
                    className={[
                      'mt-held',
                      canPlay && 'is-playable',
                      selected === tile && 'is-selected',
                      isHinted && 'is-hinted',
                      // Two names for one shake, so that it starts again each time.
                      isRefused && `is-refused-${refused.times % 2}`,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-label={[
                      tileName(tile),
                      canPlay && ui.canPlay,
                      place > 0 && `${ui.sortTrain} ${format(place)}`,
                      isHinted && ui.hint,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                    aria-pressed={selected === tile}
                    onClick={() => choose(tile)}
                  >
                    <HandTile tile={tile} digits={digits} />
                    {place > 0 && (
                      <span className="mt-place" aria-hidden="true">
                        {format(place)}
                      </span>
                    )}
                    {isHinted && <IconBulb className="mt-bulb" size={16} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          )}

          {result && (
            <div className="mt-result">
              {challenge !== null && challenge.points > 0 && (
                <p className="mt-verdict">
                  {result.winner === 0 &&
                  leftNow!.reduce((sum, pips) => sum + pips, 0) > challenge.points
                    ? ui.beaten
                    : ui.notBeaten}
                </p>
              )}
              <ul className="mt-hands">
                {round.hands.map((held, seat) => (
                  <li key={seat} className={leading.includes(seat) ? 'is-leading' : undefined}>
                    <span className="mt-name">{nameOf(seat)}</span>
                    <span className="mt-left">
                      {held.map((tile) => (
                        <span key={tile} className="mt-mini" role="img" aria-label={tileName(tile)}>
                          <HandTile tile={tile} digits={digits} />
                        </span>
                      ))}
                    </span>
                    <span className="mt-pips">
                      {ui.pipsLeft}: <strong>{format(leftNow![seat])}</strong>
                    </span>
                    <span className="mt-pips">
                      {ui.total}: <strong>{format(totals[seat])}</strong>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-caption">{ui.lowestWins}</p>
            </div>
          )}

          <div className="mt-actions">
            {result ? (
              <>
                <button className="mt-button mt-main" type="button" onClick={nextRound}>
                  <IconArrowBigRight size={20} className="rtl-flip" aria-hidden="true" />
                  {isOver ? ui.newGame : ui.nextRound}
                </button>
                <button className="mt-button" type="button" onClick={() => void shareResult()}>
                  <IconShare3 size={20} aria-hidden="true" />
                  {ui.share}
                </button>
                {!isOver && newGameButton}
              </>
            ) : (
              <>
                {moves[0] === DRAW && (
                  <button className="mt-button mt-main" type="button" onClick={() => apply(DRAW)}>
                    <IconSquarePlus size={20} aria-hidden="true" />
                    {ui.drawTile}
                  </button>
                )}
                {moves[0] === PASS && (
                  <button className="mt-button mt-main" type="button" onClick={() => apply(PASS)}>
                    <IconArrowBigRight size={20} className="rtl-flip" aria-hidden="true" />
                    {ui.pass}
                  </button>
                )}
                {!covered && (
                  <>
                    <button
                      className="mt-button"
                      type="button"
                      data-early-tap="ignore"
                      aria-disabled={!playable.size}
                      onClick={giveHint}
                    >
                      <IconBulb size={20} aria-hidden="true" />
                      {ui.hint}
                    </button>
                    <button
                      className="mt-button mt-toggle"
                      type="button"
                      data-early-tap="ignore"
                      aria-pressed={showChain}
                      onClick={() => setShowChain(!showChain)}
                    >
                      {ui.sortTrain}
                    </button>
                  </>
                )}
                {newGameButton}
              </>
            )}
            {fullScreenButton}
          </div>
          {notice && (
            <p className="mt-notice" role="status">
              {notice}
            </p>
          )}
          {isOver && <NextGames label={ui.relatedGames} games={next} />}

          {choice(
            ui.opponent,
            modes,
            mode,
            (id) => ui[id],
            (id) => start({ mode: id }),
          )}
          <p className="mt-caption" aria-hidden="true">
            {mode === 'computer' ? ui.computers : ui.players}
          </p>
          {choice(
            mode === 'computer' ? ui.computers : ui.players,
            others,
            (players - 1) as 1,
            (count) => format(mode === 'computer' ? count : count + 1),
            (count) => start({ others: count }),
          )}
          {mode === 'computer' &&
            choice(
              ui.level,
              levels,
              level,
              (id: Level) => ui[id],
              (id) => start({ level: id }),
            )}
          {choice(
            ui.tileSet,
            sets,
            set,
            (size) => ui[`double${size}`],
            (size) => start({ set: size }),
          )}
          {choice(
            ui.length,
            lengths,
            length,
            (id) => ui[`${id}Game`],
            (id) => start({ length: id }),
          )}
          <button
            className="mt-button mt-toggle"
            type="button"
            data-early-tap="ignore"
            aria-pressed={settings.showNumbers}
            onClick={() => save({ ...settings, showNumbers: !settings.showNumbers })}
          >
            {ui.numbers}
          </button>
          {isCounted && (
            <p className="mt-streak">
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
    </section>
  );
}
