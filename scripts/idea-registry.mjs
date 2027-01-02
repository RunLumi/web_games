import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const csvPath = 'docs/idea_registry.csv';
const lifecycle = {
  published: {
    G001: 'minesweeper',
    G002: 'nonogram',
    G008: 'hashi',
    G004: 'kakuro',
    G300: 'code-breaker',
    G016: 'star-battle',
    G009: 'futoshiki',
    G013: 'binary-puzzle',
    G003: 'killer-sudoku',
    G044: 'jigsaw-sudoku',
    G017: 'number-path',
    G019: 'tents-and-trees',
    G427: 'sliding-puzzle',
    G400: 'sliding-block-puzzle',
    G315: 'snakes-and-ladders',
    G162: 'bingo',
    G322: 'word-search',
    G483: 'crossword-maker',
    G489: 'friend-quiz',
    G481: 'word-guess-maker',
    G268: 'dominoes',
    G271: 'mexican-train',
    G021: 'sea-battle-solitaire',
    G093: 'vietnamese-daily-word-guess',
    G106: 'gomoku',
    G107: 'dots-and-boxes',
    G108: 'four-in-a-row',
    G109: 'ultimate-tic-tac-toe',
    G110: 'checkers',
    G111: 'reversi',
    G112: 'mancala',
    G115: 'nine-mens-morris',
    G137: 'sea-battle',
    G151: 'secret-word-party',
    G198: 'sequence-memory',
    G202: 'mobile-aim-trainer',
    G207: 'perfect-circle',
    G216: 'mental-math-sprint',
    G219: 'schulte-table',
    G294: 'backgammon',
    G297: 'chinese-checkers',
    G479: 'hex-path-blocker',
    G482: 'word-group-maker',
  },
  merged: {
    G484: 'minesweeper',
    G321: 'word-search',
    G296: 'checkers',
    G301: 'code-breaker',
    G302: 'sea-battle',
    G316: 'four-in-a-row',
    G317: 'reversi',
    G318: 'mancala',
    G319: 'nine-mens-morris',
    G269: 'dominoes',
    G270: 'dominoes',
  },
};
const statuses = new Set(['Idea', 'Pilot', 'Draft', 'Published', 'Merged', 'Retired']);

export function parseCsv(text) {
  const source = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') quoted = false;
      else cell += char;
      continue;
    }
    if (char === '"' && cell === '') quoted = true;
    else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index++;
      row.push(cell);
      cell = '';
      if (row.some((value) => value !== '')) rows.push(row);
      row = [];
    } else cell += char;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    if (row.some((value) => value !== '')) rows.push(row);
  }
  if (quoted) throw new Error('Unclosed quoted CSV field.');
  return rows;
}

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function stringifyCsv(rows) {
  return rows.map((row) => row.map(csvCell).join(',')).join('\n') + '\n';
}

export function withLifecycle(text) {
  const rows = parseCsv(text);
  const header = rows[0];
  for (const key of ['Status', 'App_Slug']) if (!header.includes(key)) header.push(key);
  const statusIndex = header.indexOf('Status');
  const slugIndex = header.indexOf('App_Slug');
  for (const row of rows.slice(1)) {
    const id = row[header.indexOf('ID')];
    const published = lifecycle.published[id];
    const merged = lifecycle.merged[id];
    row[statusIndex] = published ? 'Published' : merged ? 'Merged' : 'Idea';
    row[slugIndex] = published ?? merged ?? '';
    while (row.length < header.length) row.push('');
  }
  return (text.startsWith('\uFEFF') ? '\uFEFF' : '') + stringifyCsv(rows);
}

function publishedManifests(root = 'src/apps') {
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => {
      const path = `${root}/${name}/meta.ts`;
      if (!existsSync(path)) return null;
      const source = readFileSync(path, 'utf8');
      return /["']?kind["']?\s*:\s*['"]game['"]/.test(source) &&
        /["']?published["']?\s*:\s*true/.test(source)
        ? name
        : null;
    })
    .filter(Boolean)
    .sort();
}

