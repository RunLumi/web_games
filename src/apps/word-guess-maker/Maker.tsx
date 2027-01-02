import { useState } from 'react';
import { IconKey, IconPlayerPlay, IconPlus, IconSend } from '@tabler/icons-react';
import { stripUnsafe } from '../../lib/game/clean-text';
import { squaresOf } from '../../lib/game/squares';
import { shareResultLines } from '../../lib/game/share';
import { wordFragment } from './link';
import { cleanHint, MAX_HINT, MAX_LETTERS, MAX_TYPED, readWord } from './rules';

type MakerProps = {
  lang: string;
  ui: Record<string, string>;
  format: (value: number) => string;
  /** The link made from the word, or empty while it is typed. */
  link: string;
  onLink: (link: string) => void;
  onPlay: (fragment: string) => void;
  onDaily: () => void;
};

/** Type a secret word, then send its link. */
export function Maker({ lang, ui, format, link, onLink, onPlay, onDaily }: MakerProps) {
  const [word, setWord] = useState('');
  const [hint, setHint] = useState('');
  const [isWrong, setIsWrong] = useState(false);
  const [notice, setNotice] = useState('');
  const count = squaresOf(word, lang).length;

  function create(event: { preventDefault: () => void }) {
    event.preventDefault();
    const secret = readWord(word, lang);
    const clean = cleanHint(hint.trim());
    if (!secret || clean === null) return setIsWrong(true);
    onLink(wordFragment({ lang, word: secret.word, hint: clean }));
  }

  if (link) {
    return (
      <div className="guess-card">
        <h2 tabIndex={-1} ref={(node) => node?.focus({ preventScroll: true })}>
          {ui.readyTitle}
        </h2>
        <button
          className="guess-button is-main is-big"
          type="button"
          data-early-tap="ignore"
          onClick={async () => setNotice(await shareResultLines([ui.invite], ui, link))}
        >
          <IconSend size={22} className="rtl-flip" aria-hidden="true" />
          <span>{ui.share}</span>
        </button>
        <p className="guess-note">{ui.linkNote}</p>
        {notice && (
          <p className="guess-note" role="status">
            {notice}
          </p>
        )}
        <div className="guess-row">
          <button className="guess-button" type="button" onClick={() => onPlay(link)}>
            <IconPlayerPlay size={20} className="rtl-flip" aria-hidden="true" />
            <span>{ui.tryIt}</span>
          </button>
          <button
            className="guess-button"
            type="button"
            onClick={() => {
              setWord('');
              setHint('');
              onLink('');
              setNotice('');
            }}
          >
            <IconPlus size={20} aria-hidden="true" />
            <span>{ui.newWord}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <form className="guess-card" onSubmit={create}>
        <label className="guess-field">
          <span>{ui.secretWord}</span>
          <input
            type="text"
            className="guess-secret"
            dir="auto"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={MAX_TYPED}
            value={word}
            onChange={(event) => {
              setWord(stripUnsafe(event.target.value));
              setIsWrong(false);
            }}
          />
        </label>
        <p className="guess-count" aria-hidden="true" dir="ltr">
          {format(count)} / {format(MAX_LETTERS)}
        </p>
        <label className="guess-field">
          <span>{ui.hintLabel}</span>
          <input
            type="text"
            dir="auto"
            autoComplete="off"
            maxLength={MAX_HINT}
            value={hint}
            onChange={(event) => setHint(stripUnsafe(event.target.value))}
          />
        </label>
        {isWrong && (
          <p className="guess-problem" role="alert">
            {ui.errorWord}
          </p>
        )}
        <button className="guess-button is-main is-big" type="submit">
          <IconKey size={22} aria-hidden="true" />
          <span>{ui.createLink}</span>
        </button>
      </form>
      <button className="guess-button" type="button" onClick={onDaily}>
        <IconPlayerPlay size={20} className="rtl-flip" aria-hidden="true" />
        <span>{ui.todayWord}</span>
      </button>
    </>
  );
}
