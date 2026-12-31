import { existsSync } from 'node:fs';
import { locales } from '../src/lib/i18n/locales.ts';

/** The languages of one game: all of them, but games made since 2027 have no Vietnamese. */
export const localesOf = (slug: string): (typeof locales)[number][] =>
  locales.filter(({ id }) => existsSync(`src/apps/${slug}/locales/${id}.json`));
