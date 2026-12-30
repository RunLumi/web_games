import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import sharp from 'sharp';
import { locales } from '../src/lib/i18n/locales.ts';
import {
  abs,
  base,
  defaultLocale,
  getCategory,
  hasOwnOgImage,
  isCategoryId,
  url,
} from '../src/lib/model.ts';
import { draw, fit, typefaceFor } from './og-text.mjs';
import { keepOwnStyles, readGameStyles } from './game-styles.mjs';
import { addModulePreloads } from './preload.mjs';

const read = (file) => readFileSync(file, 'utf8');
const root = 'dist' + base;
copyFileSync('scripts/headers', 'dist/_headers');
mkdirSync(root + '/og', { recursive: true });

// Link preview pictures, one for each page of a language that has its own (see hasOwnOgImage). Pages in the
// other languages point to the English picture, so languages and games do not multiply the files without bound.
const artwork = read(root + '/brand/lumi-fulltext.svg').replace(/<svg[^>]*>|<\/svg>/g, '');

/** Each picture with the first page that uses it. */
function previewPages(lang) {
  const games = new Map(
    JSON.parse(read(`${root}/catalog-${lang}.json`)).map((game) => [abs(url(lang, game.slug)), game]),
  );
  const pages = new Map();
  for (const [, href] of read(`${root}/sitemaps/${lang}.xml`).matchAll(/<loc>(.*?)<\/loc>/g)) {
    const html = read('dist' + new URL(href).pathname + '/index.html');
    const image = html.match(/<meta property="og:image" content="([^"]+)"/)[1];
    const file = 'dist' + new URL(image).pathname;
    if (!pages.has(file)) pages.set(file, { file, lang, href, html, game: games.get(href) });
  }
  return [...pages.values()];
}

function iconFor({ lang, href, game }) {
  if (game) return game.icon;
  const path = href.slice(abs(url(lang)).length + 1);
  const category = path.startsWith('category/') ? path.split('/')[1] : '';
  return isCategoryId(category) ? getCategory(category).icon : 'device-gamepad-2';
}

/** Text at the largest size that fits, or a build error: a picture must never show cut or tiny text. */
function mustFit(text, typeface, options) {
  const block = fit(text, typeface, options);
  if (!block) throw new Error(`Too long for a link preview (${options.lang}): ${text}`);
  return block;
}

/** The name and the summary, centred together between the header and the rule above the address. */
function headline(name, summary, typeface, lang) {
  const wide = { lang, width: 770 };
  const title =
    fit(name, typeface, { ...wide, lines: 1, max: 88, min: 72, bold: true }) ??
    mustFit(name, typeface, { ...wide, lines: 2, max: 72, min: 48, bold: true });
  const text = mustFit(summary, typeface, { ...wide, lines: 3, max: 33, min: 26 });
  const height = ({ size, lines }, spacing) => size * (0.72 + spacing * (lines.length - 1));
  const gap = 46;
  const titleTop = 312 - (height(title, 1.08) + gap + height(text, 1.35)) / 2;
  const textTop = titleTop + height(title, 1.08) + gap;
  const place = ({ size, lines }, top, spacing, bold) =>
    lines.map((line, i) =>
      draw(line, typeface, { x: 80, y: top + size * (0.72 + spacing * i), size, bold }),
    );
  return [...place(title, titleTop, 1.08, true), ...place(text, textTop, 1.35, false)].join('');
}

async function render(page) {
  const graph = JSON.parse(page.html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])[
    '@graph'
  ];
  const typeface = typefaceFor(page.lang);
  const icon = read(`node_modules/@tabler/icons/icons/outline/${iconFor(page)}.svg`)
    .replace('currentColor', '#006093')
    .replace('width="24"', 'width="128"')
    .replace('height="24"', 'height="128"');
  const siteName = JSON.parse(read(`src/i18n/ui/${page.lang}.json`)).site.brandSuffix;
  const label = mustFit(siteName, typeface, {
    lang: page.lang,
    width: 780,
    lines: 1,
    max: 38,
    min: 28,
    bold: true,
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="#f4f0e8"/>
    <g transform="translate(60 40) scale(.2)">${artwork}</g>
    <path d="M270 70v46 M80 480h1040" stroke="#c8d0de" stroke-width="2"/>
    ${draw(label.lines[0], typeface, { x: 300, y: 106, size: label.size, bold: true })}
    <path fill="#ffffff" stroke="#c8d0de" stroke-width="2" d="M896 204h178l46 46v178H896Z"/>
    <path fill="#e4f3fc" d="M1074 204v46h46Z"/>
    <g transform="translate(944 252)">${icon}</g>
    ${headline(graph[1].name, page.game?.summary ?? graph[0].description, typeface, page.lang)}
    ${draw('runlumi.app/webgames', typeface, { x: 80, y: 557, size: 32, bold: true })}
  </svg>`;
  // Flat colours: 32 keep smooth edges and the exact logo colours at half the size; with 16 the logo turns grey.
  await sharp(Buffer.from(svg))
    .png({ palette: true, effort: 1, colours: 32, dither: 0 })
    .toFile(page.file);
}

const previewLocales = locales
  .map(({ id }) => id)
  .filter((id) => id === defaultLocale || hasOwnOgImage(id));
for (const lang of previewLocales.filter(hasOwnOgImage))
  mkdirSync(`${root}/og/${lang}`, { recursive: true });
const previews = previewLocales.flatMap(previewPages);
for (let i = 0; i < previews.length; i += 8) {
  await Promise.all(previews.slice(i, i + 8).map(render));
}
console.log(`Generated ${previews.length} link preview images in ${previewLocales.length} languages.`);

const modules = new Map();
const readModule = (path) => {
  if (!modules.has(path)) modules.set(path, read('dist' + path));
  return modules.get(path);
};
const gameStyles = readGameStyles();
let packedPages = 0;
for (const name of readdirSync(root, { recursive: true })) {
  if (!name.endsWith('.html')) continue;
  const html = read(root + '/' + name);
  // A game page is <slug>/index.html, below its locale when it has one.
  const styled = keepOwnStyles(html, basename(dirname(name)), gameStyles);
  const packed = addModulePreloads(styled, readModule);
  if (packed === html) continue;
  writeFileSync(root + '/' + name, packed);
  packedPages++;
}
console.log(`Listed script preloads and dropped other games' styles on ${packedPages} pages.`);
