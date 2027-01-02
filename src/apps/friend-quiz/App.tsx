import { useEffect, useMemo, useRef, useState } from 'react';
import {
  IconArrowBackUp,
  IconArrowRight,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconCheck,
  IconPencil,
  IconPlus,
  IconSend,
  IconArrowsShuffle,
  IconX,
} from '@tabler/icons-react';
import { stripUnsafe } from '../../lib/game/clean-text';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { shareResultLines } from '../../lib/game/share';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import {
  fitsInLink,
  QUIZ_PREFIX,
  quizFragment,
  quizKey,
  readQuiz,
  readResult,
  RESULT_PREFIX,
  resultFragment,
  type Reply,
} from './link';
import {
  BANK_OPTIONS,
  cleanName,
  countRight,
  isOwn,
  MAX_NAME,
  MAX_OPTION,
  MAX_OPTIONS,
  MAX_QUESTIONS,
  MAX_TEXT,
  MIN_QUESTIONS,
  nextBank,
  pass,
  readOwn,
  verdict,
  type Item,
  type Quiz,
} from './rules';
import {
  addScore,
  ANSWERED_KEY,
  answersOf,
  boardKey,
  keepAnswers,
  packDraft,
  ranked,
  readAnswered,
  readBoards,
  SCORES_KEY,
  scoresOf,
  STORAGE_KEY,
  unpackDraft,
  type Answered,
  type Board,
  type Draft,
} from './saves';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
  }
}

/** What the form needs from its event. */
type Submitted = { preventDefault: () => void };

type View = { mode: 'own' } | { mode: 'guest'; quiz: Quiz } | { mode: 'reply'; reply: Reply };

type Writing = { text: string; options: string[]; answer: number };

const LETTERS = ['a', 'b', 'c', 'd'] as const;
const emptyForm: Writing = { text: '', options: ['', '', '', ''], answer: -1 };

const randomWord = () => crypto.getRandomValues(new Uint32Array(1))[0];
const newDraft = (name = ''): Draft => ({
  id: randomWord(),
  name,
  items: [],
  passed: [],
  isDone: false,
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
    // Storage can be refused. The quiz then lasts as long as the page.
  }
}

