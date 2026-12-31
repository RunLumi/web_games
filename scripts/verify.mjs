import { parse } from 'parse5';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import {
  abs,
  base,
  defaultLocale,
  directories,
  getLocale,
  isLocaleId,
  localeSitemapPath,
  ogImagePath,
  origin,
  relatedLimit,
  showsDraftNotice,
  url,
} from '../src/lib/model.ts';
import { earlyTapScript } from '../src/lib/game/early-taps.ts';
import { linkedStyles, readGameStyles } from './game-styles.mjs';
import { moduleGraph } from './preload.mjs';

const read = (path) => readFileSync(path, 'utf8').replace(/\r\n/gu, '\n');
const hasSiteLocale = (lang) =>
  existsSync(`src/i18n/ui/${lang}.json`) && existsSync(`src/i18n/categories/${lang}.json`);
const dist = 'dist' + base;
const previews = new Set();
/** A link preview is a PNG of the size its page declares. */
function assertPreview(file) {
  if (previews.has(file)) return;
  const png = readFileSync(file);
  assert.equal(png.toString('latin1', 1, 4), 'PNG', file);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630], file);
  previews.add(file);
}
const analyticsScript = read(`${dist}/landing-analytics.js`);
assert(analyticsScript.includes('G-V8Y0WNBFML'), 'site analytics asset uses the shared measurement ID');
assert(
  analyticsScript.includes('location.pathname') &&
    !analyticsScript.includes('location.search') &&
    !analyticsScript.includes('location.hash'),
  'analytics page URLs omit query and fragment values',
);
assert(
  analyticsScript.includes('globalPrivacyControl === true') &&
    analyticsScript.includes("navigator.doNotTrack === '1'") &&
    analyticsScript.includes("window.doNotTrack === '1'"),
  'site analytics honors Global Privacy Control and Do Not Track',
);
assert(
  analyticsScript.includes('allow_google_signals: false') &&
    analyticsScript.includes('allow_ad_personalization_signals: false'),
  'site analytics disables Google Signals and ad personalization',
);
const siteHeaders = read('scripts/headers');
assert(
  siteHeaders.includes('https://www.googletagmanager.com') &&
    siteHeaders.includes('https://www.google-analytics.com') &&
    siteHeaders.includes('https://*.google-analytics.com') &&
    siteHeaders.includes('https://*.google.com'),
  'site CSP allows Google Analytics',
);
assert(
  !siteHeaders.includes('doubleclick') && !siteHeaders.includes('googlesyndication'),
  'site CSP excludes Google Ads collection endpoints',
);
assert(
  siteHeaders.includes('Cache-Control: public, max-age=0, must-revalidate, no-transform'),
  'site HTML prevents unconfigured edge script injection',
);
// Rules add up, so without the detach line hashed files would inherit no-transform and be sent uncompressed.
// Not immutable: the rule also covers a missing file's 404, which must not stay in a browser for a year.
assert.match(
  siteHeaders,
  /^\/webgames\/_astro\/\*\n {2}! Cache-Control\n {2}Cache-Control: public, max-age=3600, stale-while-revalidate=31536000$/m,
  'hashed scripts and styles can be compressed, and a missing one is asked for again',
);
const earlyTapHash = createHash('sha256').update(earlyTapScript).digest('base64');
const expected = new Set();
const titles = new Set();
const descriptions = new Set();
const links = new Map();
const icons = new Set();
const allPages = new Set();
const designTitles = new Set();
const designVisualIdentities = new Set();
const checkedDesigns = new Set();
const expectedLocalesByPath = new Map();
const localePages = new Map();

function localAssetFile(ref, baseUrl) {
  const target = new URL(ref, baseUrl);
  if (target.origin !== origin || !target.pathname.startsWith(base + '/')) return null;
  const file = 'dist' + decodeURIComponent(target.pathname);
  return existsSync(file) && statSync(file).isFile() ? file : null;
}

