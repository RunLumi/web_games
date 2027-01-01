import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { IconSparkles } from '@tabler/icons-react';
import { MAX_TITLE, ownFragment } from './puzzle';
import { createOwn, shapes, WordError, type Puzzle, type WordProblem, type Words } from './rules';

export type Draft = { title: string; words: string; level: number };
export const emptyDraft: Draft = { title: '', words: '', level: 1 };

type MakerProps = {
  words: Words;
  lang: string;
  ui: Record<string, string>;
  draft: Draft;
  onDraft: (draft: Draft) => void;
  onMade: (link: string) => void;
};

/** The address of a new puzzle. Twenty long words of some scripts are too much for one. */
function linkOf(title: string, puzzle: Puzzle): string {
  try {
    return ownFragment({ title, puzzle });
  } catch {
    throw new WordError({ reason: 'room' });
  }
}

/** A form for someone's own words. */
export function Maker({ words, lang, ui, draft, onDraft, onMade }: MakerProps) {
  const [problem, setProblem] = useState<WordProblem | null>(null);
  const first = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => first.current?.focus({ preventScroll: true }), []);
  const change = (part: Partial<Draft>) => {
    setProblem(null);
    onDraft({ ...draft, ...part });
  };

  function make(event: SyntheticEvent) {
    event.preventDefault();
    try {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      const texts = draft.words.split(/[\n,;،、，]/u);
      const puzzle = createOwn(texts, draft.level, seed, lang, words.bag);
      onMade(linkOf(draft.title.trim(), puzzle));
    } catch (error) {
      if (!(error instanceof WordError)) throw error;
      setProblem(error.problem);
      first.current?.focus();
    }
  }

  const says: Record<WordProblem['reason'], string> = {
    few: ui.errorFew,
    many: ui.errorMany,
    length: ui.errorLength,
    room: ui.errorRoom,
  };
  return (
    <form className="seek-maker" onSubmit={make}>
      <div className="seek-field">
        <label htmlFor="seek-title">{ui.titleLabel}</label>
        <input
          id="seek-title"
          type="text"
          dir="auto"
          maxLength={MAX_TITLE}
          value={draft.title}
          onChange={(event) => change({ title: event.target.value })}
        />
      </div>
      <div className="seek-field">
        <label htmlFor="seek-words">{ui.words}</label>
        <textarea
          id="seek-words"
          ref={first}
          dir="auto"
          rows={9}
          maxLength={4_000}
          spellCheck
          autoCapitalize="off"
          value={draft.words}
          aria-describedby="seek-words-help"
          aria-invalid={problem !== null}
          onChange={(event) => change({ words: event.target.value })}
        />
      </div>
      <p id="seek-words-help">{ui.wordsHelp}</p>
      <p className="seek-problem" role="alert">
        {problem && says[problem.reason]} {problem?.text && <bdi>{problem.text}</bdi>}
      </p>
      <div className="seek-choices" role="group" aria-label={ui.level}>
        {shapes.map(({ level }, index) => (
          <button
            key={level}
            type="button"
            data-level-choice={level}
            aria-pressed={draft.level === index}
            onClick={() => change({ level: index })}
          >
            {ui[level]}
          </button>
        ))}
      </div>
      <button className="seek-button is-main" type="submit">
        <IconSparkles size={20} aria-hidden="true" />
        <span>{ui.makePuzzle}</span>
      </button>
      <p>{ui.linkNote}</p>
    </form>
  );
}
