import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** Written by the build, read by `pack.mjs` and `verify.mjs`, and never deployed. */
const recordFile = '.astro/game-styles.json';
const GAME_VIEW = /\/src\/apps\/([a-z0-9-]+)\/View\.astro$/;
const STYLESHEET = /<link rel="stylesheet" href="([^"]+)">/g;

/** The stylesheets each game view brings, as paths on the site. */
export function recordedStyles(bundle, base) {
  return Object.fromEntries(
    Object.values(bundle).flatMap((chunk) => {
      const slug = chunk.type === 'chunk' && chunk.facadeModuleId?.match(GAME_VIEW)?.[1];
      if (!slug) return [];
      return [[slug, [...(chunk.viteMetadata?.importedCss ?? [])].map((file) => `${base}/${file}`)]];
    }),
  );
}

/**
 * Vite plugin. One page file renders every game, so Astro links the styles of all games on every
 * page. Only the build knows which game a stylesheet belongs to; this writes it down.
 */
export function recordGameStyles(base) {
  return {
    name: 'record-game-styles',
    generateBundle(_options, bundle) {
      const styles = recordedStyles(bundle, base);
      // The browser build has no game views.
      if (Object.keys(styles).length === 0) return;
      mkdirSync(dirname(recordFile), { recursive: true });
      writeFileSync(recordFile, JSON.stringify(styles, null, 2) + '\n');
    },
  };
}

export const readGameStyles = () => JSON.parse(readFileSync(recordFile, 'utf8'));

const ownStyles = (slug, styles) => (Object.hasOwn(styles, slug) ? styles[slug] : []);

export const linkedStyles = (html) => [...html.matchAll(STYLESHEET)].map((match) => match[1]);

/** The stylesheets on a page that belong to a game. */
export function linkedGameStyles(html, styles) {
  const known = new Set(Object.values(styles).flat());
  return linkedStyles(html).filter((href) => known.has(href));
}

/** Drops the styles of every other game. A stylesheet no game is known to own stays. */
export function keepOwnStyles(html, slug, styles) {
  const own = new Set(ownStyles(slug, styles));
  const others = new Set(linkedGameStyles(html, styles).filter((href) => !own.has(href)));
  return html.replace(STYLESHEET, (link, href) => (others.has(href) ? '' : link));
}
