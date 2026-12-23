import assert from 'node:assert/strict';
import test from 'node:test';
import { validateLivePage } from '../scripts/verify-live.mjs';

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
