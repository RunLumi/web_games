import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { changedUrls, htmlFile, indexNowBody, keyCovers, locs, until } from '../scripts/indexnow.mjs';

const base = 'https://runlumi.app/webgames';

test('the key file is 32 hex characters and contains its own name', () => {
  const files = readdirSync('public').filter((name) => /^[0-9a-f]{32}\.txt$/.test(name));
  assert.equal(files.length, 1);
  assert.equal(readFileSync(`public/${files[0]}`, 'utf8').trim() + '.txt', files[0]);
});

test('reads sitemap locations and maps a page URL to its built file', () => {
  assert.deepEqual(locs(`<url><loc>${base}/vi</loc></url><url><loc> ${base}/vi/a </loc></url>`), [
    `${base}/vi`,
    `${base}/vi/a`,
  ]);
  assert.equal(htmlFile(`${base}/vi/a`), 'dist/webgames/vi/a/index.html');
  assert.equal(htmlFile(base), 'dist/webgames/index.html');
});

test('sends new, changed, unreadable and removed pages, and nothing else', () => {
  const built = new Map([
    [`${base}/same`, 'x'],
    [`${base}/edited`, 'new'],
    [`${base}/added`, 'x'],
    [`${base}/unread`, 'x'],
  ]);
  const live = new Map([
    [`${base}/same`, 'x'],
    [`${base}/edited`, 'old'],
    [`${base}/unread`, null],
    [`${base}/removed`, null],
  ]);
  assert.deepEqual(changedUrls(built, live), [
    `${base}/added`,
    `${base}/edited`,
    `${base}/removed`,
    `${base}/unread`,
  ]);
});

test('only URLs below the key file folder are sent', () => {
  assert.equal(keyCovers(`${base}/vi`), true);
  for (const url of [base, `${base}-old/a`, 'https://runlumi.app/apps/', `${base}/../apps`])
    assert.equal(keyCovers(url), false, url);
  const body = indexNowBody('a'.repeat(32), [base, `${base}/vi`, `${base}/vi`]);
  assert.deepEqual(body, {
    host: 'runlumi.app',
    key: 'a'.repeat(32),
    keyLocation: `${base}/${'a'.repeat(32)}.txt`,
    urlList: [`${base}/vi`],
  });
});

test('the build time printed on directory pages does not count as a change', () => {
  const page = (time: string) => `<p><time datetime="${time}">${time}</time></p><h1>Games</h1>`;
  assert.deepEqual(changedUrls(new Map([[base, page('a')]]), new Map([[base, page('b')]])), []);
});

test('waits for a key file that is not live yet, and gives up after the last attempt', async () => {
  let calls = 0;
  assert.equal(await until(async () => ++calls === 3, 5, 0), true);
  assert.equal(calls, 3);
  calls = 0;
  assert.equal(await until(async () => (++calls, false), 4, 0), false);
  assert.equal(calls, 4);
});
