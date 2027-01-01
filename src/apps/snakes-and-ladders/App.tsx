import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  IconArrowBackUp,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconCheck,
  IconEye,
  IconPencil,
  IconPrinter,
  IconRefresh,
  IconRobot,
  IconSend,
  IconUser,
} from '@tabler/icons-react';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { shareResultLines } from '../../lib/game/share';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { Board } from './Board';
import { boardFragment, jumpsText, LINK_PREFIX, notesText, readBoard, type Draft } from './board-link';
import { emptyDraft, Maker, newSeed } from './Maker';
import {
  answer,
  averageThrows,
  createBoard,
  createGame,
  MAX_SEATS,
  MIN_SEATS,
  play,
  sizes,
  type Board as BoardData,
  type Options,
} from './rules';
import { OWN_KEY, packTable, STORAGE_KEY, unpackTable, type Table } from './saves';
import { Sheet } from './Sheet';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
  }
}

/** The same board for everyone on the first visit, so that the page shows it before any script runs. */
const firstBoard = createBoard(10, 1);
const firstTable: Table = {
  board: firstBoard,
  game: createGame(2),
  computers: [false, true],
  options: { exact: true, again: false },
  wins: [0, 0],
  first: 0,
};

const TUMBLE = 480;
const STEP = 190;
const SLIDE = 750;
const THINK = 650;
/** Without motion a double tap would throw for the next player too. */
const REST = 300;

/** A fair die: numbers that would favour the first faces are thrown again. */
function throwDie(): number {
  const byte = new Uint8Array(1);
  do crypto.getRandomValues(byte);
  while (byte[0] >= 252);
  return (byte[0] % 6) + 1;
}

const isOwnBoard = ({ title, notes }: BoardData) => Boolean(title || notes.length);

/** Keeps a run of numbers in its order inside a sentence of any direction. */
const ltr = (text: string) => `\u2066${text}\u2069`;

const spots: Record<number, [number, number][]> = {
  1: [[2, 2]],
  2: [
    [1, 1],
    [3, 3],
  ],
  3: [
    [1, 1],
    [2, 2],
    [3, 3],
  ],
  4: [
    [1, 1],
    [1, 3],
    [3, 1],
    [3, 3],
  ],
  5: [
    [1, 1],
    [1, 3],
    [2, 2],
    [3, 1],
    [3, 3],
  ],
  6: [
    [1, 1],
    [1, 2],
    [1, 3],
    [3, 1],
    [3, 2],
    [3, 3],
  ],
};
const Die = ({ face, isRolling }: { face: number; isRolling: boolean }) => (
  <svg className={`climb-die${isRolling ? ' is-rolling' : ''}`} viewBox="0 0 4 4" aria-hidden="true">
    <rect x={0.1} y={0.1} width={3.8} height={3.8} rx={0.8} />
    {spots[face].map(([x, y]) => (
      <circle key={`${x}${y}`} cx={x} cy={y} r={0.38} />
    ))}
  </svg>
);