function fileBytes(files) {
  return [...files].reduce((total, file) => total + statSync(file).size, 0);
}

const gameStyles = readGameStyles();
// The 404 page shows no game, so it links the site's own styles only.
const siteStyles = linkedStyles(read(dist + '/404.html'));
assert(siteStyles.length > 0, 'the site styles are missing');
const scripts = new Map();
function readScript(path) {
  if (!scripts.has(path)) scripts.set(path, read('dist' + path));
  return scripts.get(path);
}

const wrangler = JSON.parse(read('wrangler.jsonc'));
assert.deepEqual(
  wrangler.routes.map((r) => r.pattern),
  ['runlumi.app/webgames', 'runlumi.app/webgames/*'],
);
assert.equal(wrangler.assets.directory, './dist');
assert.equal(wrangler.assets.html_handling, 'drop-trailing-slash');
assert.deepEqual(readdirSync('dist').sort(), ['_headers', 'webgames']);

// 1. Verify Sitemap Index and discover active locales
const sitemapIndexXml = read(dist + '/sitemap.xml');
assert(sitemapIndexXml.includes('<sitemapindex'), 'Root sitemap.xml must be a sitemapindex');
const sitemapLocs = [...sitemapIndexXml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
assert(sitemapLocs.length > 0, 'Sitemap index must reference at least one locale sitemap');

const activeLocales = sitemapLocs.map((loc) => {
  const pathname = new URL(loc).pathname;
  const match = pathname.match(/^\/webgames\/sitemaps\/([a-z0-9-]+)\.xml$/);
  assert(match && isLocaleId(match[1]), 'Invalid locale sitemap URL: ' + loc);
  assert.equal(loc, abs(localeSitemapPath(match[1])), 'Unexpected sitemap URL format: ' + loc);
  return match[1];
});
assert(activeLocales.includes(defaultLocale), 'Default English locale must be active');

// 2. Build expected canonical path -> locale map across all active locales
for (const lang of activeLocales) {
  const cards = JSON.parse(read(dist + '/catalog-' + lang + '.json'));
  const sections = directories(cards).filter((section) => hasSiteLocale(lang) || !section.category);
  const paths = [...sections.map((s) => s.path), ...cards.map((c) => c.slug)];
  localePages.set(lang, { cards, paths, sections });

  const localeXml = read(dist + '/sitemaps/' + lang + '.xml');
  const xmlLocs = new Set([...localeXml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]));
  const expectedLocs = new Set(paths.map((p) => abs(url(lang, p))));
  assert.deepEqual(xmlLocs, expectedLocs, `Locale sitemap differs from catalog for ${lang}`);

  for (const t of cards) icons.add(t.icon);
  for (const p of paths) {
    allPages.add(abs(url(lang, p)));
    const list = expectedLocalesByPath.get(p) ?? [];
    list.push(lang);
    expectedLocalesByPath.set(p, list);
  }
}

