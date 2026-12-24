import type { Rule } from './position.ts';

/**
 * The rules people usually grow up with where a language is spoken, or the nearest set offered here.
 * It is only the first choice: the player can pick another, and that one is remembered.
 */
const languages: Partial<Record<Rule, readonly string[]>> = {
  international: ['fr', 'nl', 'vi', 'wo', 'fuv', 'mg'],
  brazilian: ['pt-br', 'pl'],
  russian: ['ru', 'uk', 'be', 'kk', 'uz', 'mn', 'ka', 'hy', 'az', 'lt', 'lv', 'et'],
  spanish: ['es-419', 'es-es', 'pt-pt', 'ca', 'gl', 'eu', 'de', 'bar', 'cs', 'sk', 'hu', 'ary', 'arq'],
  turkish: ['tr', 'ar', 'arz', 'apc', 'apd', 'ku'],
};

export function usualRule(lang: string): Rule {
  const rules = Object.keys(languages) as Rule[];
  return rules.find((rule) => languages[rule]?.includes(lang.toLowerCase())) ?? 'american';
}
