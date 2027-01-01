import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync('public/landing-analytics.js', 'utf8');

function runAnalytics({
  url = 'https://runlumi.app/webgames/gomoku?utm=1#g=v1.secret',
  referrer = '',
  gpc = undefined,
  navDnt = undefined,
  winDnt = undefined,
}: {
  url?: string;
  referrer?: string;
  gpc?: boolean;
  navDnt?: string;
  winDnt?: string;
} = {}) {
  const parsed = new URL(url);
  const appended: Array<{ async?: boolean; src?: string }> = [];
  const windowObj: { dataLayer?: unknown[][]; doNotTrack?: string } = { doNotTrack: winDnt };
  const context = vm.createContext({
    URL,
    Date,
    location: {
      origin: parsed.origin,
      hostname: parsed.hostname,
      pathname: parsed.pathname,
      search: parsed.search,
      hash: parsed.hash,
    },
    document: {
      referrer,
      createElement: () => ({}),
      head: {
        appendChild: (node: { async?: boolean; src?: string }) => {
          appended.push(node);
        },
      },
    },
    navigator: {
      globalPrivacyControl: gpc,
      doNotTrack: navDnt,
    },
    window: windowObj,
  });
  vm.runInContext(source, context);
  const calls = (windowObj.dataLayer ?? []).map((args) => Array.from(args));
  return { appended, calls };
}

test('loads GA4 on runlumi.app with stripped URL/referrer and ad signals disabled', () => {
  const { appended, calls } = runAnalytics({
    referrer: 'https://runlumi.app/webgames/binary-puzzle?ref=home#h=v1.private',
  });
  assert.equal(appended.length, 1);
  assert.equal(appended[0].async, true);
  assert.equal(appended[0].src, 'https://www.googletagmanager.com/gtag/js?id=G-V8Y0WNBFML');
  const config = calls.find((entry) => entry[0] === 'config');
  assert.ok(config);
  assert.equal(config[1], 'G-V8Y0WNBFML');
  assert.deepEqual(
    { ...(config[2] as Record<string, unknown>) },
    {
      page_location: 'https://runlumi.app/webgames/gomoku',
      page_referrer: 'https://runlumi.app/webgames/binary-puzzle',
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    },
  );
});

test('reduces cross-origin referrer to origin and handles malformed referrers', () => {
  const cross = runAnalytics({ referrer: 'https://search.example/results?q=binary+puzzle#top' });
  const crossConfig = cross.calls.find((entry) => entry[0] === 'config');
  assert.equal((crossConfig?.[2] as { page_referrer: string }).page_referrer, 'https://search.example/');

  const bad = runAnalytics({ referrer: 'not a valid url' });
  const badConfig = bad.calls.find((entry) => entry[0] === 'config');
  assert.equal((badConfig?.[2] as { page_referrer: string }).page_referrer, '');
});

test('allows documented RunLumi subdomains and skips non-production or spoofed hosts', () => {
  assert.equal(runAnalytics({ url: 'https://www.runlumi.app/webgames' }).appended.length, 1);
  assert.equal(runAnalytics({ url: 'https://tiniapps.runlumi.app/webgames' }).appended.length, 1);

  for (const url of [
    'http://127.0.0.1:8787/webgames',
    'https://runlumi.app.evil.example/webgames',
    'https://evilrunlumi.app/webgames',
  ]) {
    const { appended, calls } = runAnalytics({ url });
    assert.equal(appended.length, 0, url);
    assert.equal(calls.length, 0, url);
  }
});

test('skips loading analytics when GPC or Do Not Track is set', () => {
  for (const opt of [{ gpc: true }, { navDnt: '1' }, { winDnt: '1' }]) {
    const { appended, calls } = runAnalytics(opt);
    assert.equal(appended.length, 0, JSON.stringify(opt));
    assert.equal(calls.length, 0, JSON.stringify(opt));
  }
});
