import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { draw, fit, measure, pieces, typefaceFor } from '../scripts/og-text.mjs';
import { locales } from '../src/lib/i18n/locales.ts';
import { hasOwnOgImage, ogImagePath } from '../src/lib/model.ts';
import { buildCanonicalSeo } from '../src/lib/seo.ts';

test('a shared link shows a picture in the language of its page', () => {
  assert.equal(ogImagePath('gomoku'), '/webgames/og/gomoku.png');
  assert.equal(ogImagePath('gomoku', 'vi'), '/webgames/og/vi/gomoku.png');
  assert.equal(ogImagePath('', 'ja'), '/webgames/og/ja/index.png');
  assert.equal(ogImagePath('category/daily/page/2', 'ru'), '/webgames/og/ru/category-daily.png');
  assert.equal(
    buildCanonicalSeo('vi', 'gomoku', ['en', 'vi']).ogImage,
    'https://runlumi.app/webgames/og/vi/gomoku.png',
  );
});

test('languages the builder cannot draw keep the English picture', () => {
  for (const lang of ['ar', 'he', 'hi', 'th', 'el', 'sw'] as const) {
    assert.equal(ogImagePath('gomoku', lang), '/webgames/og/gomoku.png', lang);
  }
  assert.equal(locales.filter(({ id }) => hasOwnOgImage(id)).length, 36);
});

test('text breaks between words, also where a language writes none', () => {
  assert.deepEqual(pieces('Ai là gián điệp', 'vi'), ['Ai', ' là', ' gián', ' điệp']);
  const japanese = pieces('すぐ遊べるブラウザーゲーム。', 'ja');
  assert.equal(japanese.join(''), 'すぐ遊べるブラウザーゲーム。');
  assert(japanese.length > 2);
  assert(japanese.includes('ブラウザー'), 'a word is not cut');
  assert(!japanese.some((piece: string) => /^[。ー]/u.test(piece)), 'no line starts with 。 or ー');
});

test('punctuation stays with its word', () => {
  assert.deepEqual(pieces('Jeux dans le navigateur : Logique', 'fr').at(3), ' navigateur :');
  assert.deepEqual(pieces('Le mot « juste » !', 'fr'), ['Le', ' mot', ' « juste » !']);
  assert.deepEqual(pieces('60\u00a0s', 'fr'), ['60\u00a0s'], 'a no-break space does not break');
  assert.deepEqual(pieces('Das „Gut“ und mehr', 'de'), ['Das', ' „Gut“', ' und', ' mehr']);
  assert.deepEqual(pieces('Hola ¿cuál es?', 'es-es'), ['Hola', ' ¿cuál', ' es?']);
  assert(!pieces('やってみよう', 'ja').some((piece: string) => piece.startsWith('っ')));
});

test('special spaces and hyphens of normal typography do not stop the build', () => {
  const typeface = typefaceFor('fr');
  assert.equal(measure('Prêt\u202f?', typeface), measure('Prêt ?', typeface));
  assert.equal(measure('tic\u2011tac', typeface), measure('tic-tac', typeface));
  assert.equal(measure('Brow\u00adser', typeface), measure('Browser', typeface));
});

test('a long name gets smaller and wraps, and never leaves its box', () => {
  const typeface = typefaceFor('lt');
  const name = 'Greitas protinis skaičiavimas per 60 sekundžių';
  const box = { lang: 'lt', width: 770, bold: true };
  assert.equal(fit(name, typeface, { ...box, lines: 1, max: 88, min: 72 }), null);
  const block = fit(name, typeface, { ...box, lines: 2, max: 72, min: 48 });
  assert(block);
  assert.equal(block.lines.join(' '), name);
  assert.equal(block.lines.length, 2);
  for (const line of block.lines) {
    assert((measure(line, typeface, true) * block.size) / 1000 <= 770, line);
  }
});

test('a character without a font stops the build instead of vanishing', () => {
  assert.match(draw('Ờ五', typefaceFor('zh-hans'), { x: 0, y: 0, size: 40 }), /<path /);
  assert.throws(() => measure('ก', typefaceFor('vi')), /U\+E01/);
});
