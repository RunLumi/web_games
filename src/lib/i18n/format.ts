import { getLocale, type LocaleDefaults, type LocaleId } from './locales.ts';

export function localeDefaults(lang: LocaleId): LocaleDefaults {
  return getLocale(lang).defaults;
}

export function formatNumber(lang: LocaleId, value: number, options?: Intl.NumberFormatOptions): string {
  try {
    return new Intl.NumberFormat(getLocale(lang).code, options).format(value);
  } catch {
    return new Intl.NumberFormat('en', options).format(value);
  }
}

const stableGameNumbering: Partial<Record<LocaleId, Intl.NumberFormatOptions['numberingSystem']>> = {
  ps: 'arabext',
  ne: 'deva',
  my: 'mymr',
  sd: 'arab',
  bho: 'deva',
  as: 'beng',
  bgc: 'deva',
};

/** Stable small game counters across the Node SSR and browser ICU implementations. */
export function gameNumberFormatter(lang: LocaleId): Intl.NumberFormat {
  const numberingSystem = stableGameNumbering[lang];
  return new Intl.NumberFormat(getLocale(lang).code, {
    useGrouping: false,
    ...(numberingSystem ? { numberingSystem } : {}),
  });
}

export function formatBytes(lang: LocaleId, bytes: number): string {
  if (bytes >= 1_000_000) {
    return (
      formatNumber(lang, bytes / 1_000_000, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }) + ' MB'
    );
  }
  return (
    formatNumber(lang, bytes / 1_000, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }) + ' kB'
  );
}

export function formatPercent(lang: LocaleId, fraction: number): string {
  try {
    return new Intl.NumberFormat(getLocale(lang).code, {
      style: 'percent',
      maximumFractionDigits: 0,
    }).format(fraction);
  } catch {
    return Math.round(fraction * 100) + '%';
  }
}