// 3. Validate every generated HTML page across every active locale
for (const lang of activeLocales) {
  const locale = getLocale(lang);
  const { cards, paths, sections } = localePages.get(lang);
  const gameSlugs = new Set(cards.map((game) => game.slug));
  const gameUrls = new Set(cards.map((game) => abs(url(lang, game.slug))));

  for (const path of paths) {
    const canonical = abs(url(lang, path));
    assert(!expected.has(canonical), 'Duplicate path ' + canonical);
    expected.add(canonical);

    const html = read('dist' + url(lang, path) + '/index.html');
    const nodes = [];
    function visit(node) {
      if (node.tagName) {
        nodes.push({
          tag: node.tagName,
          attrs: Object.fromEntries(node.attrs.map((a) => [a.name, a.value])),
          text: node.childNodes[0]?.value,
        });
      }
      node.childNodes?.forEach(visit);
    }
    visit(parse(html));

    const one = (tag, key, value) => {
      const found = nodes.filter((n) => n.tag === tag && (!key || n.attrs[key] === value));
      assert.equal(found.length, 1, canonical + ' needs one ' + (value || tag));
      return found[0];
    };

    const csp = one('meta', 'http-equiv', 'content-security-policy').attrs.content;
    assert(
      csp.includes('https://www.googletagmanager.com'),
      canonical + ' CSP must allow the documented Google Analytics loader',
    );
    assert(
      csp.includes("connect-src 'self' https://*.google-analytics.com https://*.google.com") &&
        csp.includes(
          "img-src 'self' blob: data: https://www.googletagmanager.com https://*.google-analytics.com",
        ),
      canonical + ' CSP must allow standard Google Analytics collection endpoints',
    );
    assert(
      !html.includes('static.cloudflareinsights.com'),
      canonical + ' must not embed an undisclosed analytics beacon',
    );

    const islandScripts = nodes
      .filter((n) => n.tag === 'astro-island')
      .flatMap((n) => [n.attrs['component-url'], n.attrs['renderer-url']].filter(Boolean));
    assert.deepEqual(
      new Set(
        nodes
          .filter((n) => n.tag === 'link' && n.attrs.rel === 'modulepreload')
          .map((n) => n.attrs.href),
      ),
      new Set(moduleGraph(islandScripts, readScript)),
      canonical + ' must preload every script its island needs before the first tap works',
    );

    one('h1');
    if (hasSiteLocale(lang) && !gameSlugs.has(path)) {
      assert(
        nodes.some(
          (n) => n.tag === 'time' && n.attrs.datetime && !Number.isNaN(Date.parse(n.attrs.datetime)),
        ),
        canonical + ' missing valid <time datetime> build timestamp',
      );
    }
    const htmlNode = one('html');
    assert.equal(htmlNode.attrs.lang, locale.code, canonical + ' wrong <html lang>');
    assert.equal(htmlNode.attrs.dir, locale.dir, canonical + ' wrong <html dir>');
    assert.equal(
      htmlNode.attrs['data-adsense'],
      locale.adsense ? 'eligible' : 'excluded',
      canonical + ' wrong AdSense gate',
    );
    if (!locale.adsense) {
      assert(
        !html.includes('googlesyndication') && !html.includes('adsbygoogle'),
        'Tier 4 page must never include AdSense scripts: ' + canonical,
      );
    }

    assert.equal(one('link', 'rel', 'canonical').attrs.href, canonical);
    assert.equal(one('meta', 'property', 'og:url').attrs.content, canonical);
    assert.equal(one('meta', 'property', 'og:locale').attrs.content, locale.ogLocale);

    const expectedAlternates = expectedLocalesByPath.get(path);
    for (const altLang of expectedAlternates) {
      const altCode = getLocale(altLang).code;
      assert.equal(
        one('link', 'hreflang', altCode).attrs.href,
        abs(url(altLang, path)),
        `${canonical} missing reciprocal hreflang=${altCode}`,
      );
    }
    const xDefaultLocale = expectedAlternates.includes(defaultLocale)
      ? defaultLocale
      : expectedAlternates[0];
    assert.equal(
      one('link', 'hreflang', 'x-default').attrs.href,
      abs(url(xDefaultLocale, path)),
      `${canonical} wrong x-default`,
    );

    const title = one('title').text;
    const desc = one('meta', 'name', 'description').attrs.content;
    assert.equal(title.split(' | Lumi').length, 2, `${canonical} must name the brand once: ${title}`);
    assert(title && !titles.has(lang + '\0' + title), 'Repeated title in ' + lang + ': ' + title);
    assert(
      desc && !descriptions.has(lang + '\0' + desc),
      'Repeated description in ' + lang + ': ' + desc,
    );
    assert(!html.includes('noindex') && !html.includes('TODO'), canonical);

    const image = one('meta', 'property', 'og:image').attrs.content;
    assert.equal(image, abs(ogImagePath(path, lang)), canonical + ' has the wrong link preview');
    assertPreview('dist' + new URL(image).pathname);

    titles.add(lang + '\0' + title);
    descriptions.add(lang + '\0' + desc);

    const graph = JSON.parse(one('script', 'type', 'application/ld+json').text)['@graph'];
    assert.equal(graph[0].url, canonical);
    assert.equal(graph[0].description, desc);
    assert.equal(graph[0].inLanguage, locale.code);
    assert.equal(graph[1]['@id'], canonical + '#main');

    if (graph[1]['@type'] === 'WebApplication') {
      assert(
        html.includes('class="workbench"') &&
          graph.some((e) => e['@type'] === 'BreadcrumbList') &&
          graph.some((e) => e['@type'] === 'FAQPage'),
        canonical + ' missing workbench, BreadcrumbList, or FAQPage schema',
      );
      const { translationStatus } = (await import(`../src/apps/${path}/meta.ts`)).default;
      assert.equal(
        html.includes('class="translation-status"'),
        showsDraftNotice(lang, translationStatus),
        canonical + ' must show the translation notice on unreviewed translations only',
      );
      const earlyTaps = nodes.find((n) => n.tag === 'script' && n.text === earlyTapScript);
      assert(
        earlyTaps && csp.includes(`'sha256-${earlyTapHash}'`),
        canonical + ' must remember taps made before the game loads, and its CSP must allow it',
      );
      assert(html.includes('data-fullscreen-toggle'), canonical + ' missing full-screen control');
      assert(
        nodes.some(
          (n) => n.tag === 'astro-island' && n.attrs['component-url']?.startsWith(base + '/_astro/App.'),
        ),
        canonical + ' missing App hydration island',
      );
    } else {
      const expectedItems = sections.find((section) => section.path === path)?.items.length ?? 0;
      assert.equal(graph[1].itemListElement.length, expectedItems, canonical + ' wrong item count');
    }

    assert.deepEqual(
      linkedStyles(html),
      [...siteStyles, ...(gameSlugs.has(path) ? gameStyles[path] : [])],
      canonical + ' must load the site styles, those of its own game and no others',
    );

    if (gameSlugs.has(path)) {
      if (!checkedDesigns.has(path)) {
        const designPath = `src/apps/${path}/DESIGN.md`;
        assert(existsSync(designPath), `${path} needs a unique DESIGN.md`);
        const design = read(designPath);
        const heading = design.match(/^#\s+(.+)$/m)?.[1];
        const visualIdentity = design.split('## Visual identity')[1]?.split('\n## ')[0].trim();
        assert(heading && !designTitles.has(heading), `${path} needs its own design-system title`);
        assert(
          visualIdentity && visualIdentity.length > 60 && !designVisualIdentities.has(visualIdentity),
          `${path} needs a distinct visual identity`,
        );
        assert(!design.includes('TODO'), `${path}/DESIGN.md still contains TODO copy`);
        assert(/## Visual identity/i.test(design), `${path}/DESIGN.md needs a visual identity`);
        assert(/## Full-screen/i.test(design), `${path}/DESIGN.md needs a full-screen layout rule`);
        designTitles.add(heading);
        designVisualIdentities.add(visualIdentity);
        checkedDesigns.add(path);
      }
      const scriptFiles = new Set();
      const initialFiles = new Set();
      for (const { tag, attrs } of nodes) {
        if (tag === 'script' && attrs.src) {
          const file = localAssetFile(attrs.src, canonical);
          if (file) {
            scriptFiles.add(file);
            initialFiles.add(file);
          }
        }
        if (tag === 'astro-island') {
          for (const key of ['component-url', 'renderer-url']) {
            const file = attrs[key] && localAssetFile(attrs[key], canonical);
            if (file) {
              scriptFiles.add(file);
              initialFiles.add(file);
            }
          }
        }
        if (tag === 'link' && ['stylesheet', 'preload', 'modulepreload'].includes(attrs.rel)) {
          const file = attrs.href && localAssetFile(attrs.href, canonical);
          if (file) {
            initialFiles.add(file);
            if (attrs.rel === 'modulepreload' || (attrs.rel === 'preload' && attrs.as === 'script')) {
              scriptFiles.add(file);
            }
          }
        }
        if (['img', 'audio', 'video', 'source'].includes(tag) && attrs.src) {
          const file = localAssetFile(attrs.src, canonical);
          if (file) initialFiles.add(file);
        }
      }
      for (const file of [...initialFiles]) {
        if (!file.endsWith('.css')) continue;
        const cssUrl = origin + file.slice('dist'.length);
        const css = read(file);
        for (const match of css.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
          const font = localAssetFile(match[1], cssUrl);
          if (font) initialFiles.add(font);
        }
      }
      const javascriptBytes = fileBytes(scriptFiles);
      const initialBytes = Buffer.byteLength(html) + fileBytes(initialFiles);
      assert(
        javascriptBytes <= 500_000,
        canonical + ` initial JavaScript exceeds 500 KB (${javascriptBytes})`,
      );
      assert(initialBytes <= 3_000_000, canonical + ` initial transfer exceeds 3 MB (${initialBytes})`);
    }

    assert(html.includes('/landing-analytics.js'), canonical + ' must load site analytics');
    const landingNotes = nodes.filter((node) =>
      (node.attrs.class ?? '').split(/\s+/).includes('landing-note'),
    );
    assert.equal(landingNotes.length, 1, canonical + ' must show exactly one site analytics disclosure');

    const linked = [];
    for (const { tag, attrs } of nodes) {
      for (const key of ['href', 'src', 'component-url', 'renderer-url']) {
        const ref = attrs[key];
        if (!ref || ref.startsWith('#') || ref === origin) continue;
        if (tag === 'a' && key === 'href' && ref === 'https://policies.google.com/privacy') continue;
        const target = new URL(ref, canonical);
        assert(
          target.origin === origin &&
            (target.pathname === base || target.pathname.startsWith(base + '/')),
          'Unscoped resource ' + ref,
        );
        if (tag === 'a' && allPages.has(target.href.split('#')[0])) {
          linked.push(target.href.split('#')[0]);
        } else if (!allPages.has(target.href)) {
          assert(existsSync('dist' + target.pathname), canonical + ' missing ' + ref);
        }
      }
    }
    if (gameSlugs.has(path)) {
      const linkedGames = new Set(linked.filter((href) => gameUrls.has(href) && href !== canonical));
      assert(
        linkedGames.size >= Math.min(relatedLimit, gameUrls.size - 1),
        canonical + ` links to only ${linkedGames.size} other game(s)`,
      );
    }
    links.set(canonical, linked);
  }
}

assert.deepEqual(allPages, expected, 'Sitemap differs from catalog');

// 4. Verify zero orphan pages across all active locales
const visited = new Set([abs(url(defaultLocale))]);
for (const href of visited) {
  for (const next of links.get(href) ?? []) visited.add(next);
}
for (const page of allPages) {
  assert(visited.has(page), 'Orphan page ' + page);
}

for (const icon of icons) {
  assert(existsSync(dist + '/icons/' + icon + '.svg'), 'Missing icon ' + icon);
}

const files = readdirSync(dist, { recursive: true }).filter((path) => path.endsWith('.html'));
assert.equal(files.length, allPages.size + 1, 'Unexpected HTML outside catalog and 404');
assert(read(dist + '/404.html').includes('noindex'));

console.log(
  `Verified ${allPages.size} canonical URLs across ${activeLocales.length} locale(s) (${activeLocales.join(', ')}), sitemap index, hreflang reciprocity, RTL/AdSense gates, JSON-LD, links, assets and 404.`,
);
