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
import { emptyRecord, parseRecord, recordResult, type TurnRecord } from '../../lib/game/turn-record';
import { levels, type Level } from '../../lib/game/turns';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { Board, Tile } from './Board';
import { chooseMove } from './computer';
import { layOut, sidesOf, type Side } from './layout';
import { challengeFragment, readChallenge, type Challenge } from './link';
import {
  dealRound,
  DRAW,
  endOf,
  endTotal,
  gameWinner,
  isPlay,
  legalMoves,
  openEnds,
  PASS,
  pipsIn,
  place,
  play,
  playPoints,
  rules,
  targets,
  tileOf,
  tiles,
  viewOf,
  type End,
  type Round,
  type Rule,
} from './rules';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

const modes = ['computer', 'onePhone'] as const;
type Mode = (typeof modes)[number];
const computerCounts = [1, 2, 3] as const;

type Settings = TurnRecord<Rule> & { computers: number };

type Match = {
  mode: Mode;
  round: Round;
  /** What each player had before this round. */
  scores: readonly number[];
  /** Who looks at the phone, or who takes it next. Always the first player against computers. */
  viewer: number;
  /** The tiles are hidden while the phone changes hands. */
  covered: boolean;
  /** Tiles the player at the phone has laid in this round against the computer. */
  laid: number;
};

const STORAGE_KEY = 'lumi.webgames.dominoes.v1';
/** From here on, walking away from the computer counts as a loss. */
const PLAYS_THAT_COMMIT = 3;
/** Long enough to follow each move of the computers. */
const COMPUTER_MS = 800;

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

function newMatch(
  mode: Mode,
  rule: Rule,
  players: number,
  seed: number,
  starter = 0,
  scores: readonly number[] = Array(players).fill(0),
): Match {
  return {
    mode,
    round: dealRound(rule, players, seed, starter),
    scores,
    viewer: mode === 'onePhone' ? starter : 0,
    covered: mode === 'onePhone',
    laid: 0,
  };
}

const emptySettings = (): Settings => ({ ...emptyRecord<Rule>('draw'), computers: 1 });

function parseSettings(saved: string | null): Settings {
  const record = parseRecord(saved, rules, 'draw');
  let computers = 1;
  try {
    const value = (JSON.parse(saved ?? 'null') as { computers?: unknown } | null)?.computers;
    if (computerCounts.includes(value as 1)) computers = value as number;
  } catch {
    // Damaged storage is treated as empty.
  }
  return { ...record, computers };
}

/** Two places count as one when either leaves the same ends and the same sum. */
function placesFor(round: Round, tile: number): number[] {
  const moves = legalMoves(
    round.hands[round.turn],
    round.table,
    round.boneyard.length,
    round.rule,
  ).filter((move) => isPlay(move) && tileOf(move) === tile);
  const outcome = (move: number) => {
    const table = place(round.table, tile, endOf(move), round.rule);
    const values = openEnds(table)
      .map(({ value }) => value)
      .sort();
    return `${round.rule === 'fives' ? endTotal(table) : ''}:${values.join()}`;
  };
  return new Set(moves.map(outcome)).size === 1 ? moves.slice(0, 1) : moves;
}

