import assert from 'node:assert/strict';
import test from 'node:test';
import { readBack, validateLivePage, withLanguageCounts } from '../scripts/verify-live.mjs';

const expected = {
  canonical: 'https://runlumi.app/webgames/el',
  language: 'el',
  direction: 'ltr',
  languageLinkCount: 122,
};

function page({
  lang = 'el',
  dir = 'ltr',
  canonical = expected.canonical,
  title = 'Test',
  notes = 1,
  links = 122,
} = {}) {
  const disclosure = Array.from(
    { length: notes },
    () => '<p class="landing-note">Google Analytics</p>',
  ).join('');
  const languageLinks = Array.from(
    { length: links },
    (_, index) => `<a href="/webgames/${index}">x</a>`,
  ).join('');
  return `<html lang="${lang}" dir="${dir}"><head><title>${title}</title><link rel="canonical" href="${canonical}"></head><body>${disclosure}<nav data-language-links>${languageLinks}</nav></body></html>`;
}

test('live page readback accepts the expected locale, canonical, disclosure, and footer links', () => {
  assert.deepEqual(validateLivePage(page(), expected), []);
});

test('live page readback reports missing or inconsistent production signals', () => {
  const html = page({
    lang: 'en',
    dir: 'rtl',
    canonical: 'https://runlumi.app/webgames',
    title: '',
    notes: 2,
    links: 86,
  });
  const errors = validateLivePage(html, expected);
  assert.equal(errors.length, 6);
  assert.match(errors.join('\n'), /lang=/);
  assert.match(errors.join('\n'), /dir=/);
  assert.match(errors.join('\n'), /title/);
  assert.match(errors.join('\n'), /canonical link/);
  assert.match(errors.join('\n'), /analytics disclosure/);
  assert.match(errors.join('\n'), /footer has 86 language links/);
});

const pagesNamed = (...names: string[]) => names.map((name) => ({ ...expected, canonical: name }));

test('a new page that is missing just after a deploy is checked again', async () => {
  const visits = new Map<string, number>();
  const pauses: number[] = [];
  const failures = await readBack(pagesNamed('old', 'new'), {
    check: async ({ canonical }: { canonical: string }) => {
      const visit = (visits.get(canonical) ?? 0) + 1;
      visits.set(canonical, visit);
      return canonical === 'new' && visit < 3 ? ['HTTP 404'] : [];
    },
    pause: async (ms: number) => void pauses.push(ms),
    log: () => {},
  });
  assert.deepEqual(failures, []);
  assert.deepEqual(
    [...visits],
    [
      ['old', 1],
      ['new', 3],
    ],
  );
  assert.equal(pauses.length, 2, 'it waits before each new round');
});

test('a page that stays wrong still fails the readback', async () => {
  let visits = 0;
  const failures = await readBack(pagesNamed('good', 'gone'), {
    check: async ({ canonical }: { canonical: string }) => {
      if (canonical === 'good') return [];
      visits++;
      return ['HTTP 404'];
    },
    pause: async () => {},
    log: () => {},
  });
  assert.deepEqual(failures, [{ url: 'gone', errors: ['HTTP 404'] }]);
  assert.equal(visits, 4, 'one pass and three more rounds');
});

test('each page expects a footer link for every language that has it', () => {
  const pages = [
    { route: '', canonical: 'en' },
    { route: '', canonical: 'vi' },
    { route: 'gomoku', canonical: 'en/gomoku' },
    { route: 'gomoku', canonical: 'vi/gomoku' },
    { route: 'binary-puzzle', canonical: 'en/binary-puzzle' },
  ];
  assert.deepEqual(
    withLanguageCounts(pages).map(({ canonical, languageLinkCount }) => [canonical, languageLinkCount]),
    [
      ['en', 2],
      ['vi', 2],
      ['en/gomoku', 2],
      ['vi/gomoku', 2],
      ['en/binary-puzzle', 1],
    ],
  );
});
