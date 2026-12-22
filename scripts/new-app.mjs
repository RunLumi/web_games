import { createApp } from './scaffold.mjs';
import { localeIds } from '../src/lib/i18n/locales.ts';

const [, , slug, category] = process.argv;
createApp(process.cwd(), slug, category);
console.log(
  `Created unpublished game draft in src/apps/${slug}/ with locale stubs for all ${localeIds.length} registered routes.\n` +
    `Translate and test each locale, add rules tests, and set published: true when all copies are complete.`,
);