export default function App({ lang, ui, next }: AppProps) {
  const [settings, setSettings] = useState<Settings>(emptySettings);
  // The page is built with a fixed deal; the player's own comes as soon as the game loads.
  const [match, setMatch] = useState<Match>(() => newMatch('computer', 'draw', 2, 1));
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  /** The move the hint points to. */
  const [hint, setHint] = useState<number | null>(null);
  const [refused, setRefused] = useState<{ tile: number; times: number } | null>(null);
  const [notice, setNotice] = useState('');
  const fullScreen = useGameFullscreen();
  const openedLink = useRef('');
  /** Set by the player's own actions, so that the page never takes the focus by itself. */
  const refocus = useRef(false);
  useEarlyTaps();

  const { mode, round, scores, viewer, covered } = match;
  const { rule, table, turn, result, players } = round;
  const { level } = settings;
  const streak = settings.streaks[level];
  const format = gameNumberFormatter(lang).format;
  const totals = round.scored.map((points, seat) => points + scores[seat]);
  const champion = result ? gameWinner(totals, rule) : null;
  const isHumanTurn = !result && !covered && turn === viewer;
  const isComputerTurn = mode === 'computer' && !result && turn !== 0;
  const hand = round.hands[viewer];
  const moves = isHumanTurn ? legalMoves(hand, table, round.boneyard.length, rule) : [];
  const playable = new Set(moves.filter(isPlay).map(tileOf));
  const places = selected !== null && playable.has(selected) ? placesFor(round, selected) : [];
  const layout = layOut(table);
  const hintTile = hint !== null && isHumanTurn ? tileOf(hint) : null;
  const hintEnd = hint !== null && places.length > 1 ? endOf(hint) : null;
  const lastTile = round.last && isPlay(round.last.move) ? tileOf(round.last.move) : null;
  // A challenge can be opened again with its deal known, so it never counts for the streak.
  const isCounted = mode === 'computer' && !challenge;

  const nameOf = (seat: number) => {
    if (mode === 'onePhone') return `${ui.player} ${format(seat + 1)}`;
    if (seat === 0) return ui.you;
    return players > 2 ? `${ui.computer} ${format(seat)}` : ui.computer;
  };
  const tileName = (tile: number) => `${format(tiles[tile][0])}-${format(tiles[tile][1])}`;
  // The ends are named by where they are drawn, since a long line turns back on itself.
  const sideName: Record<Side, string> = {
    left: ui.leftEnd,
    right: ui.rightEnd,
    top: ui.topEnd,
    bottom: ui.bottomEnd,
  };
  const namesOf = (offered: readonly End[]) => {
    const sides = sidesOf(layout.spots.filter(({ end }) => offered.includes(end)));
    return (end: End) => sideName[sides[end]!];
  };
  const placeName = namesOf(places.map(endOf));

  function store(changed: Settings) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(changed));
    } catch {
      // The streak then lasts only as long as this page.
    }
  }

  function save(changed: Settings) {
    setSettings(changed);
    store(changed);
  }

  const withResult = (outcome: 'won' | 'lost') => ({
    ...settings,
    ...recordResult(settings, level, outcome),
  });

  const isCommitted = (now: Match) =>
    now.mode === 'computer' && !challenge && !now.round.result && now.laid >= PLAYS_THAT_COMMIT;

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

  /** A new game, with the scores at nothing. Leaving a round begun against the computer is a loss. */
  function start(changed: Partial<Settings> & { mode?: Mode }) {
    const { mode: changedMode = mode, ...values } = changed;
    const kept = { ...(isCommitted(match) ? withResult('lost') : settings), ...values };
    save(kept);
    leaveChallenge();
    clearChoice();
    const seats = changedMode === 'onePhone' ? 2 : kept.computers + 1;
    setMatch(newMatch(changedMode, kept.rule, seats, randomSeed()));
  }

  function nextRound() {
    refocus.current = true;
    clearChoice();
    leaveChallenge();
    if (champion !== null) {
      setMatch(newMatch(mode, rule, players, randomSeed()));
      return;
    }
    // The lead goes round the table.
    setMatch(newMatch(mode, rule, players, randomSeed(), (round.starter + 1) % players, totals));
  }

  function apply(move: number) {
    const changed = play(round, move);
    const handsOver = mode === 'onePhone' && !changed.result && changed.turn !== viewer;
    const laid = match.laid + (mode === 'computer' && turn === 0 && isPlay(move) ? 1 : 0);
    const now: Match = {
      ...match,
      round: changed,
      laid,
      covered: handsOver,
      viewer: handsOver ? changed.turn : viewer,
    };
    // The button that was pressed is about to go, so the keyboard needs a new place.
    if (isHumanTurn) refocus.current = true;
    setMatch(now);
    setSelected(null);
    setHint(null);
    setRefused(null);
    if (!round.table.main.length) void platform.gameplayStart();
    if (changed.result) void platform.gameplayStop();
    if (!isCounted) return;
    const { winner } = changed.result ?? {};
    if (changed.result) {
      // A round nobody wins leaves the streak as it was.
      save(winner === null ? settings : withResult(winner === 0 ? 'won' : 'lost'));
    } else if (isCommitted(now)) {
      // Stored as lost until it ends, so closing the page also leaves it.
      store(withResult('lost'));
    }
  }

  function choose(tile: number) {
    if (!isHumanTurn) return;
    if (!playable.has(tile)) {
      setRefused((old) => ({ tile, times: (old?.times ?? 0) + 1 }));
      setSelected(null);
      return;
    }
    setRefused(null);
    if (selected === tile) {
      setSelected(null);
      return;
    }
    const options = placesFor(round, tile);
    if (options.length === 1) apply(options[0]);
    else setSelected(tile);
  }

  function playAt(end: End) {
    const move = places.find((option) => endOf(option) === end);
    if (move !== undefined) apply(move);
  }

  function giveHint() {
    if (!isHumanTurn) return;
    const move = chooseMove(viewOf(round), 'hard', round.seed);
    if (!isPlay(move)) return;
    setHint(move);
    setRefused(null);
    // Where there is a choice of places, they light up too.
    setSelected(placesFor(round, tileOf(move)).length > 1 ? tileOf(move) : null);
  }

  async function shareResult() {
    if (!result) return;
    const won = result.winner;
    const title = `${ui.gameName} · ${ui[rule]}`;
    // A round won against the computer is a dare: the same tiles, and the points to beat.
    const fragment =
      mode === 'computer' && won === 0
        ? challengeFragment({
            rule,
            players,
            starter: round.starter,
            level,
            seed: round.seed,
            points: round.scored[0],
          })
        : '';
    const outcome = fragment
      ? `${ui.target}: ${format(round.scored[0])}`
      : won === null
        ? ui.nobody
        : `${ui.roundWinner} ${nameOf(won)} +${format(result.points)}`;
    setNotice(await shareResultLines([title, outcome], ui, fragment));
  }

  useEffect(() => {
    void platform.gameReady();
    const openPage = () => {
      let saved: string | null = null;
      try {
        saved = window.localStorage.getItem(STORAGE_KEY);
      } catch {
        // Storage is optional.
      }
      const loaded = parseSettings(saved);
      const linked = readChallenge(window.location.hash);
      openedLink.current = linked ? window.location.hash : '';
      setChallenge(linked);
      // A new game after a dare keeps the dare's rules, level and number of players.
      const asLinked = linked && {
        level: linked.level,
        rule: linked.rule,
        computers: linked.players - 1,
      };
      setSettings({ ...loaded, ...asLinked });
      setSelected(null);
      setHint(null);
      setRefused(null);
      setNotice('');
      setMatch(
        linked
          ? newMatch('computer', linked.rule, linked.players, linked.seed, linked.starter)
          : newMatch('computer', loaded.rule, loaded.computers + 1, randomSeed()),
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
  }, []);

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
    if (!isComputerTurn) return;
    const timer = window.setTimeout(() => {
      // The computer is given only what its own seat can see.
      applyLatest.current(chooseMove(viewOf(round), level, round.seed));
    }, COMPUTER_MS);
    return () => window.clearTimeout(timer);
  }, [isComputerTurn, round, level]);

  useEffect(() => {
    if (!refocus.current || !(result || covered || isHumanTurn)) return;
    refocus.current = false;
    const { activeElement } = document;
    if (activeElement && activeElement !== document.body) return;
    const next = '.pass-handoff button, .dom-held.is-playable, .dom-actions .dom-main';
    fullScreen.ref.current?.querySelector<HTMLElement>(next)?.focus({ preventScroll: true });
  });

  useEffect(() => {
    // Only what the person holding the phone can see.
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: result ? 'over' : covered ? 'pass' : 'play',
        opponent: mode,
        rule,
        level,
        players,
        turn,
        viewer,
        table: [...table.main, ...table.up, ...table.down].length,
        line: table.main.map(({ a, b }) => `${a}-${b}`),
        ends: openEnds(table).map(({ end, value }) => [end, value]),
        endTotal: endTotal(table),
        hand: covered ? undefined : hand.map((tile) => tiles[tile].join('-')),
        playable: covered ? undefined : [...playable].map((tile) => tiles[tile].join('-')),
        counts: round.hands.map((held) => held.length),
        boneyard: round.boneyard.length,
        scores: totals,
        result,
        champion,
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
    const points = last.points ? ` +${format(last.points)}` : '';
    return `${who}: ${tileName(tileOf(last.move))}${points}`;
  };

  const statusText = () => {
    if (result) {
      if (champion !== null) return `${ui.gameWon} ${nameOf(champion)}`;
      return result.winner === null
        ? ui.nobody
        : `${ui.roundWinner} ${nameOf(result.winner)} +${format(result.points)}`;
    }
    if (covered) return nameOf(viewer);
    if (!isHumanTurn) return `${ui.turn}: ${nameOf(turn)}`;
    if (refused) return ui.noFit;
    if (hintTile !== null) {
      const where = hintEnd ? `, ${placeName(hintEnd)}` : '';
      return `${ui.hint}: ${tileName(hintTile)}${where}`;
    }
    if (moves[0] === DRAW) return ui.noMatch;
    if (moves[0] === PASS) return ui.mustPass;
    if (places.length > 1) return ui.pickEnd;
    return table.main.length ? ui.matchHint : ui.leadHint;
  };

  const sum = endTotal(table);
  const allNames = namesOf(openEnds(table).map(({ end }) => end));
  // The drawing is a picture to a screen reader, so its name says what lies there and what is open.
  const boardLabel = [
    `${ui.boardLabel}: ${[...table.main, ...table.up, ...table.down]
      .map(({ a, b }) => `${format(a)}-${format(b)}`)
      .join(', ')}`,
    ...openEnds(table).map(({ end, value }) => `${allNames(end)} ${format(value)}`),
  ].join('. ');

  const fullScreenButton = (
    <button
      className="dom-button dom-icon"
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
    <button className="dom-button" type="button" data-early-tap="ignore" onClick={() => start({})}>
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
    <fieldset className="dom-choice" data-early-tap="ignore">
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
      className={`dom-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.gameName}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && selected !== null) setSelected(null);
      }}
    >
      <ul className={players > 2 ? 'dom-players is-crowded' : 'dom-players'}>
        {totals.map((total, seat) => (
          <li key={seat} className={!result && turn === seat ? 'is-turn' : undefined}>
            <span className="dom-name">{nameOf(seat)}</span>
            <span className="dom-score">
              <span className="sr-only">{ui.score}: </span>
              {format(total)}
            </span>
            <span className="dom-count">
              <span className="sr-only">{ui.tiles}: </span>
              <span aria-hidden="true">▮ </span>
              {format(round.hands[seat].length)}
            </span>
          </li>
        ))}
      </ul>

      {challenge !== null && challenge.points > 0 && (
        <p className="dom-dare">
          <IconTargetArrow size={20} aria-hidden="true" />
          <span>
            {ui.target}: <strong>{format(challenge.points)}</strong>
          </span>
        </p>
      )}

      <div className="dom-felt">
        <Board
          layout={layout}
          label={boardLabel}
          lit={places.map(endOf)}
          hinted={hintEnd}
          last={lastTile}
          isOver={result !== null}
          onEnd={playAt}
        />
        <p className="dom-felt-notes">
          {rule === 'fives' && table.main.length > 0 && (
            <span className={sum % 5 === 0 && sum > 0 ? 'dom-sum is-five' : 'dom-sum'}>
              {ui.openSum}: <strong>{format(sum)}</strong>
            </span>
          )}
          {rule !== 'block' && (
            <span className="dom-stock">
              {ui.boneyard}: <strong>{format(round.boneyard.length)}</strong>
            </span>
          )}
        </p>
      </div>

      <p className="dom-status" role="status">
        <span>{statusText()}</span>
        <span className="dom-last">{result?.isBlocked ? ui.blocked : actionText()}</span>
      </p>

      {places.length > 1 && (
        <div className="dom-actions">
          {places.map((move) => (
            <button
              key={move}
              className={`dom-button${hint === null || endOf(move) === hintEnd ? ' dom-main' : ''}`}
              type="button"
              onClick={() => apply(move)}
            >
              {endOf(move) === hintEnd && <IconBulb size={20} aria-hidden="true" />}
              {placeName(endOf(move))} (
              {format(openEnds(table).find(({ end }) => end === endOf(move))!.value)})
            </button>
          ))}
        </div>
      )}

      {covered && !result && (
        <PassAndPlay
          className="dom-pass"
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
        <div className="dom-hand" role="group" aria-label={ui.yourTiles} data-early-tap="ignore">
          {hand.map((tile) => {
            const canPlay = playable.has(tile);
            const points =
              rule === 'fives' && canPlay
                ? Math.max(
                    ...moves
                      .filter((move) => isPlay(move) && tileOf(move) === tile)
                      .map((move) => playPoints(table, move, rule)),
                  )
                : 0;
            const isRefused = refused?.tile === tile;
            const isHinted = hintTile === tile;
            return (
              <button
                key={tile}
                type="button"
                className={[
                  'dom-held',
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
                  points > 0 && `+${format(points)}`,
                  isHinted && ui.hint,
                ]
                  .filter(Boolean)
                  .join(', ')}
                aria-pressed={selected === tile}
                onClick={() => choose(tile)}
              >
                <Tile tile={tile} />
                {points > 0 && <span className="dom-worth">+{format(points)}</span>}
                {isHinted && <IconBulb className="dom-bulb" size={16} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}

      {result && (
        <div className="dom-result">
          {challenge !== null && challenge.points > 0 && (
            <p className="dom-verdict">
              {result.winner === 0 && round.scored[0] > challenge.points ? ui.beaten : ui.notBeaten}
            </p>
          )}
          <ul className="dom-hands">
            {round.hands.map((held, seat) => (
              <li key={seat}>
                <span className="dom-name">{nameOf(seat)}</span>
                <span className="dom-left">
                  {held.map((tile) => (
                    <span key={tile} className="dom-mini" role="img" aria-label={tileName(tile)}>
                      <Tile tile={tile} />
                    </span>
                  ))}
                </span>
                <span className="dom-pips">
                  {ui.pipsLeft}: <strong>{format(pipsIn(held))}</strong>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="dom-actions">
        {result ? (
          <>
            <button className="dom-button dom-main" type="button" onClick={nextRound}>
              <IconArrowBigRight size={20} className="rtl-flip" aria-hidden="true" />
              {champion === null ? ui.nextRound : ui.newGame}
            </button>
            <button className="dom-button" type="button" onClick={() => void shareResult()}>
              <IconShare3 size={20} aria-hidden="true" />
              {ui.share}
            </button>
            {champion === null && newGameButton}
          </>
        ) : (
          <>
            {moves[0] === DRAW && (
              <button className="dom-button dom-main" type="button" onClick={() => apply(DRAW)}>
                <IconSquarePlus size={20} aria-hidden="true" />
                {ui.drawTile}
              </button>
            )}
            {moves[0] === PASS && (
              <button className="dom-button dom-main" type="button" onClick={() => apply(PASS)}>
                <IconArrowBigRight size={20} className="rtl-flip" aria-hidden="true" />
                {ui.pass}
              </button>
            )}
            {!covered && (
              <button
                className="dom-button"
                type="button"
                data-early-tap="ignore"
                aria-disabled={!playable.size}
                onClick={giveHint}
              >
                <IconBulb size={20} aria-hidden="true" />
                {ui.hint}
              </button>
            )}
            {newGameButton}
          </>
        )}
        {fullScreenButton}
      </div>
      {notice && (
        <p className="dom-notice" role="status">
          {notice}
        </p>
      )}
      {result && <NextGames label={ui.relatedGames} games={next} />}

      {choice(
        ui.opponent,
        modes,
        mode,
        (id) => ui[id],
        (id) => start({ mode: id }),
      )}
      {mode === 'computer' && (
        <>
          <p className="dom-caption" aria-hidden="true">
            {ui.computers}
          </p>
          {choice(
            ui.computers,
            computerCounts,
            players - 1,
            (count) => format(count),
            (computers) => start({ computers }),
          )}
          {choice(
            ui.level,
            levels,
            level,
            (id: Level) => ui[id],
            (id) => start({ level: id }),
          )}
          {isCounted && (
            <p className="dom-streak">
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
      <label className="dom-rule">
        <span>{ui.rules}</span>
        <select value={rule} onChange={(event) => start({ rule: event.target.value as Rule })}>
          {rules.map((id) => (
            <option key={id} value={id}>
              {ui[id]}
            </option>
          ))}
        </select>
      </label>
      <p className="dom-caption">
        {ui.playTo}: <strong>{format(targets[rule])}</strong>
      </p>
    </section>
  );
}
