import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import {
  categoryIds,
  defaultLocale,
  isCategoryId,
  requiredGameLocaleIds,
  reservedSlugs,
} from '../src/lib/model.ts';

export function createApp(
  root,
  slug,
  category,
  fixture = 0,
  extraLocales = requiredGameLocaleIds.filter((lang) => lang !== defaultLocale),
) {
  if (
    !slug ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
    reservedSlugs.has(slug) ||
    !isCategoryId(category)
  ) {
    throw new Error(
      `Expected a new lowercase slug and category (${categoryIds.join('|')}). Example: npm run new -- photo-cropper images`,
    );
  }
  const dir = root + '/src/apps/' + slug;
  if (existsSync(dir)) throw new Error('App already exists: ' + slug);
  mkdirSync(dir + '/locales', { recursive: true });

  function write(name, content) {
    writeFileSync(dir + '/' + name, content.trim() + '\n', { flag: 'wx' });
  }

  function makeCopy(lang) {
    const label = fixture ? `${lang} fixture ${fixture}` : 'TODO';
    return {
      name: label,
      categoryName: fixture ? `${lang} ${category} games` : 'TODO',
      title: fixture ? `${label} browser game` : 'TODO',
      summary: fixture ? `Summary for ${label}.` : 'TODO',
      description: fixture ? `Description for ${label} running locally in your browser.` : 'TODO',
      keywords: fixture ? `${lang} fixture ${category} ${fixture}` : 'TODO',
      steps: [
        fixture ? `Start ${label}.` : 'TODO',
        fixture ? `Play a round of ${label}.` : 'TODO',
        fixture ? `Finish the round and review the result.` : 'TODO',
      ],
      example: fixture ? `Worked example for ${label}.` : 'TODO',
      faqs: [
        {
          q: fixture ? `How does ${label} work?` : 'TODO',
          a: fixture ? `${label} runs entirely inside your browser tab.` : 'TODO',
        },
      ],
      ui: {
        prompt: fixture ? `Ready: ${label}` : 'TODO',
        start: fixture ? 'Start round' : 'TODO',
        playing: fixture ? `Playing ${label}` : 'TODO',
        finish: fixture ? 'Finish round' : 'TODO',
        fullscreen: fixture ? 'Full screen' : 'TODO',
        relatedGames: fixture ? 'Related games' : 'TODO',
      },
    };
  }

  const meta = {
    kind: 'game',
    published: !!fixture,
    translationStatus: 'machine-draft',
    category,
    tags: [category, slug.split('-')[0]],
    order: 1000 + fixture,
    icon: 'device-gamepad-2',
  };

  write(
    'meta.ts',
    `import type { Meta } from '../../lib/model';

export default ${JSON.stringify(meta, null, 2)} satisfies Meta;`,
  );

  write(
    'DESIGN.md',
    fixture
      ? `# ${slug} — ${category} fixture design\n\n## Visual identity\nSynthetic ${category} art direction for ${slug}; this fixture does not count as product art direction.\n\n## Full-screen\nThe scaffold exposes a full-screen toggle and a CSS viewport fallback.`
      : `# ${slug} — design system\n\n## Unique visual direction\nTODO: define an original look for this game's mechanic and audience. Do not copy another game's art or trade dress.\n\n## Palette and type\nTODO: record distinct colors, typography and non-color cues.\n\n## Board, motion and sound\nTODO: describe touch targets, full-screen behavior, reduced motion and sound.\n\n## Accessibility and localization\nTODO: define icon use, contrast, keyboard support and the visual effect of RTL layouts.`,
  );

  const localeList = [defaultLocale, ...extraLocales.filter((l) => l !== defaultLocale)];
  for (const lang of localeList) {
    write(`locales/${lang}.json`, JSON.stringify(makeCopy(lang), null, 2));
  }

  write(
    'View.astro',
    `---
import App from './App';
import type { AppProps as Props } from '../../lib/model';
---

<App lang={Astro.props.lang} ui={Astro.props.ui} common={Astro.props.common} next={Astro.props.next} client:load />`,
  );

  write(
    'App.tsx',
    `import { useEffect, useState } from 'react';
import { IconArrowsMaximize, IconArrowsMinimize } from '@tabler/icons-react';
import { NextGames } from '../../lib/game/next-games';
import { platform } from '../../lib/game/platform';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import type { AppProps } from '../../lib/model';

export default function App({ ui, next }: AppProps) {
  const [playing, setPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const fullScreen = useGameFullscreen();
  useEarlyTaps();

  useEffect(() => {
    void platform.gameReady();
    return () => {
      void platform.gameplayStop();
    };
  }, []);

  function startRound() {
    setPlaying(true);
    setFinished(false);
    void platform.gameplayStart();
  }

  function finishRound() {
    setPlaying(false);
    setFinished(true);
    void platform.gameplayStop();
  }

  return (
    <section
      ref={fullScreen.ref}
      className={fullScreen.fallback ? 'game-fullscreen-fallback' : ''}
      aria-live="polite"
    >
      <p>{playing ? ui.playing : ui.prompt}</p>
      {playing ? (
        <button type="button" onClick={finishRound}>{ui.finish}</button>
      ) : (
        <button type="button" onClick={startRound}>{ui.start}</button>
      )}
      <button
        className="icon-btn"
        type="button"
        data-fullscreen-toggle
        aria-label={ui.fullscreen}
        title={ui.fullscreen}
        aria-pressed={fullScreen.active}
        onClick={() => void fullScreen.toggle()}
      >
        {fullScreen.active ? <IconArrowsMinimize aria-hidden="true" /> : <IconArrowsMaximize aria-hidden="true" />}
      </button>
      {finished && <NextGames label={ui.relatedGames} games={next} />}
    </section>
  );
}`,
  );
}
