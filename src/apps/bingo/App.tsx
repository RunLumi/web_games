import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  IconArrowBackUp,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconPencil,
  IconPlayerPause,
  IconPlayerPlay,
  IconPrinter,
  IconRefresh,
  IconSearch,
  IconSend,
  IconVolume,
  IconVolumeOff,
} from '@tabler/icons-react';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { shareResultLines } from '../../lib/game/share';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { CardView } from './CardView';
import { cleanTitle, deckFragment, LINK_PREFIX, readDeck } from './link';
import {
  callOrder,
  cardFor,
  checkCard,
  codeFrom,
  isCode,
  letterOf,
  LETTERS,
  MAX_TITLE,
  MIN_WORDS,
  readCode,
  readWords,
  score,
  type Deck,
  type Kind,
  type Score,
} from './rules';
import {
  cardKey,
  CARDS_KEY,
  keepCard,
  packTable,
  readCards,
  STORAGE_KEY,
  unpackTable,
  type Own,
  type Round,
  type Table,
} from './saves';
import { Sheet } from './Sheet';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
  }
}

/** What both forms need from their event. */
type Submitted = { preventDefault: () => void };

const AUTO_MS = 6000;
const COPIES = [6, 12, 24, 48, 96];

const randomWord = () => crypto.getRandomValues(new Uint32Array(1))[0];
const newCode = () => codeFrom(() => randomWord() / 0x1_0000_0000);

const blank: Table = {
  deck: { kind: '75', id: 1, title: '', words: [] },
  seed: 1,
  count: 0,
  card: { code: 'AAAAA', marks: [] },
  words: [],
  title: '',
  kept: {},
};

const roundOf = ({ deck, seed, count, card }: Table): Round => ({
  id: deck.id,
  seed,
  count,
  marks: card.marks,
});

const newTable = (): Table => ({
  ...blank,
  deck: { ...blank.deck, id: randomWord() },
  seed: randomWord(),
  card: { code: newCode(), marks: [] },
});

function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be refused. The game then lasts as long as the page.
  }
}

const toggled = (marks: readonly number[], at: number) =>
  marks.includes(at) ? marks.filter((mark) => mark !== at) : [...marks, at];

type Guest = { deck: Deck; card: Own };
type Draft = { title: string; words: string };

