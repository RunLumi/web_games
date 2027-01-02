import { useEffect, useRef, useState } from 'react';
import { IconArrowRight, IconBulb, IconSend } from '@tabler/icons-react';
import { stripUnsafe } from '../../lib/game/clean-text';
import { isRightToLeft } from '../../lib/game/letters';
import { shareResultLines } from '../../lib/game/share';
import {
  marksGrid,
  MAX_TRIES,
  MAX_TYPED,
  readWord,
  replay,
  triedLetters,
  type Mark,
  type Secret,
} from './rules';

type RoundProps = {
  ui: Record<string, string>;
  format: (value: number) => string;
  /** The language that decides the squares. */
  lang: string;
  secret: Secret;
  hint: string;
  guesses: readonly string[];
  onGuess: (guesses: string[]) => void;
  /** The first line of a shared result, and the part of the link that opens the same word. */
  shareTitle: string;
  fragment: string;
};

export function Round(props: RoundProps) {
  const { ui, format, lang, secret, hint, guesses, onGuess } = props;
  const [typed, setTyped] = useState('');
  const [isWrong, setIsWrong] = useState(false);
  const [isHintOpen, setIsHintOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const result = useRef<HTMLDivElement>(null);
  const round = replay(secret, guesses, lang);
  const size = secret.letters.length;
  const markName: Record<Mark, string> = {
    correct: ui.correct,
    present: ui.present,
    absent: ui.absent,
  };
  const isOver = round.status !== 'playing';
  const wasOver = useRef(isOver);
  const board = useRef<HTMLOListElement>(null);

  // The button that opened this round is gone, and the keyboard goes to the board.
  useEffect(() => {
    if (document.activeElement === document.body) board.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (isOver && !wasOver.current) result.current?.focus({ preventScroll: true });
    wasOver.current = isOver;
  }, [isOver]);

  function guess(event: { preventDefault: () => void }) {
    event.preventDefault();
    const read = readWord(typed, lang);
    if (!read || read.letters.length !== size) return setIsWrong(true);
    setTyped('');
    onGuess([...round.guesses, read.word]);
  }

  async function share() {
    const score = round.status === 'won' ? format(round.rows.length) : '✕';
    const lines = [`${props.shareTitle} ${score}/${format(MAX_TRIES)}`, marksGrid(round.rows)];
    setNotice(await shareResultLines(lines, ui, props.fragment));
  }

  const blank = Array.from({ length: size }, () => '');

  return (
    <>
      <ol
        className="guess-board"
        ref={board}
        tabIndex={-1}
        dir={isRightToLeft(secret.word) ? 'rtl' : 'ltr'}
        style={{ '--letters': size } as Record<string, number>}
        aria-label={ui.gameName}
      >
        {Array.from({ length: MAX_TRIES }, (_, at) => {
          const row = round.rows[at];
          return (
            <li key={at} aria-hidden={row ? undefined : true}>
              {(row?.letters ?? blank).map((letter, place) => (
                <span key={place} className={`guess-tile${row ? ` is-${row.marks[place]}` : ''}`}>
                  <bdi>{letter}</bdi>
                  {row && <span className="sr-only">, {markName[row.marks[place]]}.</span>}
                </span>
              ))}
            </li>
          );
        })}
      </ol>
      <p className="sr-only" role="status">
        {round.rows.length > 0 && `${format(round.rows.length)}. `}
        {round.rows
          .at(-1)
          ?.letters.map((letter, at) => `${letter}, ${markName[round.rows.at(-1)!.marks[at]]}.`)
          .join(' ')}
      </p>

      {!isOver && (
        <form className="guess-form" onSubmit={guess}>
          <label className="guess-field">
            <span>
              {ui.yourGuess} · {ui.wrongLength} {format(size)}
            </span>
            <input
              type="text"
              className="guess-secret"
              dir="auto"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              maxLength={MAX_TYPED}
              value={typed}
              onChange={(event) => {
                setTyped(stripUnsafe(event.target.value));
                setIsWrong(false);
              }}
            />
          </label>
          <button className="guess-button is-main" type="submit">
            <span>{ui.guess}</span>
            <IconArrowRight size={20} className="rtl-flip" aria-hidden="true" />
          </button>
          {isWrong && (
            <p className="guess-problem" role="alert">
              {ui.wrongLength} {format(size)}
            </p>
          )}
          <p className="guess-note">
            {ui.triesLeft}: {format(MAX_TRIES - round.rows.length)}
          </p>
        </form>
      )}

      {hint &&
        (isHintOpen ? (
          <p
            className="guess-hint"
            dir="auto"
            tabIndex={-1}
            ref={(node) => node?.focus({ preventScroll: true })}
          >
            {hint}
          </p>
        ) : (
          <button className="guess-button" type="button" onClick={() => setIsHintOpen(true)}>
            <IconBulb size={20} aria-hidden="true" />
            <span>{ui.hint}</span>
          </button>
        ))}

      {isOver && (
        <div className="guess-card" tabIndex={-1} ref={result}>
          <p className="guess-verdict">
            {round.status === 'won' ? ui.solved : `${ui.wordWas} `}
            {round.status === 'lost' && <bdi>{secret.word}</bdi>}
          </p>
          <button className="guess-button is-main is-big" type="button" onClick={() => void share()}>
            <IconSend size={22} className="rtl-flip" aria-hidden="true" />
            <span>{ui.share}</span>
          </button>
          {notice && (
            <p className="guess-note" role="status">
              {notice}
            </p>
          )}
        </div>
      )}

      {round.rows.length > 0 && !isOver && (
        <ul className="guess-tried" aria-hidden="true">
          {triedLetters(round.rows).map(([letter, mark]) => (
            <li key={letter} className={`guess-tile is-${mark}`}>
              <bdi>{letter}</bdi>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
