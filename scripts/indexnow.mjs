// Tells IndexNow search engines (Bing, Yandex, Seznam, Naver and others; not Google) which game pages a deploy
// changed, so they recrawl them soon. The deploy workflow runs it around `wrangler deploy`:
//
//   --plan <file>  before: compares each built page with the live one and saves the new, changed and removed URLs.
//                  URLs already in the file, left by a deploy that could not send them, stay on the list.
//                  Without that record, or until the key file is live, every page is listed.
//   --send <file>  after: sends that list and empties it. When sending fails the list stays for the next deploy.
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

/** Pages of this deploy plus those an earlier one could not send, which may be gone from the site by now. */
export const urlsToSend = (urls, unsent) => [...new Set([...urls, ...(unsent ?? [])])].sort();

/** The list an earlier deploy left, or null when there is none that can be read. */
export const readUnsent = (file) => {
  try {
    const urls = JSON.parse(readFileSync(file, 'utf8'));
    return Array.isArray(urls) && urls.every((url) => typeof url === 'string') ? urls : null;
  } catch {
    return null;
  }
};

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

/** Posts until accepted. A key the engine has not read yet gives 403, so that and server errors are retried. */
export async function deliver(post, attempts, delayMs) {
  for (let attempt = 1; ; attempt += 1) {
    const res = await post();
    if (res.status === 200 || res.status === 202) return res.status;
    const retry = res.status === 403 || res.status >= 500;
    if (!retry || attempt >= attempts) {
      const reason = (await res.text()).replace(/\s+/g, ' ').slice(0, 300);
      throw new Error(`IndexNow answered ${res.status}: ${reason}`);
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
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
  const unsent = readUnsent(file);
  let urls = urlsToSend(builtUrls, unsent);
  // If the comparison below fails, the full list stands: after the deploy nothing would look changed any more.
  writeFileSync(file, JSON.stringify(urls));
  if (unsent && (await keyIsLive(readKey()))) {
    const live = new Map((await sitemapUrls(fetchText)).map((url) => [url, null]));
    const queue = [...built.keys()];
    const worker = async () => {
      for (let url = queue.pop(); url; url = queue.pop())
        live.set(url, await fetchText(url).catch(() => null));
    };
    await Promise.all(Array.from({ length: 12 }, worker));
    urls = urlsToSend(changedUrls(built, live), unsent);
  }
  writeFileSync(file, JSON.stringify(urls));
  console.log(`IndexNow plan: ${urls.length} of ${builtUrls.length} page(s) to send.`);
}

export async function send(file, dryRun) {
  const key = readKey();
  const body = indexNowBody(key, JSON.parse(readFileSync(file, 'utf8')));
  if (body.urlList.length === 0) return console.log('IndexNow: no pages to send.');
  if (dryRun) return console.log(`IndexNow dry run: ${body.urlList.length} page(s).`);
  if (!(await until(() => keyIsLive(key), 10, 10_000)))
    throw new Error(`The key file is not live at ${body.keyLocation}.`);
  const post = () =>
    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
  const status = await deliver(post, 3, 30_000);
  writeFileSync(file, '[]');
  console.log(`IndexNow: sent ${body.urlList.length} page(s) (HTTP ${status}).`);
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