export default function App({ lang, ui, next }: AppProps) {
  const [table, setTable] = useState(blank);
  /** Set when the page was opened from another person's invitation. */
  const [guest, setGuest] = useState<Guest | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isDamaged, setIsDamaged] = useState(false);
  /** What is typed in the list form. It stays when the caller goes back to the game. */
  const [draft, setDraft] = useState<Draft | null>(null);
  const [isWriting, setIsWriting] = useState(false);
  /** The invitation this page shows, or empty on the caller's own game. */
  const invitation = useRef('');
  const [problem, setProblem] = useState('');
  const [hasSound, setHasSound] = useState(false);
  const [isAuto, setIsAuto] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [typed, setTyped] = useState('');
  const [checked, setChecked] = useState('');
  const [copies, setCopies] = useState(12);
  const [printed, setPrinted] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const fullScreen = useGameFullscreen();
  const spoken = useRef(0);
  useEarlyTaps();

  useEffect(() => {
    function read() {
      const own = unpackTable(stored(STORAGE_KEY)) ?? newTable();
      spoken.current = own.count;
      setTable(own);
      setIsAuto(false);
      setDraft(null);
      setIsWriting(false);
      setIsChecking(false);
      setNotice('');
      const { hash } = window.location;
      const deck = hash.startsWith(LINK_PREFIX) ? readDeck(hash) : null;
      setIsDamaged(hash.startsWith(LINK_PREFIX) && !deck);
      invitation.current = deck ? hash : '';
      if (!deck) {
        setGuest(null);
        return;
      }
      const kept = readCards(stored(CARDS_KEY)).find(({ key }) => key === cardKey(deck));
      const card = kept
        ? { code: kept.code, marks: kept.marks, used: kept.used }
        : { code: newCode(), marks: [] };
      setGuest({ deck, card });
    }
    function onHash() {
      const { hash } = window.location;
      if (hash && !hash.startsWith(LINK_PREFIX)) {
        // An anchor such as "Skip to game". Stay, and keep the invitation for a reload.
        if (invitation.current) history.replaceState(null, '', invitation.current);
        return;
      }
      read();
    }
    /** The caller's round in another tab, so that an old tab cannot write over it. */
    function onStorage(event: StorageEvent) {
      const saved = event.key === STORAGE_KEY ? unpackTable(event.newValue) : null;
      if (!saved) return;
      spoken.current = saved.count;
      setTable(saved);
    }
    read();
    setIsReady(true);
    window.addEventListener('hashchange', onHash);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    if (isReady) store(STORAGE_KEY, packTable(table));
  }, [table, isReady]);
  useEffect(() => {
    if (!isReady || !guest) return;
    const cards = keepCard(readCards(stored(CARDS_KEY)), { key: cardKey(guest.deck), ...guest.card });
    store(CARDS_KEY, JSON.stringify(cards));
  }, [guest, isReady]);

  const deck = guest?.deck ?? table.deck;
  const own = guest?.card ?? table.card;
  const card = useMemo(() => cardFor(deck, own.code), [deck, own.code]);
  const order = useMemo(() => callOrder(table.deck, table.seed), [table.deck, table.seed]);
  const called = useMemo(() => new Set(order.slice(0, table.count)), [order, table.count]);
  const current = table.count ? order[table.count - 1] : null;
  const isAllCalled = table.count >= order.length;

  const format = useMemo(() => {
    const numbers = gameNumberFormatter(lang);
    return (value: number) => numbers.format(value);
  }, [lang]);
  const nameOf = useCallback(
    (value: number) => {
      if (deck.kind === 'words') return deck.words[value] ?? '';
      return deck.kind === '75' ? `${letterOf(value)} ${format(value)}` : format(value);
    },
    [deck, format],
  );

  // On the caller's own card a mark counts only when that square was called.
  const result: Score = useMemo(
    () =>
      score(card, (at) => {
        const value = card.cells[at];
        return own.marks.includes(at) && (Boolean(guest) || (value !== null && called.has(value)));
      }),
    [card, own.marks, guest, called],
  );
  const wordsOf = (found: Score, kind: Kind) => {
    if (found.isFull) return ui.fullCard;
    if (kind === '90' && found.lines >= 2) return ui.twoLines;
    return found.lines ? ui.bingo : '';
  };
  const cheer = wordsOf(result, deck.kind);

  const call = useCallback(() => {
    setNotice('');
    setTable((old) =>
      old.count < callOrder(old.deck, old.seed).length ? { ...old, count: old.count + 1 } : old,
    );
  }, []);

  useEffect(() => {
    if (!isAuto || guest || isAllCalled) return;
    const timer = window.setTimeout(call, AUTO_MS);
    return () => window.clearTimeout(timer);
  }, [isAuto, guest, isAllCalled, table.count, call]);
  useEffect(() => {
    if (!isAuto || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let isOver = false;
    navigator.wakeLock
      .request('screen')
      .then((granted) => {
        if (isOver) void granted.release();
        else lock = granted;
      })
      .catch(() => {
        // A low battery can refuse it. The calls go on while the screen is on.
      });
    return () => {
      isOver = true;
      void lock?.release();
    };
  }, [isAuto]);
  useEffect(() => {
    const onVisibility = () => document.hidden && setIsAuto(false);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    const isNewCall = table.count === spoken.current + 1;
    spoken.current = table.count;
    if (!isNewCall || !hasSound || guest || current === null || !('speechSynthesis' in window)) return;
    const words = new SpeechSynthesisUtterance(nameOf(current));
    words.lang = lang;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(words);
  }, [table.count, current, hasSound, guest, lang, nameOf]);

  function mark(at: number) {
    if (card.cells[at] === null) return;
    setNotice('');
    if (guest) {
      setGuest({ ...guest, card: { ...own, marks: toggled(own.marks, at), used: true } });
    } else {
      setTable((old) => ({ ...old, card: { ...old.card, marks: toggled(old.card.marks, at) } }));
    }
  }

  /** Puts a round on the table and keeps the one that was there. */
  function switchTo(deck: Deck, round: Round, extra: Partial<Table> = {}) {
    setTable((old) => ({
      ...old,
      ...extra,
      deck,
      seed: round.seed,
      count: round.count,
      card: { ...old.card, marks: round.marks },
      kept: { ...old.kept, [old.deck.kind]: roundOf(old) },
    }));
    spoken.current = round.count;
    setIsAuto(false);
    setIsChecking(false);
    setChecked('');
    setNotice('');
    setPrinted([]);
  }

  const newRound = (id = randomWord()): Round => ({ id, seed: randomWord(), count: 0, marks: [] });

  /** The same cards, and the calls begin again. */
  const startAgain = () => switchTo(table.deck, newRound(table.deck.id));

  function openWords() {
    setIsAuto(false);
    setProblem('');
    setDraft((old) => old ?? { title: table.title, words: table.words.join('\n') });
    setIsWriting(true);
  }

  function chooseKind(kind: Kind) {
    setIsWriting(false);
    if (kind === table.deck.kind) return;
    if (kind === 'words' && table.words.length < MIN_WORDS) return openWords();
    const round = table.kept[kind] ?? newRound();
    const isList = kind === 'words';
    const title = isList ? table.title : '';
    switchTo({ kind, id: round.id, title, words: isList ? table.words : [] }, round);
  }

  function makeCards(event: Submitted) {
    event.preventDefault();
    if (!draft) return;
    const { words, problem: wrong } = readWords(draft.words);
    const title = cleanTitle(draft.title.trim());
    if (wrong) {
      if (wrong.kind === 'line') return setProblem(`${ui.errorLine} ${wrong.line}`);
      return setProblem(wrong.kind === 'few' ? ui.errorFew : ui.errorMany);
    }
    if (title === null) return setProblem(`${ui.errorLine} ${draft.title.slice(0, 60)}`);
    // The same list again keeps its round, so that the cards already sent stay good.
    const isSame = title === table.title && words.join('\n') === table.words.join('\n');
    const isOnTable = table.deck.kind === 'words';
    const old = isSame ? (isOnTable ? roundOf(table) : table.kept.words) : undefined;
    const round = old ?? newRound();
    const next: Deck = { kind: 'words', id: round.id, title, words };
    try {
      deckFragment(next);
    } catch {
      return setProblem(ui.errorMany);
    }
    setDraft(null);
    setIsWriting(false);
    if (old && isOnTable) return;
    switchTo(next, round, { words, title });
  }

  async function invite() {
    setNotice(await shareResultLines([table.deck.title || ui.gameName], ui, deckFragment(table.deck)));
  }

  function playOwn() {
    history.replaceState(null, '', window.location.pathname + window.location.search);
    invitation.current = '';
    // Another tab may have called on since this one opened.
    const saved = unpackTable(stored(STORAGE_KEY));
    if (saved) {
      spoken.current = saved.count;
      setTable(saved);
    }
    setGuest(null);
    setIsDamaged(false);
  }

  function print() {
    const codes = new Set<string>();
    while (codes.size < copies) codes.add(newCode());
    setPrinted([...codes]);
  }
  useEffect(() => {
    if (!printed.length) return;
    const frame = window.requestAnimationFrame(() => window.print());
    return () => window.cancelAnimationFrame(frame);
  }, [printed]);

  function check(event: Submitted) {
    event.preventDefault();
    const code = readCode(typed);
    setChecked(isCode(code) ? code : '?');
  }
  const checkedCard = isCode(checked) ? cardFor(table.deck, checked) : null;
  const checkedScore = checkedCard ? checkCard(checkedCard, [...called]) : null;

  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: !isReady ? 'starting' : guest ? 'guest' : isWriting ? 'words' : 'calling',
        kind: deck.kind,
        title: deck.title,
        words: deck.words,
        code: own.code,
        cells: card.cells,
        marks: own.marks,
        lines: result.lines,
        full: result.isFull,
        count: table.count,
        called: order.slice(0, table.count),
        invite: deckFragment(table.deck),
        fullScreen: fullScreen.active,
      } satisfies Record<string, unknown>);
    return () => void delete window.render_game_to_text;
  });

  const title = deck.title || ui.gameName;
  const columns = deck.kind === '75' ? LETTERS : null;

  const myCard = (
    <div className="bingo-mine">
      <CardView
        card={card}
        heads={columns}
        label={`${ui.boardLabel} ${own.code}`}
        freeLabel={ui.free}
        text={(value) => (deck.kind === 'words' ? deck.words[value] : format(value))}
        marks={own.marks}
        won={result.won}
        isList={deck.kind === 'words'}
        onMark={isReady ? mark : undefined}
        isBlank={!isReady}
      />
      <p className="bingo-status" role="status">
        {cheer ? (
          <strong className="bingo-cheer">{cheer}</strong>
        ) : own.marks.length && result.toGo ? (
          <>
            {ui.toGo} <b>{format(result.toGo)}</b>
          </>
        ) : (
          ''
        )}
      </p>
      <p className="bingo-code">
        {ui.code}: <bdi>{isReady ? own.code : ''}</bdi>
      </p>
    </div>
  );

  return (
    <section
      ref={fullScreen.ref}
      className={`bingo-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.gameName}
    >
      {isDamaged && (
        <p className="bingo-problem" role="alert">
          {ui.badLink}
        </p>
      )}
      <header className="bingo-top">
        {guest ? (
          <p className="bingo-title" dir="auto">
            {title}
          </p>
        ) : (
          <div className="bingo-choices" role="group" aria-label={ui.cardKind}>
            {(['75', '90', 'words'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                aria-pressed={isWriting ? kind === 'words' : table.deck.kind === kind}
                onClick={() => chooseKind(kind)}
              >
                {kind === 'words' ? (
                  ui.ownWords
                ) : (
                  <bdi dir="ltr">{`${format(1)}–${format(Number(kind))}`}</bdi>
                )}
              </button>
            ))}
          </div>
        )}
        <button
          className="bingo-full"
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

      {guest ? (
        <>
          {myCard}
          <p className="bingo-note">{ui.guestNote}</p>
          <div className="bingo-row">
            <button
              className="bingo-button"
              type="button"
              disabled={!own.marks.length}
              onClick={() => setGuest({ ...guest, card: { ...own, marks: [] } })}
            >
              <IconRefresh size={20} aria-hidden="true" />
              <span>{ui.clearMarks}</span>
            </button>
            {!own.used && (
              <button
                className="bingo-button"
                type="button"
                onClick={() => setGuest({ ...guest, card: { code: newCode(), marks: [] } })}
              >
                <IconRefresh size={20} aria-hidden="true" />
                <span>{ui.newCard}</span>
              </button>
            )}
            <button className="bingo-button" type="button" onClick={playOwn}>
              <IconArrowBackUp size={20} className="rtl-flip" aria-hidden="true" />
              <span>{ui.newGame}</span>
            </button>
          </div>
        </>
      ) : isWriting && draft ? (
        <form className="bingo-form" onSubmit={makeCards}>
          <label>
            <span>{ui.titleLabel}</span>
            <input
              type="text"
              dir="auto"
              maxLength={MAX_TITLE}
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            />
          </label>
          <label>
            <span>{ui.words}</span>
            <textarea
              dir="auto"
              rows={10}
              maxLength={4000}
              value={draft.words}
              onChange={(event) => setDraft({ ...draft, words: event.target.value })}
            />
          </label>
          <p className="bingo-note">{ui.wordsHelp}</p>
          {problem && (
            <p className="bingo-problem" role="alert">
              {problem}
            </p>
          )}
          <div className="bingo-row">
            <button className="bingo-button is-main" type="submit">
              <span>{ui.makeCards}</span>
            </button>
            <button className="bingo-button" type="button" onClick={() => setIsWriting(false)}>
              <IconArrowBackUp size={20} className="rtl-flip" aria-hidden="true" />
              <span>{ui.backToGame}</span>
            </button>
          </div>
        </form>
      ) : (
        <>
          {table.deck.title && (
            <p className="bingo-title" dir="auto">
              {table.deck.title}
            </p>
          )}
          <div className="bingo-caller">
            <p
              className={`bingo-ball${table.deck.kind === 'words' ? ' is-word' : ''}`}
              aria-live="polite"
            >
              {current === null ? (
                <span className="bingo-first">{ui.firstCall}</span>
              ) : (
                <bdi key={table.count}>{nameOf(current)}</bdi>
              )}
            </p>
            <ol className="bingo-last" aria-hidden="true">
              {order
                .slice(Math.max(0, table.count - 5), Math.max(0, table.count - 1))
                .reverse()
                .map((value) => (
                  <li key={value}>
                    <bdi>{nameOf(value)}</bdi>
                  </li>
                ))}
            </ol>
            <div className="bingo-row">
              <button
                className="bingo-button is-main"
                type="button"
                data-early-tap="repeat"
                disabled={isAllCalled}
                onClick={call}
              >
                <span>{isAllCalled ? ui.allCalled : ui.call}</span>
              </button>
              <button
                className="bingo-button"
                type="button"
                disabled={!table.count}
                onClick={() => {
                  setIsAuto(false);
                  setTable((old) => ({ ...old, count: Math.max(0, old.count - 1) }));
                }}
              >
                <IconArrowBackUp size={20} className="rtl-flip" aria-hidden="true" />
                <span>{ui.undo}</span>
              </button>
              <button
                className="bingo-button"
                type="button"
                aria-pressed={isAuto}
                disabled={isAllCalled}
                onClick={() => {
                  if (!isAuto) call();
                  setIsAuto(!isAuto);
                }}
              >
                {isAuto ? (
                  <IconPlayerPause size={20} aria-hidden="true" />
                ) : (
                  <IconPlayerPlay size={20} className="rtl-flip" aria-hidden="true" />
                )}
                <span>{ui.auto}</span>
              </button>
              <button
                className="bingo-button"
                type="button"
                aria-pressed={hasSound}
                onClick={() => setHasSound(!hasSound)}
              >
                {hasSound ? (
                  <IconVolume size={20} aria-hidden="true" />
                ) : (
                  <IconVolumeOff size={20} aria-hidden="true" />
                )}
                <span>{ui.sound}</span>
              </button>
            </div>
          </div>

          <div className="bingo-row">
            <button
              className="bingo-button is-main"
              type="button"
              data-early-tap="ignore"
              onClick={() => void invite()}
            >
              <IconSend size={20} className="rtl-flip" aria-hidden="true" />
              <span>{ui.share}</span>
            </button>
            <button
              className="bingo-button"
              type="button"
              aria-expanded={isChecking}
              onClick={() => {
                // A card must be checked against the calls made when "Bingo" was shouted.
                setIsAuto(false);
                setIsChecking(!isChecking);
                setTyped('');
                setChecked('');
              }}
            >
              <IconSearch size={20} aria-hidden="true" />
              <span>{ui.checkCard}</span>
            </button>
          </div>
          <p className="bingo-note">
            {table.deck.kind === 'words' ? `${ui.inviteNote} ${ui.linkNote}` : ui.inviteNote}
          </p>
          {notice && (
            <p className="bingo-note" role="status">
              {notice}
            </p>
          )}

          {isChecking && (
            <div className="bingo-check">
              <form className="bingo-row" onSubmit={check}>
                <label>
                  <span>{ui.code}</span>
                  <input
                    type="text"
                    dir="ltr"
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={9}
                    value={typed}
                    onChange={(event) => setTyped(event.target.value)}
                  />
                </label>
                <button className="bingo-button is-main" type="submit">
                  <span>{ui.check}</span>
                </button>
              </form>
              {checked && !checkedCard && (
                <p className="bingo-problem" role="alert">
                  {ui.badCode}
                </p>
              )}
              <p className="bingo-status" role="status">
                {checkedScore && (
                  <>
                    <bdi>{checked}</bdi>:{' '}
                    {wordsOf(checkedScore, table.deck.kind) ? (
                      <strong className="bingo-cheer">{wordsOf(checkedScore, table.deck.kind)}</strong>
                    ) : (
                      ui.notYet
                    )}
                  </>
                )}
              </p>
              {checkedCard && checkedScore && (
                <CardView
                  card={checkedCard}
                  heads={columns}
                  label={`${ui.boardLabel} ${checked}`}
                  freeLabel={ui.free}
                  text={(value) =>
                    table.deck.kind === 'words' ? table.deck.words[value] : format(value)
                  }
                  marks={checkedCard.cells.flatMap((value, at) =>
                    value !== null && called.has(value) ? [at] : [],
                  )}
                  won={checkedScore.won}
                  isList={table.deck.kind === 'words'}
                />
              )}
            </div>
          )}

          <h2 className="bingo-head">{ui.yourCard}</h2>
          {myCard}

          <h2 className="bingo-head">
            {ui.called} <bdi>{`${format(table.count)}/${format(order.length)}`}</bdi>
          </h2>
          <ul
            className={`bingo-called is-${table.deck.kind}`}
            dir={table.deck.kind === 'words' ? undefined : 'ltr'}
          >
            {(table.deck.kind === 'words'
              ? table.deck.words.map((_, at) => at)
              : Array.from({ length: Number(table.deck.kind) }, (_, at) => at + 1)
            ).map((value) => (
              <li
                key={value}
                className={`${called.has(value) ? 'is-called' : ''}${value === current ? ' is-current' : ''}`}
                aria-current={value === current ? 'true' : undefined}
              >
                <bdi>{table.deck.kind === 'words' ? table.deck.words[value] : format(value)}</bdi>
                {called.has(value) && <span className="sr-only"> ({ui.called})</span>}
              </li>
            ))}
          </ul>

          <div className="bingo-row">
            <button
              className="bingo-button"
              type="button"
              disabled={!table.count && !table.card.marks.length}
              onClick={startAgain}
            >
              <IconRefresh size={20} aria-hidden="true" />
              <span>{ui.newRound}</span>
            </button>
            {table.deck.kind === 'words' && (
              <button className="bingo-button" type="button" onClick={openWords}>
                <IconPencil size={20} aria-hidden="true" />
                <span>{ui.changeWords}</span>
              </button>
            )}
          </div>
          <div className="bingo-row">
            <label className="bingo-copies">
              <span>{ui.howMany}</span>
              <select value={copies} onChange={(event) => setCopies(Number(event.target.value))}>
                {COPIES.map((count) => (
                  <option key={count} value={count}>
                    {format(count)}
                  </option>
                ))}
              </select>
            </label>
            <button className="bingo-button" type="button" data-early-tap="ignore" onClick={print}>
              <IconPrinter size={20} aria-hidden="true" />
              <span>{ui.print}</span>
            </button>
          </div>
        </>
      )}

      {Boolean(cheer) && <NextGames label={ui.relatedGames} games={next} lang={lang} />}
      {printed.length > 0 && (
        <Sheet deck={table.deck} codes={printed} title={title} ui={ui} lang={lang} format={format} />
      )}
    </section>
  );
}
