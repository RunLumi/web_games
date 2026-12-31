import { createApp } from './scaffold.mjs';
import { requiredGameLocaleIds } from '../src/lib/model.ts';

const [, , slug, category] = process.argv;
createApp(process.cwd(), slug, category);
console.log(
  `Created unpublished game draft in src/apps/${slug}/ with locale stubs for the ${requiredGameLocaleIds.length} languages a game needs.\n` +
    `Translate and test each locale, add rules tests, and set published: true when all copies are complete.`,
);
