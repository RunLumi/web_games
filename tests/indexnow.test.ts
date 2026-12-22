import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  changedUrls,
  deliver,
  htmlFile,
  indexNowBody,
  keyCovers,
  locs,
  readUnsent,
  send,
  until,
  urlsToSend,
} from '../scripts/indexnow.mjs';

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

test('pages an earlier deploy could not send are sent with the next one, even if removed since', () => {
  const [a, b, gone] = [`${base}/a`, `${base}/b`, `${base}/gone`];
  assert.deepEqual(urlsToSend([b], [a, b]), [a, b]);
  assert.deepEqual(urlsToSend([a, b], [gone]), [a, b, gone]);
  assert.deepEqual(urlsToSend([a], null), [a]);
  assert.deepEqual(urlsToSend([], []), []);
});

test('the list is emptied only after IndexNow accepts it', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'indexnow-'));
  const file = join(dir, 'unsent.json');
  const key = readdirSync('public')
    .find((name) => /^[0-9a-f]{32}\.txt$/.test(name))!
    .slice(0, -4);
  let status = 422;
  t.mock.method(globalThis, 'fetch', async (_url: string, init?: RequestInit) =>
    init?.method === 'POST' ? new Response('reason', { status }) : new Response(key),
  );
  t.mock.method(console, 'log', () => {});
  try {
    writeFileSync(file, JSON.stringify([`${base}/a`]));
    await assert.rejects(send(file, false), /answered 422/);
    assert.deepEqual(readUnsent(file), [`${base}/a`]);
    status = 202;
    await send(file, false);
    assert.deepEqual(readUnsent(file), []);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test('the unsent list is read back, and a missing or broken one counts as no record', () => {
  const dir = mkdtempSync(join(tmpdir(), 'indexnow-'));
  const file = join(dir, 'unsent.json');
  try {
    assert.equal(readUnsent(file), null);
    for (const broken of ['', '{"a":1}', '[1]']) {
      writeFileSync(file, broken);
      assert.equal(readUnsent(file), null, broken);
    }
    for (const urls of [[], [`${base}/a`]]) {
      writeFileSync(file, JSON.stringify(urls));
      assert.deepEqual(readUnsent(file), urls);
    }
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test('retries while the key is refused or the service is down, but not on other answers', async () => {
  const answers = (...statuses: number[]) => {
    const calls: number[] = [];
    const post = async () => {
      calls.push(statuses[calls.length]);
      return new Response('reason', { status: calls.at(-1) });
    };
    return { calls, post };
  };
  const recovered = answers(403, 503, 202);
  assert.equal(await deliver(recovered.post, 3, 0), 202);
  assert.equal(recovered.calls.length, 3);

  const refused = answers(403, 403, 403);
  await assert.rejects(deliver(refused.post, 3, 0), /IndexNow answered 403: reason/);
  assert.equal(refused.calls.length, 3);

  for (const status of [400, 422, 429]) {
    const final = answers(status, 200);
    await assert.rejects(deliver(final.post, 3, 0), new RegExp(`answered ${status}`));
    assert.equal(final.calls.length, 1);
  }
});

test('the deploy keeps the unsent list between runs, also when a step fails', () => {
  const workflow = readFileSync('.github/workflows/verify.yml', 'utf8');
  const steps = workflow.split(/\n {6}- /);
  const at = (text: string) => steps.findIndex((step) => step.includes(text));
  const order = [
    'actions/cache/restore@',
    '--plan',
    '.bin/wrangler deploy',
    '--send',
    'actions/cache/save@',
  ];
  const found = order.map(at);
  assert.ok(!found.includes(-1), `missing step: ${order[found.indexOf(-1)]}`);
  assert.deepEqual(
    found,
    found.toSorted((a, b) => a - b),
  );
  const restore = steps[at('actions/cache/restore@')];
  const save = steps[at('actions/cache/save@')];
  const field = (step: string, name: string) => step.match(new RegExp(`^ +${name}: (.+)$`, 'm'))?.[1];
  assert.match(save, /if: always\(\)/);
  assert.ok(field(save, 'path'));
  assert.equal(field(save, 'path'), field(restore, 'path'));
  assert.ok(field(save, 'key')?.startsWith(field(restore, 'restore-keys') ?? 'missing'));
});
