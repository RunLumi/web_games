import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { locales } from '../src/lib/i18n/locales.ts';

const uiDir = 'src/i18n/ui';
const catDir = 'src/i18n/categories';
const gamesDir = 'src/apps';

const uiPacks = new Map();
if (existsSync(uiDir)) {
  for (const file of readdirSync(uiDir).filter((name) => name.endsWith('.json'))) {
    const id = file.slice(0, -5);
    uiPacks.set(id, JSON.parse(readFileSync(`${uiDir}/${file}`, 'utf8')));
  }
}
const installedUi = new Set(uiPacks.keys());
const installedCat = new Set(
  existsSync(catDir)
    ? readdirSync(catDir)
        .filter((f) => f.endsWith('.json'))
        .map((f) => f.slice(0, -5))
    : [],
);
const candidateSlugs = existsSync(gamesDir)
  ? readdirSync(gamesDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort()
  : [];
const games = [];
for (const slug of candidateSlugs) {
  const meta = (await import(`../${gamesDir}/${slug}/meta.ts`)).default;
  if (meta.kind === 'game') games.push({ slug, translationStatus: meta.translationStatus ?? 'missing' });
}

const gameLocales = new Map();
for (const game of games) {
  const locDir = `${gamesDir}/${game.slug}/locales`;
  const translations = new Map();
  if (existsSync(locDir)) {
    for (const file of readdirSync(locDir).filter((name) => name.endsWith('.json'))) {
      const localeId = file.slice(0, -5);
      const copy = JSON.parse(readFileSync(`${locDir}/${file}`, 'utf8'));
      const complete = !JSON.stringify(copy).includes('TODO');
      translations.set(localeId, complete);
    }
  }
  gameLocales.set(game.slug, translations);
}

console.log(
  `Lumi Web Games — ${locales.length}-Locale Route Coverage Report (${games.length} games, ${locales.length} target locales)\n`,
);

for (const tier of [1, 2, 3, 4]) {
  const tierLocales = locales.filter((l) => l.tier === tier);
  const ready = tierLocales.filter((l) => installedUi.has(l.id) && installedCat.has(l.id));
  const draftPacks = ready.filter(
    (locale) => uiPacks.get(locale.id)?.translationStatus === 'machine-draft',
  );
  const reviewedPacks = ready.filter(
    (locale) => uiPacks.get(locale.id)?.translationStatus === 'reviewed',
  );
  const fullGames = ready.filter(
    (locale) =>
      games.length > 0 && games.every((game) => gameLocales.get(game.slug)?.get(locale.id) === true),
  );
  const adTag = tier <= 3 ? 'AdSense-eligible' : 'AdSense-EXCLUDED';
  console.log(
    `Tier ${tier} (${adTag}): ${ready.length}/${tierLocales.length} site packs ` +
      `(${draftPacks.length} machine-draft, ${reviewedPacks.length} reviewed), ` +
      (games.length
        ? `${fullGames.length}/${tierLocales.length} cover all ${games.length} games`
        : 'no game translations yet') +
      (ready.length ? ` [${ready.map((l) => l.id).join(', ')}]` : ''),
  );
}

console.log('\nPer-game locale counts:');
for (const game of games) {
  const translations = gameLocales.get(game.slug);
  const complete = [...translations.values()].filter(Boolean).length;
  console.log(
    `  - ${game.slug}: ${complete}/${locales.length} complete packs, ` +
      `translationStatus=${game.translationStatus}`,
  );
}
