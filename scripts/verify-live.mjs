import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'parse5';
import { base, directories, getLocale, origin, url } from '../src/lib/model.ts';

const dist = 'dist' + base;
const isSameScriptRun =
  process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

function textContent(node) {
  if (typeof node.value === 'string') return node.value;
  return (node.childNodes ?? []).map(textContent).join('');
}

function elements(node, result = []) {
  if (node.tagName) result.push(node);
  for (const child of node.childNodes ?? []) elements(child, result);
  return result;
}

function attribute(node, name) {
  return node?.attrs?.find((item) => item.name === name)?.value;
}

export function validateLivePage(html, expected) {
  const nodes = elements(parse(html));
  const errors = [];
  const root = nodes.find((node) => node.tagName === 'html');
  if (!root) return ['missing <html>'];

  if (attribute(root, 'lang') !== expected.language) {
    errors.push(`lang=${JSON.stringify(attribute(root, 'lang'))}, expected ${expected.language}`);
  }
  if (attribute(root, 'dir') !== expected.direction) {
    errors.push(`dir=${JSON.stringify(attribute(root, 'dir'))}, expected ${expected.direction}`);
  }

  const titles = nodes.filter((node) => node.tagName === 'title');
  if (titles.length !== 1 || !textContent(titles[0]).trim()) {
    errors.push(`expected one non-empty title, found ${titles.length}`);
  }

  const canonicals = nodes.filter(
    (node) => node.tagName === 'link' && attribute(node, 'rel') === 'canonical',
  );
  if (canonicals.length !== 1 || attribute(canonicals[0], 'href') !== expected.canonical) {
    errors.push(`expected one canonical link to ${expected.canonical}`);
  }

  const notices = nodes.filter(
    (node) =>
      node.tagName === 'p' && (attribute(node, 'class') ?? '').split(/\s+/).includes('landing-note'),
  );
  if (notices.length !== 1) {
    errors.push(`expected one analytics disclosure, found ${notices.length}`);
  } else if (!textContent(notices[0]).includes('Google Analytics')) {
    errors.push('analytics disclosure is missing Google Analytics text');
  }

  const languageNavs = nodes.filter(
    (node) => node.tagName === 'nav' && attribute(node, 'data-language-links') !== undefined,
  );
  if (languageNavs.length !== 1) {
    errors.push(`expected one footer language nav, found ${languageNavs.length}`);
  } else {
    const anchorCount = elements(languageNavs[0]).filter((node) => node.tagName === 'a').length;
    if (anchorCount !== expected.languageLinkCount) {
      errors.push(`footer has ${anchorCount} language links, expected ${expected.languageLinkCount}`);
    }
  }

  return errors;
}

export function discoverLivePages() {
  const sitemap = readFileSync(`${dist}/sitemap.xml`, 'utf8');
  const locales = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => {
    const route = new URL(match[1]).pathname.match(/^\/webgames\/sitemaps\/([a-z0-9-]+)\.xml$/);
    if (!route) throw new Error(`Invalid locale sitemap URL: ${match[1]}`);
    return route[1];
  });
  const pages = new Map();

  for (const lang of locales) {
    const catalogPath = `${dist}/catalog-${lang}.json`;
    if (!existsSync(catalogPath)) throw new Error(`Missing locale catalog: ${catalogPath}`);
    const cards = JSON.parse(readFileSync(catalogPath, 'utf8'));
    const sections = directories(cards).filter(
      (section) =>
        (existsSync(`src/i18n/ui/${lang}.json`) && existsSync(`src/i18n/categories/${lang}.json`)) ||
        !section.category,
    );
    const paths = [...sections.map((section) => section.path), ...cards.map((card) => card.slug)];
    const locale = getLocale(lang);

    for (const route of paths) {
      const canonical = `${origin}${url(lang, route)}`;
      if (pages.has(canonical)) throw new Error(`Duplicate live route: ${canonical}`);
      pages.set(canonical, {
        canonical,
        language: locale.code,
        direction: locale.dir,
        languageLinkCount: locales.length,
      });
    }
  }

  return [...pages.values()];
}

async function checkPage(expected) {
  let lastError = 'request did not start';
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(expected.canonical, {
        headers: { accept: 'text/html' },
        signal: AbortSignal.timeout(15_000),
      });
      if (response.status === 200) {
        if (!(response.headers.get('content-type') ?? '').includes('text/html')) {
          return [`content-type=${JSON.stringify(response.headers.get('content-type'))}`];
        }
        return validateLivePage(await response.text(), expected);
      }

      lastError = `HTTP ${response.status}`;
      if (response.status < 500 && response.status !== 429) break;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
  }

  return [lastError];
}

async function verifyLivePages() {
  const pages = discoverLivePages();
  const failures = [];
  let next = 0;
  let checked = 0;
  const concurrency = 8;

  console.log(`Reading back ${pages.length} production pages across locale, category, and game routes.`);
  await Promise.all(
    Array.from({ length: Math.min(concurrency, pages.length) }, async () => {
      while (true) {
        const index = next++;
        if (index >= pages.length) return;
        const page = pages[index];
        const errors = await checkPage(page);
        if (errors.length) failures.push({ url: page.canonical, errors });
        checked++;
        if (checked % 250 === 0 || checked === pages.length) {
          console.log(`Read back ${checked}/${pages.length}.`);
        }
      }
    }),
  );

  if (failures.length) {
    console.error(`Production readback failed for ${failures.length}/${pages.length} pages.`);
    for (const failure of failures.slice(0, 20)) {
      console.error(`${failure.url}: ${failure.errors.join('; ')}`);
    }
    process.exitCode = 1;
  } else {
    console.log(
      `Production readback passed for ${pages.length} pages: HTTP 200, locale/direction, canonical, one analytics disclosure, and ${pages[0]?.languageLinkCount ?? 0} footer language links.`,
    );
  }
}

if (isSameScriptRun) await verifyLivePages();