export function validateIdeaRegistry(text, apps = publishedManifests()) {
  const [header, ...rows] = parseCsv(text);
  const required = ['Rank', 'ID', 'Status', 'App_Slug'];
  for (const column of required) {
    if (!header.includes(column)) throw new Error(`Missing registry column: ${column}`);
  }
  if (rows.length !== 500) throw new Error(`Expected 500 idea rows, found ${rows.length}.`);
  const column = Object.fromEntries(required.map((key) => [key, header.indexOf(key)]));
  const ids = new Set();
  const ranks = new Set();
  const published = new Map();
  const merged = [];
  const counts = Object.fromEntries([...statuses].map((status) => [status, 0]));
  for (const row of rows) {
    const rank = Number(row[column.Rank]);
    const id = row[column.ID];
    const status = row[column.Status];
    const slug = row[column.App_Slug];
    const idNumber = /^G\d{3}$/.test(id) ? Number(id.slice(1)) : 0;
    if (idNumber < 1 || idNumber > 500 || ids.has(id)) {
      throw new Error(`Invalid or duplicate idea ID: ${id}`);
    }
    if (!Number.isInteger(rank) || rank < 1 || rank > 500 || ranks.has(rank)) {
      throw new Error(`Invalid or duplicate idea rank: ${row[column.Rank]}`);
    }
    if (!statuses.has(status)) throw new Error(`Invalid status for ${id}: ${status}`);
    ids.add(id);
    ranks.add(rank);
    counts[status]++;
    if (status === 'Published') {
      if (!slug || published.has(slug))
        throw new Error(`Missing or duplicate published app mapping for ${id}: ${slug}`);
      published.set(slug, id);
    } else if (status === 'Merged') merged.push({ id, slug });
    else if ((status === 'Idea' || status === 'Pilot') && slug) {
      throw new Error(`${status} idea ${id} cannot map to a live app.`);
    }
  }
  for (const rank of Array.from({ length: 500 }, (_, index) => index + 1)) {
    if (!ranks.has(rank)) throw new Error(`Missing idea rank ${rank}.`);
    const id = `G${String(rank).padStart(3, '0')}`;
    if (!ids.has(id)) throw new Error(`Missing idea ID ${id}.`);
  }
  for (const { id, slug } of merged) {
    if (!slug || !published.has(slug)) throw new Error(`Merged idea ${id} must map to a published app.`);
  }
  const appSet = new Set(apps);
  for (const slug of published.keys()) {
    if (!appSet.has(slug)) throw new Error(`Published registry row points to missing app ${slug}.`);
  }
  for (const slug of apps) {
    if (!published.has(slug)) throw new Error(`Published app ${slug} has no published idea row.`);
  }
  const designSystems = new Set();
  for (const slug of published.keys()) {
    const path = `src/apps/${slug}/DESIGN.md`;
    if (!existsSync(path)) throw new Error(`Published app ${slug} is missing its DESIGN.md.`);
    const design = readFileSync(path, 'utf8').trim();
    if (!design) throw new Error(`Published app ${slug} has an empty DESIGN.md.`);
    if (designSystems.has(design))
      throw new Error(`Published app ${slug} duplicates another DESIGN.md.`);
    designSystems.add(design);
  }
  return {
    counts,
    published: published.size,
    apps: appSet.size,
    designs: designSystems.size,
    total: rows.length,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const source = readFileSync(csvPath, 'utf8');
  if (process.argv.includes('--sync')) {
    writeFileSync(csvPath, withLifecycle(source));
  }
  const summary = validateIdeaRegistry(readFileSync(csvPath, 'utf8'));
  console.log(
    `Idea registry valid: ${summary.total} rows; ${summary.counts.Published} published; ${summary.counts.Merged} merged; ${summary.counts.Idea} ideas; ${summary.apps} live apps.`,
  );
}
