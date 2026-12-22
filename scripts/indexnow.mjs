// Tells IndexNow search engines (Bing, Yandex, Seznam, Naver and others; not Google) which game pages a deploy
// changed, so they recrawl them soon. The deploy workflow runs it around `wrangler deploy`:
//
//   --plan <file>  before: compares each built page with the live one and saves the new, changed and removed URLs.
//                  Until the key file is live (the first deploy), every page is listed.
//   --send <file>  after: sends that list.
//
// Discovery only: a failure prints a warning and never fails the deploy. The key is public by design. Its file
// lives under /webgames/, so IndexNow accepts URLs below that folder only, not the /webgames hub itself.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const base = 'https://runlumi.app/webgames';
const endpoint = 'https://api.indexnow.org/indexnow';

export const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());

export const htmlFile = (url) => `dist${new URL(url).pathname}/index.html`;

// Directory and category pages print the build time, which would make them look changed on every deploy.
const content = (html) => html?.replace(/<time [^>]*>[^<]*<\/time>/g, '');

/** URLs that are new, differ from the live page, could not be read live, or are gone. */
export const changedUrls = (built, live) =>
  [...new Set([...built.keys(), ...live.keys()])]
    .filter((url) => !built.has(url) || content(built.get(url)) !== content(live.get(url)))
    .sort();

export const keyCovers = (url) =>
  url.startsWith(`${base}/`) && URL.canParse(url) && new URL(url).href === url;

export const indexNowBody = (key, urls) => ({
  host: new URL(base).host,
  key,
  keyLocation: `${base}/${key}.txt`,
  urlList: [...new Set(urls)].filter(keyCovers),
});

const readKey = () => {
  const file = readdirSync('public').find((name) => /^[0-9a-f]{32}\.txt$/.test(name));
  if (!file) throw new Error('No IndexNow key file in public/.');
  return file.slice(0, -4);
};

const fetchText = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  return res.ok ? res.text() : null;
};

const keyIsLive = async (key) => (await fetchText(`${base}/${key}.txt`))?.trim() === key;

/** A deploy takes a while to reach the edge, so a new key file is not readable at once. */
export async function until(check, attempts, delayMs) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (await check().catch(() => false)) return true;
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return false;
}

async function sitemapUrls(read) {
  const index = locs((await read(`${base}/sitemap.xml`)) ?? '');
  const urls = [];
  for (const sitemap of index) urls.push(...locs((await read(sitemap)) ?? ''));
  return urls;
}

async function plan(file) {
  const builtUrls = await sitemapUrls((url) => readFileSync(`dist${new URL(url).pathname}`, 'utf8'));
  const built = new Map(builtUrls.map((url) => [url, readFileSync(htmlFile(url), 'utf8')]));
  let urls = builtUrls;
  if (await keyIsLive(readKey())) {
    const live = new Map((await sitemapUrls(fetchText)).map((url) => [url, null]));
    const queue = [...built.keys()];
    const worker = async () => {
      for (let url = queue.pop(); url; url = queue.pop())
        live.set(url, await fetchText(url).catch(() => null));
    };
    await Promise.all(Array.from({ length: 12 }, worker));
    urls = changedUrls(built, live);
  }
  writeFileSync(file, JSON.stringify(urls));
  console.log(`IndexNow plan: ${urls.length} of ${builtUrls.length} page(s) to send.`);
}

async function send(file, dryRun) {
  const key = readKey();
  const body = indexNowBody(key, JSON.parse(readFileSync(file, 'utf8')));
  if (body.urlList.length === 0) return console.log('IndexNow: no changed pages to send.');
  if (dryRun) return console.log(`IndexNow dry run: ${body.urlList.length} page(s).`);
  if (!(await until(() => keyIsLive(key), 10, 10_000)))
    throw new Error(`The key file is not live at ${body.keyLocation}.`);
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status !== 200 && res.status !== 202) throw new Error(`IndexNow answered ${res.status}.`);
  console.log(`IndexNow: sent ${body.urlList.length} page(s) (HTTP ${res.status}).`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, file, flag] = process.argv.slice(2);
  try {
    if (mode === '--plan' && file) await plan(file);
    else if (mode === '--send' && file) await send(file, flag === '--dry-run');
    else throw new Error('Usage: indexnow.mjs --plan <file> | --send <file> [--dry-run]');
  } catch (error) {
    console.warn(`::warning::IndexNow was not told. ${error.message}`);
  }
}