export default function App({ lang, ui, next }: AppProps) {
  const [draft, setDraft] = useState<Draft>(() => ({ ...newDraft(), id: 0 }));
  const [view, setView] = useState<View>({ mode: 'own' });
  const [boards, setBoards] = useState<Board[]>([]);
  const [answered, setAnswered] = useState<Answered[]>([]);
  const [isReady, setIsReady] = useState(false);
  const [isDamaged, setIsDamaged] = useState(false);
  const [writing, setWriting] = useState<Writing | null>(null);
  const [problem, setProblem] = useState('');
  /** The guest has just answered and is looking at whether it was right. */
  const [isShowing, setIsShowing] = useState(false);
  const [friend, setFriend] = useState('');
  const [isRevealed, setIsRevealed] = useState(false);
  const [notice, setNotice] = useState('');
  /** "New quiz" was tapped while it would put aside scores or typed questions. */
  const [isConfirming, setIsConfirming] = useState(false);
  /** The link this page was opened from, or empty on the visitor's own quiz. */
  const invitation = useRef('');
  const draftNow = useRef(draft);
  const onward = useRef<HTMLButtonElement>(null);
  const choices = useRef<HTMLDivElement>(null);
  /** Set by "Next question": its button is gone, and the keyboard goes to the next answers. */
  const isMovingOn = useRef(false);
  const fullScreen = useGameFullscreen();
  useEarlyTaps();

  useEffect(() => {
    draftNow.current = draft;
  }, [draft]);

  useEffect(() => {
    const first = unpackDraft(stored(STORAGE_KEY)) ?? newDraft();
    draftNow.current = first;
    setDraft(first);

    function read() {
      setIsShowing(false);
      setIsRevealed(false);
      setWriting(null);
      setNotice('');
      setIsConfirming(false);
      setAnswered(readAnswered(stored(ANSWERED_KEY)));
      let scores = readBoards(stored(SCORES_KEY));
      const { hash } = window.location;
      const reply = hash.startsWith(RESULT_PREFIX) ? readResult(hash) : null;
      const quiz = hash.startsWith(QUIZ_PREFIX) ? readQuiz(hash) : null;
      const isLink = hash.startsWith(QUIZ_PREFIX) || hash.startsWith(RESULT_PREFIX);
      setIsDamaged(isLink && !reply && !quiz);
      invitation.current = reply || quiz ? hash : '';
      if (reply) {
        const right = countRight(reply.quiz.items, reply.answers);
        scores = addScore(scores, boardKey(reply.quiz.id), {
          from: reply.from,
          friend: reply.friend,
          answers: reply.answers.join(''),
          right,
          total: reply.quiz.items.length,
        });
        store(SCORES_KEY, JSON.stringify(scores));
        setView({ mode: 'reply', reply });
      } else if (quiz && quiz.id !== draftNow.current.id) {
        setView({ mode: 'guest', quiz });
      } else {
        // The maker who taps their own link in a chat sees their quiz, not the guessing game.
        setView({ mode: 'own' });
      }
      setBoards(scores);
    }
    function onHash() {
      const { hash } = window.location;
      if (hash && !hash.startsWith(QUIZ_PREFIX) && !hash.startsWith(RESULT_PREFIX)) {
        // An anchor such as "Skip to game". Stay, and keep the link for a reload.
        if (invitation.current) history.replaceState(null, '', invitation.current);
        return;
      }
      read();
    }
    /** Another tab wrote the quiz or a score, so that an old tab cannot write over it. */
    function onStorage(event: StorageEvent) {
      if (event.key === STORAGE_KEY) {
        const other = unpackDraft(event.newValue);
        if (other) setDraft(other);
      } else if (event.key === SCORES_KEY) setBoards(readBoards(event.newValue));
      else if (event.key === ANSWERED_KEY) setAnswered(readAnswered(event.newValue));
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
    if (isReady) store(STORAGE_KEY, packDraft(draft));
  }, [draft, isReady]);

  const format = useMemo(() => {
    const numbers = gameNumberFormatter(lang);
    return (value: number) => numbers.format(value);
  }, [lang]);
  const ratio = (right: number, total: number) => (
    <bdi dir="ltr">{`${format(right)} / ${format(total)}`}</bdi>
  );

  const textOf = (item: Item) => (isOwn(item) ? item.text : ui[`q${item.bank}`]);
  const optionsOf = (item: Item) =>
    isOwn(item)
      ? item.options
      : LETTERS.slice(0, BANK_OPTIONS).map((letter) => ui[`q${item.bank}${letter}`]);
  const nameOf = (name: string) => name || ui.friend;
  const verdictOf = (right: number, total: number) =>
    ({ high: ui.high, middle: ui.middle, low: ui.low })[verdict(right, total)];

  // The maker's quiz.
  const isAsking = !draft.isDone && draft.items.length < MAX_QUESTIONS;
  const asked = isReady && isAsking ? nextBank(draft.id, draft.items, draft.passed) : null;
  const mine: Quiz = { id: draft.id, name: draft.name, items: draft.items };
  const isSendable = draft.items.length >= MIN_QUESTIONS;

  // The quiz a guest is answering.
  const guest = view.mode === 'guest' ? view.quiz : null;
  const guestKey = guest ? quizKey(guest) : '';
  const given = guest ? answersOf(answered, guestKey, guest.items) : [];
  const place = isShowing ? given.length - 1 : given.length;
  const isOver = Boolean(guest) && place >= (guest?.items.length ?? 0);
  const guestRight = guest ? countRight(guest.items, given) : 0;

  const isMyReply = view.mode === 'reply' && view.reply.quiz.id === draft.id;
  const hasPlayedReply =
    view.mode === 'reply' &&
    answersOf(answered, quizKey(view.reply.quiz), view.reply.quiz.items).length ===
      view.reply.quiz.items.length;
  const shownBoard = boardKey(view.mode === 'reply' ? view.reply.quiz.id : draft.id);
  /** This browser's number for the guest's quiz, made with the first answer. */
  const guestFrom = () => answered.find((entry) => entry.key === guestKey)?.from ?? randomWord();

  function change(next: Partial<Draft>) {
    setIsConfirming(false);
    setDraft((old) => ({ ...old, ...next }));
  }

  function addItem(item: Item) {
    const items = [...draft.items, item];
    setNotice('');
    change({ items, isDone: items.length >= MAX_QUESTIONS });
  }

  function chooseOwnAnswer(answer: number, clicks: number) {
    // The second click of a double click would answer a question that was not read yet.
    if (clicks > 1 || asked === null) return;
    addItem({ bank: asked, answer });
  }

  function addOwn(event: Submitted) {
    event.preventDefault();
    if (!writing) return;
    const read = readOwn(writing.text, writing.options, writing.answer);
    if ('problem' in read) {
      return setProblem(
        { text: ui.errorQuestion, options: ui.errorOptions, answer: ui.errorTruth }[read.problem],
      );
    }
    if (!fitsInLink(draft.id, [...draft.items, read.item])) return setProblem(ui.tooLong);
    setWriting(null);
    addItem(read.item);
  }

  function startOver() {
    const isAtRisk = draft.items.some(isOwn) || scoresOf(boards, boardKey(draft.id)).length > 0;
    if (isAtRisk && !isConfirming) return setIsConfirming(true);
    setIsConfirming(false);
    setNotice('');
    setWriting(null);
    setDraft(newDraft(draft.name));
  }

  /** Leave another person's link for the visitor's own quiz. */
  function goHome() {
    history.replaceState(null, '', window.location.pathname + window.location.search);
    invitation.current = '';
    setIsDamaged(false);
    setNotice('');
    setView({ mode: 'own' });
  }

  function playReplyQuiz() {
    if (view.mode !== 'reply') return;
    const fragment = quizFragment(view.reply.quiz);
    history.replaceState(null, '', fragment);
    invitation.current = fragment;
    setNotice('');
    setView({ mode: 'guest', quiz: view.reply.quiz });
  }

  function guess(answer: number, clicks: number) {
    if (clicks > 1 || !guest || isShowing) return;
    const answers = [...given, answer];
    const entry = { key: guestKey, answers, from: guestFrom() };
    const kept = keepAnswers(readAnswered(stored(ANSWERED_KEY)), entry);
    store(ANSWERED_KEY, JSON.stringify(kept));
    setAnswered(kept);
    setIsShowing(true);
    setNotice('');
  }

  useEffect(() => {
    if (isShowing) onward.current?.focus({ preventScroll: true });
    else if (isMovingOn.current) {
      isMovingOn.current = false;
      choices.current?.querySelector('button')?.focus({ preventScroll: true });
    }
  }, [isShowing]);

  async function sendQuiz() {
    const quiz = { ...mine, name: cleanName(draft.name.trim()) ?? '' };
    setNotice(await shareResultLines([ui.invite], ui, quizFragment(quiz)));
  }

  async function sendScore() {
    if (!guest) return;
    const name = cleanName(friend.trim()) ?? '';
    const reply = { quiz: guest, friend: name, answers: given, from: guestFrom() };
    const score = `${ui.scoreLine} ${format(guestRight)}/${format(guest.items.length)}`;
    setNotice(await shareResultLines([score], ui, resultFragment(reply)));
  }

  const screen = !isReady
    ? 'starting'
    : view.mode === 'own'
      ? writing
        ? 'writing'
        : isAsking
          ? 'asking'
          : isConfirming
            ? 'confirming'
            : 'ready'
      : view.mode === 'guest' && isOver
        ? 'done'
        : view.mode;
  const screenBefore = useRef(screen);
  useEffect(() => {
    const before = screenBefore.current;
    screenBefore.current = screen;
    if (before === 'starting' || before === screen) return;
    // Only when the focused control went away with the old screen.
    if (document.activeElement && document.activeElement !== document.body) return;
    fullScreen.ref.current?.querySelector<HTMLElement>('[data-focus]')?.focus({
      preventScroll: true,
    });
  }, [screen, fullScreen.ref]);

  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: !isReady
          ? 'starting'
          : view.mode === 'own'
            ? draft.isDone
              ? 'ready'
              : writing
                ? 'writing'
                : 'asking'
            : view.mode,
        count: guest ? guest.items.length : draft.items.length,
        items: guest ? guest.items : draft.items,
        asked,
        answers: view.mode === 'reply' ? view.reply.answers : given,
        right:
          view.mode === 'reply' ? countRight(view.reply.quiz.items, view.reply.answers) : guestRight,
        name: guest ? guest.name : draft.name,
        scores: scoresOf(boards, shownBoard),
        invite: draft.isDone ? quizFragment(mine) : '',
        fullScreen: fullScreen.active,
      } satisfies Record<string, unknown>);
    return () => void delete window.render_game_to_text;
  });

  const scoreboard = (key: string) => {
    const scores = ranked(scoresOf(boards, key));
    if (!scores.length) return null;
    return (
      <section className="quiz-board" aria-label={ui.scoreboard}>
        <h3>{ui.scoreboard}</h3>
        <ol>
          {scores.map((score) => (
            <li key={score.from}>
              <bdi className="quiz-who">{nameOf(score.friend)}</bdi>
              {ratio(score.right, score.total)}
            </li>
          ))}
        </ol>
        <p className="quiz-note">{ui.boardNote}</p>
      </section>
    );
  };

  /** Every question with the true answer, and the answer a friend gave when it was another. */
  const review = (quiz: Quiz, answers: readonly number[]) => (
    <ol className="quiz-review">
      {quiz.items.map((item, at) => {
        const options = optionsOf(item);
        const isRight = answers[at] === item.answer;
        return (
          <li key={at} className={isRight ? 'is-right' : 'is-wrong'}>
            <p dir="auto">{textOf(item)}</p>
            <p className="quiz-picked">
              {isRight ? (
                <IconCheck size={18} aria-label={ui.right} />
              ) : (
                <IconX size={18} aria-label={ui.wrong} />
              )}
              <bdi>{options[answers[at]]}</bdi>
            </p>
            {!isRight && (
              <p className="quiz-truth">
                {ui.truth} <bdi>{options[item.answer]}</bdi>
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );

  const nameField = (value: string, onChange: (name: string) => void) => (
    <label className="quiz-field">
      <span>{ui.yourName}</span>
      <input
        type="text"
        dir="auto"
        autoComplete="off"
        maxLength={MAX_NAME}
        value={value}
        onChange={(event) => onChange(stripUnsafe(event.target.value))}
      />
    </label>
  );

  const ownQuizScreen = writing ? (
    <form className="quiz-card" onSubmit={addOwn}>
      <label className="quiz-field">
        <span>{ui.yourQuestion}</span>
        <input
          type="text"
          dir="auto"
          data-focus
          maxLength={MAX_TEXT}
          value={writing.text}
          onChange={(event) => setWriting({ ...writing, text: event.target.value })}
        />
      </label>
      <p className="quiz-note">{ui.ownHelp}</p>
      {Array.from({ length: MAX_OPTIONS }, (_, at) => (
        <div className="quiz-answer-row" key={at}>
          <input
            type="radio"
            name="quiz-truth"
            aria-label={`${ui.truth} ${format(at + 1)}`}
            checked={writing.answer === at}
            onChange={() => setWriting({ ...writing, answer: at })}
          />
          <input
            type="text"
            dir="auto"
            aria-label={`${ui.answer} ${format(at + 1)}`}
            placeholder={`${ui.answer} ${format(at + 1)}`}
            maxLength={MAX_OPTION}
            value={writing.options[at]}
            onChange={(event) =>
              setWriting({
                ...writing,
                options: writing.options.map((old, i) => (i === at ? event.target.value : old)),
              })
            }
          />
        </div>
      ))}
      {problem && (
        <p className="quiz-problem" role="alert">
          {problem}
        </p>
      )}
      <div className="quiz-row">
        <button className="quiz-button is-main" type="submit">
          <IconPlus size={20} aria-hidden="true" />
          <span>{ui.add}</span>
        </button>
        <button className="quiz-button" type="button" onClick={() => setWriting(null)}>
          <IconArrowBackUp size={20} className="rtl-flip" aria-hidden="true" />
          <span>{ui.back}</span>
        </button>
      </div>
    </form>
  ) : isAsking || !isReady ? (
    <>
      <p className="quiz-note">{ui.makeHint}</p>
      <div className="quiz-card">
        <h2 className="quiz-question" tabIndex={-1} data-focus aria-live="polite">
          {asked === null ? '…' : ui[`q${asked}`]}
        </h2>
        <div className="quiz-options">
          {LETTERS.map((letter, at) => (
            <button
              key={letter}
              type="button"
              className="quiz-option"
              data-option={at}
              data-early-tap="ignore"
              disabled={asked === null}
              onClick={(event) => chooseOwnAnswer(at, event.detail)}
            >
              {asked === null ? '…' : ui[`q${asked}${letter}`]}
            </button>
          ))}
        </div>
      </div>
      <div className="quiz-row">
        <button
          className="quiz-button"
          type="button"
          disabled={asked === null}
          onClick={() => asked !== null && change({ passed: pass(draft.passed, asked) })}
        >
          <IconArrowsShuffle size={20} aria-hidden="true" />
          <span>{ui.other}</span>
        </button>
        <button
          className="quiz-button"
          type="button"
          disabled={!isReady}
          onClick={() => {
            setProblem('');
            setWriting(emptyForm);
          }}
        >
          <IconPencil size={20} aria-hidden="true" />
          <span>{ui.writeOwn}</span>
        </button>
        {draft.items.length > 0 && (
          <button
            className="quiz-button"
            type="button"
            onClick={() => change({ items: draft.items.slice(0, -1) })}
          >
            <IconArrowBackUp size={20} className="rtl-flip" aria-hidden="true" />
            <span>{ui.undo}</span>
          </button>
        )}
      </div>
      {isSendable && (
        <button className="quiz-button is-main" type="button" onClick={() => change({ isDone: true })}>
          <span>{ui.finish}</span>
          <IconArrowRight size={20} className="rtl-flip" aria-hidden="true" />
        </button>
      )}
    </>
  ) : (
    <>
      <div className="quiz-card quiz-ready">
        <h2 tabIndex={-1} data-focus>
          {ui.readyTitle}
        </h2>
        {nameField(draft.name, (name) => change({ name: name.replace(/\s{2,}/g, ' ') }))}
        <button
          className="quiz-button is-main is-big"
          type="button"
          data-early-tap="ignore"
          onClick={() => void sendQuiz()}
        >
          <IconSend size={22} className="rtl-flip" aria-hidden="true" />
          <span>{ui.share}</span>
        </button>
        <p className="quiz-note">{ui.linkNote}</p>
        {notice && (
          <p className="quiz-note" role="status">
            {notice}
          </p>
        )}
      </div>
      {scoreboard(shownBoard) ?? <p className="quiz-note">{ui.noScores}</p>}
      {isConfirming ? (
        <div className="quiz-row">
          <button className="quiz-button is-main" type="button" data-focus onClick={startOver}>
            <IconPencil size={20} aria-hidden="true" />
            <span>{ui.newGame}</span>
          </button>
          <button className="quiz-button" type="button" onClick={() => setIsConfirming(false)}>
            <IconArrowBackUp size={20} className="rtl-flip" aria-hidden="true" />
            <span>{ui.back}</span>
          </button>
        </div>
      ) : (
        <div className="quiz-row">
          {draft.items.length < MAX_QUESTIONS && (
            <button className="quiz-button" type="button" onClick={() => change({ isDone: false })}>
              <IconPlus size={20} aria-hidden="true" />
              <span>{ui.addMore}</span>
            </button>
          )}
          <button
            className="quiz-button"
            type="button"
            onClick={() => change({ items: draft.items.slice(0, -1), isDone: false })}
          >
            <IconArrowBackUp size={20} className="rtl-flip" aria-hidden="true" />
            <span>{ui.undo}</span>
          </button>
          <button className="quiz-button" type="button" onClick={startOver}>
            <IconPencil size={20} aria-hidden="true" />
            <span>{ui.newGame}</span>
          </button>
        </div>
      )}
      <NextGames label={ui.relatedGames} games={next} />
    </>
  );

  const item = guest && !isOver ? guest.items[place] : null;

  const guestScreen =
    guest &&
    (item ? (
      <>
        <p className="quiz-note">{ui.guessHint}</p>
        <div className="quiz-card">
          <h2 className="quiz-question" dir="auto" aria-live="polite">
            {textOf(item)}
          </h2>
          <div className="quiz-options" ref={choices}>
            {optionsOf(item).map((option, at) => {
              const isTrue = isShowing && at === item.answer;
              const isMiss = isShowing && at === given[place] && at !== item.answer;
              return (
                <button
                  key={`${place}:${at}`}
                  type="button"
                  className={`quiz-option${isTrue ? ' is-true' : ''}${isMiss ? ' is-miss' : ''}`}
                  data-option={at}
                  dir="auto"
                  disabled={isShowing}
                  onClick={(event) => guess(at, event.detail)}
                >
                  <span>{option}</span>
                  {isTrue && <IconCheck size={22} aria-hidden="true" />}
                  {isMiss && <IconX size={22} aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>
        <p className="quiz-verdict" role="status">
          {isShowing && (given[place] === item.answer ? ui.right : ui.wrong)}
          {isShowing && given[place] !== item.answer && (
            <span className="sr-only">
              {' '}
              {ui.truth} <bdi>{optionsOf(item)[item.answer]}</bdi>
            </span>
          )}
        </p>
        {isShowing && (
          <button
            ref={onward}
            className="quiz-button is-main"
            type="button"
            onClick={() => {
              isMovingOn.current = true;
              setIsShowing(false);
            }}
          >
            <span>{place + 1 < guest.items.length ? ui.nextQuestion : ui.seeScore}</span>
            <IconArrowRight size={20} className="rtl-flip" aria-hidden="true" />
          </button>
        )}
      </>
    ) : (
      <>
        <div className="quiz-card quiz-ready">
          <p className="quiz-score" tabIndex={-1} data-focus>
            {ratio(guestRight, guest.items.length)}
          </p>
          <p className="quiz-verdict" role="status">
            {verdictOf(guestRight, guest.items.length)}
          </p>
          {nameField(friend, setFriend)}
          <button
            className="quiz-button is-main is-big"
            type="button"
            data-early-tap="ignore"
            onClick={() => void sendScore()}
          >
            <IconSend size={22} className="rtl-flip" aria-hidden="true" />
            <span>{ui.sendScore}</span>
          </button>
          {notice && (
            <p className="quiz-note" role="status">
              {notice}
            </p>
          )}
        </div>
        <button className="quiz-button" type="button" onClick={goHome}>
          <IconPencil size={20} aria-hidden="true" />
          <span>{ui.makeMine}</span>
        </button>
        {review(guest, given)}
        <NextGames label={ui.relatedGames} games={next} />
      </>
    ));

  const replyScreen = view.mode === 'reply' && (
    <>
      <div className="quiz-card quiz-ready">
        <p className="quiz-who-big" dir="auto" tabIndex={-1} data-focus>
          {nameOf(view.reply.friend)}
        </p>
        <p className="quiz-score">
          {ratio(countRight(view.reply.quiz.items, view.reply.answers), view.reply.quiz.items.length)}
        </p>
      </div>
      {scoreboard(shownBoard)}
      {isMyReply || hasPlayedReply || isRevealed ? (
        review(view.reply.quiz, view.reply.answers)
      ) : (
        <div className="quiz-row">
          <button className="quiz-button is-main" type="button" onClick={playReplyQuiz}>
            <span>{ui.playThis}</span>
          </button>
          <button className="quiz-button" type="button" onClick={() => setIsRevealed(true)}>
            <span>{ui.showAnswers}</span>
          </button>
        </div>
      )}
      <button className="quiz-button" type="button" onClick={goHome}>
        <IconPencil size={20} aria-hidden="true" />
        <span>{isMyReply ? ui.backToMine : ui.makeMine}</span>
      </button>
    </>
  );

  return (
    <section
      ref={fullScreen.ref}
      className={`quiz-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.gameName}
    >
      {isDamaged && (
        <p className="quiz-problem" role="alert">
          {ui.badLink}
        </p>
      )}
      <header className="quiz-top">
        <p className="quiz-count">
          {guest
            ? item && ratio(place + 1, guest.items.length)
            : view.mode === 'own' && isAsking && isReady
              ? ratio(draft.items.length + 1, MAX_QUESTIONS)
              : ''}
        </p>
        {guest?.name && (
          <p className="quiz-who-badge" dir="auto">
            {guest.name}
          </p>
        )}
        <button
          className="quiz-full"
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
      {view.mode === 'guest' ? guestScreen : view.mode === 'reply' ? replyScreen : ownQuizScreen}
    </section>
  );
}
