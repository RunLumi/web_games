import { readdirSync } from 'node:fs';
import * as fontkit from 'fontkit';

// Text for the link preview pictures, drawn as outlines so that a build machine needs no fonts of its own.
const cjkFonts = { ja: 'jp', ko: 'kr', 'zh-hans': 'sc', 'zh-hant': 'tc' };
const families = new Map();
const typefaces = new Map();

/** The files of one font family; each covers a part of its characters. */
function openFamily(family) {
  if (!families.has(family)) {
    const folder = `node_modules/@fontsource-variable/${family}/files`;
    const files = readdirSync(folder).filter((file) => file.endsWith('-wght-normal.woff2'));
    families.set(
      family,
      files.sort().map((file) => fontkit.openSync(`${folder}/${file}`)),
    );
  }
  return families.get(family);
}

/** The letters of a language: Geist first, so Latin names and digits look the same in every language. */
export function typefaceFor(lang) {
  const cjk = cjkFonts[lang];
  const key = cjk ?? '';
  if (!typefaces.has(key)) {
    const faces = [...openFamily('geist'), ...(cjk ? openFamily('noto-sans-' + cjk) : [])];
    typefaces.set(key, { faces, letters: new Map() });
  }
  return typefaces.get(key);
}

/** One letter. Throws when no font has it, so that a picture never loses a character unseen. */
function letter(char, typeface) {
  const known = typeface.letters.get(char);
  if (known) return known;
  const code = char.codePointAt(0);
  const face = typeface.faces.find((f) => f.hasGlyphForCodePoint(code));
  if (!face) throw new Error(`No preview font has "${char}" (U+${code.toString(16).toUpperCase()})`);
  const glyph = face.glyphForCodePoint(code);
  const found = {
    path: glyph.path.toSVG(),
    advance: glyph.advanceWidth,
    // The Noto files open at their thinnest weight, see `outline`.
    hairline: face.variationAxes.wght.default < 300,
  };
  typeface.letters.set(char, found);
  return found;
}

/** The characters to draw: special spaces and hyphens become plain ones, and invisible break marks go. */
const characters = (text) => [
  ...text
    .normalize('NFC')
    .replace(/[\u00a0\u2009\u202f]/gu, ' ')
    .replace(/\u2011/gu, '-')
    .replace(/[\u00ad\u200b\u2060]/gu, ''),
];

/** Bold Latin is set tighter; Chinese, Japanese and Korean characters keep their full square. */
const step = ({ advance, hairline }, bold) => advance - (bold && !hairline ? 30 : 0);

/**
 * Width in font units: 1,000 to the font size.
 * @param {string} text
 */
export const measure = (text, typeface, bold = false) =>
  characters(text).reduce((width, char) => width + step(letter(char, typeface), bold), 0);

const closing = /^\s*[\p{Pe}\p{Pf}、。，．・：；！？,.:;!?%％…～]+$/u;
const smallKana = /^[ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮー]/u;
const opening = /^\s*[\p{Ps}\p{Pi}]+$/u;
/** True when no line may end between two pieces, such as before ":" in French or after 「 in Japanese. */
const inseparable = (last, next) => closing.test(next) || smallKana.test(next) || opening.test(last);

/**
 * Pieces that must stay on one line: words, each with the space before it.
 * @param {string} text
 * @param {string} lang
 * @returns {string[]}
 */
export function pieces(text, lang) {
  const words = text.normalize('NFC').trim();
  // Chinese and Japanese have no spaces between words, so the word list of the runtime finds them.
  const parts = /^(ja|zh)/.test(lang)
    ? [...new Intl.Segmenter(lang, { granularity: 'word' }).segment(words)].map(({ segment }) => segment)
    : words.split(/(?=[ \n])/u);
  return parts.reduce((out, part) => {
    const last = out.at(-1);
    return last !== undefined && inseparable(last, part)
      ? [...out.slice(0, -1), last + part]
      : [...out, part];
  }, []);
}

/** Fills lines up to `room` (font units); null when a single piece is wider than that. */
function fill(parts, typeface, bold, room) {
  const lines = [];
  let line = '';
  for (const part of parts) {
    const alone = part.trimStart();
    if (measure(alone, typeface, bold) > room) return null;
    if (line && measure(line + part, typeface, bold) > room) {
      lines.push(line.trimEnd());
      line = alone;
    } else {
      line = line ? line + part : alone;
    }
  }
  return [...lines, line];
}

/** The same number of lines with the longest as short as possible: better than one word left on the last line. */
function balance(parts, typeface, bold, room, lines) {
  let best = lines;
  for (let tight = room * 0.97; tight > room * 0.4; tight *= 0.97) {
    const even = fill(parts, typeface, bold, tight);
    if (!even || even.length > lines.length) break;
    best = even;
  }
  return best;
}

/** The largest size from `max` down to `min` at which the text fits on at most `lines` lines; null if none does. */
export function fit(text, typeface, { lang, width, lines, max, min, bold = false }) {
  const parts = pieces(text, lang);
  for (let size = max; size >= min; size -= 1) {
    const room = (width / size) * 1000;
    const found = fill(parts, typeface, bold, room);
    if (found && found.length <= lines) {
      return { size, lines: balance(parts, typeface, bold, room, found) };
    }
  }
  return null;
}

/**
 * Outline added around a letter, in font units. fontkit cannot set another weight for the Noto files,
 * so an outline brings their thin letters to the weight of Geist.
 */
const outline = (hairline, bold) => (hairline ? 45 : 0) + (bold ? (hairline ? 20 : 14) : 0);

/** One line of text as SVG outlines, with its baseline at `y`. */
export function draw(text, typeface, { x, y, size, bold = false }) {
  let left = 0;
  const paths = characters(text).map((char) => {
    const shape = letter(char, typeface);
    const at = left;
    left += step(shape, bold);
    return `<path transform="translate(${at} 0)" stroke-width="${outline(shape.hairline, bold)}" d="${shape.path}"/>`;
  });
  const scale = size / 1000;
  return `<g transform="translate(${x} ${y}) scale(${scale} -${scale})" fill="#102a43" stroke="#102a43" stroke-linejoin="round">${paths.join('')}</g>`;
}
