const STATIC_IMPORT = /\b(?:from|import)\s*["'](\.\.?\/[^"']+\.js)["']/g;
const ISLAND_SCRIPT = /\b(?:component|renderer)-url="([^"]+\.js)"/g;

/** Every script the entries need before they can run. Lazy `import()` calls are left out. */
export function moduleGraph(entries, read) {
  const found = new Set(entries);
  // A Set visits members added while it is being iterated.
  for (const path of found) {
    for (const [, specifier] of read(path).matchAll(STATIC_IMPORT)) {
      found.add(new URL(specifier, 'https://build.local' + path).pathname);
    }
  }
  return [...found];
}

/**
 * Astro only names an island's scripts inside the island, so a browser finds their imports one
 * round trip later. Listing the whole graph in the head lets it fetch everything at once.
 */
export function addModulePreloads(html, read) {
  if (html.includes('rel="modulepreload"')) return html;
  const entries = [...new Set([...html.matchAll(ISLAND_SCRIPT)].map((match) => match[1]))];
  if (entries.length === 0) return html;
  const links = moduleGraph(entries, read).map((path) => `<link rel="modulepreload" href="${path}">`);
  return html.replace('</head>', () => links.join('') + '</head>');
}
