import assert from 'node:assert/strict';
import test from 'node:test';
import { keepOwnStyles, linkedGameStyles, recordedStyles } from '../scripts/game-styles.mjs';

const styles = {
  reversi: ['/webgames/_astro/View.a.css'],
  'sea-battle': ['/webgames/_astro/View.b.css', '/webgames/_astro/View.both.css'],
  mancala: ['/webgames/_astro/View.both.css'],
  unstyled: [],
};
const link = (href: string) => `<link rel="stylesheet" href="${href}">`;
const site = link('/webgames/_astro/Site.css');
const head = [site, ...new Set(Object.values(styles).flat().map(link))].join('');
const page = `<html><head><title>x</title>${head}</head><body></body></html>`;

test('a game page keeps the site styles and its own, in the same order', () => {
  const html = keepOwnStyles(page, 'sea-battle', styles);
  assert.equal(
    html,
    page.replace(link('/webgames/_astro/View.a.css'), ''),
    'only the other game is dropped, and a stylesheet two games share stays for both',
  );
  assert.deepEqual(linkedGameStyles(html, styles), styles['sea-battle']);
  assert.equal(keepOwnStyles(html, 'sea-battle', styles), html, 'packing twice changes nothing');
});

test('directory pages and games without styles load no game styles', () => {
  for (const slug of ['webgames', 'puzzle', 'unstyled', 'constructor']) {
    const html = keepOwnStyles(page, slug, styles);
    assert.deepEqual(linkedGameStyles(html, styles), [], slug);
    assert.ok(html.includes(site), slug);
  }
});

test('a stylesheet no game is known to own stays on every page', () => {
  const shared = link('/webgames/_astro/shared.css');
  const html = page.replace('</head>', shared + '</head>');
  assert.ok(keepOwnStyles(html, 'reversi', styles).includes(shared));
});

test('the build records the styles of each game view and nothing else', () => {
  const chunk = (facadeModuleId: string | null, css: string[]) => ({
    type: 'chunk',
    facadeModuleId,
    viteMetadata: { importedCss: new Set(css) },
  });
  const bundle = {
    a: chunk('/repo/src/apps/reversi/View.astro', ['_astro/View.a.css']),
    b: chunk('/repo/src/apps/unstyled/View.astro', []),
    c: chunk('/repo/src/layouts/Site.astro', ['_astro/Site.css']),
    d: chunk(null, ['_astro/other.css']),
    e: { type: 'asset' },
  };
  assert.deepEqual(recordedStyles(bundle, '/webgames'), {
    reversi: ['/webgames/_astro/View.a.css'],
    unstyled: [],
  });
});
