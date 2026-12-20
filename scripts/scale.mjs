// Isolated 500-game multilingual static-build exercise (LTR + RTL + CJK + Tier 4 AdSense-excluded).
// Generated pages must never enter the real dist directory.
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createApp } from './scaffold.mjs';
import { categoryIds } from '../src/lib/model.ts';
import { locales } from '../src/lib/i18n/locales.ts';

const root = mkdtempSync(join(tmpdir(), 'lumi-scale-'));
const start = performance.now();

// Exercise every registered locale target, including RTL, CJK, and Tier 4.
const syntheticExtraLocales = locales.map((locale) => locale.id).filter((id) => id !== 'en');

function writeSyntheticSitePacks(baseRoot, lang) {
  const enUi = JSON.parse(readFileSync(join(baseRoot, 'src/i18n/ui/en.json'), 'utf8'));
  const enCat = JSON.parse(readFileSync(join(baseRoot, 'src/i18n/categories/en.json'), 'utf8'));
  const tag = (v) => `[${lang}] ${v}`;

  const ui = {
    ...enUi,
    home: {
      ...enUi.home,
      heading: tag(enUi.home.heading),
      title: tag(enUi.home.title),
      tagline: tag(enUi.home.tagline),
      pageSuffix: ` · ${lang} Page `,
    },
  };
  const cats = Object.fromEntries(
    Object.entries(enCat).map(([id, copy]) => [
      id,
      {
        name: tag(copy.name),
        h1: tag(copy.h1),
        title: tag(copy.title),
        summary: tag(copy.summary),
        description: tag(copy.description),
      },
    ]),
  );

  writeFileSync(join(baseRoot, `src/i18n/ui/${lang}.json`), JSON.stringify(ui, null, 2));
  writeFileSync(join(baseRoot, `src/i18n/categories/${lang}.json`), JSON.stringify(cats, null, 2));
}

try {
  for (const file of [
    'src',
    'public',
    'scripts',
    'package.json',
    'astro.config.mjs',
    'tsconfig.json',
    'wrangler.jsonc',
  ]) {
    cpSync(file, join(root, file), { recursive: true });
  }
  symlinkSync(resolve('node_modules'), join(root, 'node_modules'), 'junction');

  for (const lang of syntheticExtraLocales) {
    writeSyntheticSitePacks(root, lang);
  }

  for (let i = 1; i <= 500; i++) {
    createApp(root, 'scale-test-' + i, categoryIds[i % categoryIds.length], i, syntheticExtraLocales);
  }

  const run = (cmd, args) =>
    execFileSync(process.execPath, [resolve(cmd), ...args], {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
    });

  run('node_modules/astro/bin/astro.mjs', ['build', '--silent']);
  run(join(root, 'scripts/pack.mjs'), []);
  run(join(root, 'scripts/verify.mjs'), []);

  const catalog = JSON.parse(readFileSync(join(root, 'dist/webgames/catalog-en.json'), 'utf8'));
  const files = readdirSync(join(root, 'dist/webgames'), { recursive: true });
  const htmlCount = files.filter((f) => f.endsWith('.html')).length;
  const ogCount = files.filter((f) => f.endsWith('.png')).length;
  console.log(
    `${catalog.length} games × ${locales.length} locale targets (including CJK, RTL, and Tier 4): ` +
      `${htmlCount} HTML files, ${ogCount} shared OG PNGs, ${((performance.now() - start) / 1000).toFixed(1)}s including full validation.`,
  );
} finally {
  rmSync(root, { recursive: true, force: true });
}