export default function App({ lang, ui, next }: AppProps) {
  const [table, setTable] = useState(firstTable);
  const [isReady, setIsReady] = useState(false);
  /** Where the piece of the last throw is shown while it moves. */
  const [shown, setShown] = useState<number | null>(null);
  const [isRolling, setIsRolling] = useState(false);
  /** What is typed in the form. It stays when the player goes back to the game for a moment. */
  const [draft, setDraft] = useState<Draft | null>(null);
  const [isMaking, setIsMaking] = useState(false);
  /** The written board that the form began with. */
  const draftOf = useRef('');
  const own = useRef<string | null>(null);
  const [isResting, setIsResting] = useState(false);
  const [isAnswerOpen, setIsAnswerOpen] = useState(false);
  const [isDamaged, setIsDamaged] = useState(false);
  const [notice, setNotice] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const result = useRef<HTMLDivElement | null>(null);
  const question = useRef<HTMLDivElement | null>(null);
  const throwButton = useRef<HTMLButtonElement | null>(null);
  const fullScreen = useGameFullscreen();
  useEarlyTaps();

  const { format } = useMemo(() => gameNumberFormatter(lang), [lang]);
  const { board, game, computers, options, wins } = table;
  const { last, winner, asked } = game;
  const isMoving = isRolling || shown !== null;
  const isOwn = isOwnBoard(board);
  const title = board.title || ui.gameName;
  const nameOf = useCallback(
    (seat: number) => `${computers[seat] ? ui.computer : ui.player} ${format(seat + 1)}`,
    [computers, ui, format],
  );

  const stopMotion = useCallback(() => {
    window.clearTimeout(timer.current);
    setShown(null);
    setIsRolling(false);
    setIsResting(false);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const update = useCallback((part: Partial<Table>) => setTable((now) => ({ ...now, ...part })), []);

  const openBoard = useCallback(
    (opened: BoardData, isMade = false) => {
      stopMotion();
      setNotice('');
      setIsDamaged(false);
      setIsMaking(false);
      const isWritten = isMade || isOwnBoard(opened);
      if (isMade) {
        setDraft(null);
        own.current = boardFragment(opened);
        try {
          localStorage.setItem(OWN_KEY, own.current);
        } catch {
          // It then lasts as long as the page.
        }
      }
      // Whoever copies the address of a written board copies the board.
      const address = window.location.pathname + (isWritten ? boardFragment(opened) : '');
      window.history.replaceState(null, '', address);
      setTable((now) => ({
        ...now,
        board: opened,
        game: createGame(now.computers.length),
        wins: now.computers.map(() => 0),
        first: 0,
      }));
    },
    [stopMotion],
  );

  useEffect(() => {
    const saved = (() => {
      try {
        return unpackTable(localStorage.getItem(STORAGE_KEY));
      } catch {
        return null;
      }
    })();
    if (saved) setTable(saved);
    /** A link can also be pasted into a page that is open already. */
    const follow = (kept: Table | null) => {
      const { hash } = window.location;
      if (!hash.startsWith(LINK_PREFIX)) return;
      const sent = readBoard(hash);
      if (!sent) setIsDamaged(true);
      // A reload goes on with the game that was begun on this board.
      else if (!kept || boardFragment(kept.board) !== boardFragment(sent)) {
        openBoard(sent);
        window.history.replaceState(null, '', hash);
      }
    };
    follow(saved);
    setIsReady(true);
    const onHash = () => follow(null);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [openBoard]);

  useEffect(() => {
    if (!isReady) return;
    try {
      localStorage.setItem(STORAGE_KEY, packTable(table));
    } catch {
      // Private windows can refuse storage; the game goes on without it.
    }
  }, [table, isReady]);

  const throwNow = useCallback(() => {
    if (isMoving || isResting || winner !== null || asked) return;
    const after = play(board, options, game, throwDie(), !computers[game.turn]);
    const { steps, landed, to, from } = after.last!;
    const isWon = after.winner !== null;
    setNotice('');
    setIsAnswerOpen(false);
    // The game is stored at once, so a reload in the middle of a move changes nothing.
    update({
      game: after,
      wins: isWon ? wins.map((count, seat) => count + Number(seat === after.winner)) : wins,
    });
    const wait = (pause: number, then: () => void) => {
      timer.current = window.setTimeout(then, pause);
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setIsResting(true);
      wait(REST, () => setIsResting(false));
      return;
    }
    const walk = (index: number) => {
      if (index < steps.length) {
        setShown(steps[index]);
        wait(STEP, () => walk(index + 1));
      } else if (to !== landed) {
        setShown(to);
        wait(SLIDE, () => setShown(null));
      } else setShown(null);
    };
    setShown(from);
    setIsRolling(true);
    wait(TUMBLE, () => {
      setIsRolling(false);
      walk(0);
    });
  }, [isMoving, isResting, winner, asked, board, options, game, computers, wins, update]);

  const isComputerTurn = isReady && computers[game.turn] && winner === null && !asked;
  useEffect(() => {
    if (!isComputerTurn || isMoving || isResting || isMaking) return;
    let pause = window.setTimeout(throwNow, THINK);
    const onVisibility = () => {
      window.clearTimeout(pause);
      if (!document.hidden) pause = window.setTimeout(throwNow, THINK);
    };
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(pause);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isComputerTurn, isMoving, isResting, isMaking, throwNow]);

  const isAsking = asked !== null && !isMoving;
  const isOver = winner !== null && !isMoving;
  const wasPlaying = useRef(false);
  useEffect(() => {
    // Only after a throw here, not when a page opens on an old result.
    if (isOver && wasPlaying.current) result.current?.focus({ preventScroll: true });
    if (isAsking && wasPlaying.current) question.current?.focus({ preventScroll: true });
    if (isReady) wasPlaying.current = !isOver;
  }, [isOver, isAsking, isReady]);

  /** The button that had the focus is gone after an answer, a result or the form. */
  const wantsFocus = useRef(false);
  const answerText = useRef<HTMLParagraphElement | null>(null);
  useEffect(() => {
    if (!wantsFocus.current || !throwButton.current) return;
    wantsFocus.current = false;
    throwButton.current.focus({ preventScroll: true });
    // The form is longer than the game, so the board can be far above.
    const game = fullScreen.ref.current;
    if (game && game.getBoundingClientRect().bottom < window.innerHeight / 2) game.scrollIntoView();
  });
  useEffect(() => {
    if (isAnswerOpen) answerText.current?.focus({ preventScroll: true });
  }, [isAnswerOpen]);

  function reply(isRight: boolean) {
    update({ game: answer(options, game, isRight) });
    wantsFocus.current = true;
  }

  /** The same board again. The next player begins. */
  function playAgain() {
    stopMotion();
    setNotice('');
    const first = winner === null ? table.first : (table.first + 1) % computers.length;
    update({ game: createGame(computers.length, first), first });
    wantsFocus.current = true;
  }
  function chooseSeats(count: number) {
    if (count === computers.length) return;
    stopMotion();
    const seats = Array.from({ length: count }, (_, seat) => computers[seat] ?? false);
    update({ computers: seats, wins: seats.map(() => 0), first: 0, game: createGame(count) });
  }
  const chooseOption = (part: Partial<Options>) => update({ options: { ...options, ...part } });

  async function share() {
    setNotice(await shareResultLines([title], ui, boardFragment(board)));
  }
  function openMaker() {
    stopMotion();
    setNotice('');
    setIsDamaged(false);
    setIsMaking(true);
    // Text that was typed for this board, or for none, is still there.
    const base = isOwn ? boardFragment(board) : '';
    if (draft && draftOf.current === base) return;
    draftOf.current = base;
    let kept = own.current;
    try {
      kept = localStorage.getItem(OWN_KEY) ?? kept;
    } catch {
      // Storage can be refused.
    }
    const from = isOwn ? board : kept && readBoard(kept);
    setDraft(
      from
        ? {
            title: from.title,
            size: from.size,
            jumps: jumpsText(from.jumps),
            notes: notesText(from.notes),
          }
        : emptyDraft(board.size),
    );
  }

  const places = game.places.map((place, seat) =>
    shown !== null && last?.seat === seat ? shown : isRolling && last?.seat === seat ? last.from : place,
  );
  // The turn passes when the piece has arrived.
  const turn = isMoving && last ? last.seat : game.turn;
  const average = useMemo(() => averageThrows(board, options.exact) ?? 0, [board, options.exact]);
  const label = useMemo(() => {
    const list = (name: string, isUp: boolean) => {
      const some = board.jumps.filter(([from, to]) => to > from === isUp);
      return some.map(([from, to]) => `${name} ${ltr(`${format(from)} → ${format(to)}`)}`);
    };
    return [ui.boardLabel, ...list(ui.ladder, true), ...list(ui.snake, false)].join('. ');
  }, [board, ui, format]);

  const news = (() => {
    if (isMoving || !last) return '';
    const way = ltr(`${format(last.from)} → ${format(last.landed)}`);
    const jump = last.jump
      ? ` ${ui[last.jump]} ${ltr(`${format(last.landed)} → ${format(last.to)}`)}.`
      : '';
    return `${nameOf(last.seat)}: ${format(last.roll)}. ${way}.${jump}`;
  })();

  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: !isReady
          ? 'starting'
          : isMaking
            ? 'making'
            : isMoving
              ? 'moving'
              : isOver
                ? 'won'
                : isAsking
                  ? 'asking'
                  : 'playing',
        size: board.size,
        jumps: board.jumps,
        title: board.title,
        notes: board.notes,
        places: game.places,
        throws: game.throws,
        turn: game.turn,
        winner,
        last: last && {
          seat: last.seat,
          from: last.from,
          roll: last.roll,
          to: last.to,
          jump: last.jump,
        },
        computers,
        options,
        wins,
        fullScreen: fullScreen.active,
      } satisfies Record<string, unknown>);
    return () => void delete window.render_game_to_text;
  });

  const full = (
    <button
      className="climb-full"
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
  const frame = {
    ref: fullScreen.ref,
    className: `climb-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`,
    'aria-label': ui.gameName,
  };

  if (isMaking && draft) {
    return (
      <section {...frame}>
        <header className="climb-top">
          <button
            className="climb-button"
            type="button"
            onClick={() => {
              setIsMaking(false);
              wantsFocus.current = true;
            }}
          >
            <IconArrowBackUp size={20} className="rtl-flip" aria-hidden="true" />
            <span>{ui.backToGame}</span>
          </button>
          {full}
        </header>
        <Maker
          ui={ui}
          format={format}
          draft={draft}
          onDraft={setDraft}
          onMade={(made) => {
            openBoard(made, true);
            wantsFocus.current = true;
          }}
        />
      </section>
    );
  }

  return (
    <section {...frame}>
      {isDamaged && (
        <p className="climb-problem" role="alert">
          {ui.badLink}
        </p>
      )}
      <header className="climb-top">
        <button className="climb-button is-make" type="button" onClick={openMaker}>
          <IconPencil size={20} aria-hidden="true" />
          <span>{isOwn ? ui.editBoard : ui.makeOwn}</span>
        </button>
        {full}
      </header>
      {board.title && (
        <p className="climb-title" dir="auto">
          {board.title}
        </p>
      )}
      <div className="climb-round">
        <Board
          board={board}
          places={places}
          turn={isOver ? undefined : turn}
          asked={isAsking ? asked.square : null}
          label={label}
          format={format}
        />
        <div className="climb-side">
          <div className="climb-seats" role="group" aria-label={ui.players}>
            {computers.map((isComputer, seat) => (
              <button
                key={seat}
                type="button"
                className={`climb-seat is-seat-${seat}${!isOver && turn === seat ? ' is-turn' : ''}`}
                aria-pressed={isComputer}
                aria-current={!isOver && turn === seat ? 'true' : undefined}
                aria-label={`${nameOf(seat)}. ${ui.square} ${format(places[seat])}`}
                data-seat-choice={seat}
                onClick={() =>
                  update({ computers: computers.map((old, at) => (at === seat ? !old : old)) })
                }
              >
                <b>{format(seat + 1)}</b>
                {isComputer ? (
                  <IconRobot size={20} aria-hidden="true" />
                ) : (
                  <IconUser size={20} aria-hidden="true" />
                )}
                <span>{format(places[seat])}</span>
              </button>
            ))}
          </div>
          <p className="climb-news" role="status">
            {news}
          </p>
          {isOver ? (
            <div className="climb-result" ref={result} tabIndex={-1}>
              <p className="climb-winner">
                {ui.winner} <strong>{nameOf(winner)}</strong>
              </p>
              {wins.some((count) => count > 1) || wins.filter(Boolean).length > 1 ? (
                <p className="climb-wins">
                  {wins.map((count, seat) => (
                    <span key={seat}>
                      <b className={`climb-disc is-seat-${seat}`}>{format(seat + 1)}</b> {format(count)}
                    </span>
                  ))}
                </p>
              ) : null}
              <button className="climb-button is-main" type="button" onClick={playAgain}>
                <IconRefresh size={20} aria-hidden="true" />
                <span>{ui.newGame}</span>
              </button>
            </div>
          ) : isAsking ? (
            <div
              className="climb-question"
              ref={question}
              tabIndex={-1}
              role="group"
              aria-label={`${ui.square} ${format(asked.square)}`}
            >
              <p className="climb-text" dir="auto">
                {asked.text}
              </p>
              {asked.answer &&
                (isAnswerOpen ? (
                  <p className="climb-answer" dir="auto" ref={answerText} tabIndex={-1}>
                    {asked.answer}
                  </p>
                ) : (
                  <button className="climb-button" type="button" onClick={() => setIsAnswerOpen(true)}>
                    <IconEye size={20} aria-hidden="true" />
                    <span>{ui.showAnswer}</span>
                  </button>
                ))}
              <div className="climb-row">
                <button className="climb-button is-main" type="button" onClick={() => reply(true)}>
                  <IconCheck size={20} aria-hidden="true" />
                  <span>{ui.done}</span>
                </button>
                <button className="climb-button" type="button" onClick={() => reply(false)}>
                  <IconArrowBackUp size={20} className="rtl-flip" aria-hidden="true" />
                  <span>{ui.goBack}</span>
                </button>
              </div>
            </div>
          ) : (
            <button
              className={`climb-throw is-seat-${turn}`}
              ref={throwButton}
              type="button"
              aria-disabled={isMoving || isResting || computers[turn]}
              // A key that is held down is one throw.
              onKeyDown={(event) => {
                if (event.repeat) event.preventDefault();
              }}
              onClick={() => {
                if (!computers[game.turn]) throwNow();
              }}
            >
              <Die face={last?.roll ?? 6} isRolling={isRolling} />
              <span>{ui.throwDie}</span>
            </button>
          )}
          {isOver && <NextGames label={ui.relatedGames} games={next} lang={lang} />}
        </div>
      </div>
      <div className="climb-row is-wide">
        <button
          className="climb-button"
          type="button"
          data-early-tap="ignore"
          onClick={() => void share()}
        >
          <IconSend size={20} aria-hidden="true" />
          <span>{ui.share}</span>
        </button>
        <button
          className="climb-button"
          type="button"
          data-early-tap="ignore"
          onClick={() => window.print()}
        >
          <IconPrinter size={20} aria-hidden="true" />
          <span>{ui.print}</span>
        </button>
        <button
          className="climb-button"
          type="button"
          onClick={() => openBoard(createBoard(board.size, newSeed()))}
        >
          <IconRefresh size={20} aria-hidden="true" />
          <span>{ui.newBoard}</span>
        </button>
      </div>
      <p className="climb-notice" role="status">
        {notice}
      </p>
      {isOwn && <p className="climb-note">{ui.linkNote}</p>}
      <div className="climb-settings">
        <div className="climb-choices" role="group" aria-label={ui.players}>
          {Array.from({ length: MAX_SEATS - MIN_SEATS + 1 }, (_, index) => index + MIN_SEATS).map(
            (count) => (
              <button
                key={count}
                type="button"
                data-seats={count}
                aria-pressed={count === computers.length}
                onClick={() => chooseSeats(count)}
              >
                <IconUser size={16} aria-hidden="true" /> {format(count)}
              </button>
            ),
          )}
        </div>
        <div className="climb-choices" role="group" aria-label={ui.size}>
          {sizes.map((size) => (
            <button
              key={size}
              type="button"
              data-size-choice={size}
              aria-pressed={size === board.size}
              onClick={() => {
                if (size !== board.size) openBoard(createBoard(size, newSeed()));
              }}
            >
              {format(size)} × {format(size)}
            </button>
          ))}
        </div>
        <label className="climb-check">
          <input
            type="checkbox"
            checked={options.exact}
            onChange={(event) => chooseOption({ exact: event.target.checked })}
          />
          <span>{ui.exact}</span>
        </label>
        <label className="climb-check">
          <input
            type="checkbox"
            checked={options.again}
            onChange={(event) => chooseOption({ again: event.target.checked })}
          />
          <span>{ui.again}</span>
        </label>
        <p className="climb-average">
          {ui.average}: <strong>{format(Math.round(average))}</strong>
        </p>
      </div>
      {isReady && <Sheet board={board} title={title} ui={ui} lang={lang} format={format} />}
    </section>
  );
}
