import assert from 'node:assert/strict';
import test from 'node:test';
import { addModulePreloads, moduleGraph } from '../scripts/preload.mjs';

const modules: Record<string, string> = {
  '/webgames/_astro/App.js':
    'import{t as e}from"./react.js";import"./side.js";const load=()=>import("./locale.js");',
  '/webgames/_astro/client.js': 'import{t}from"./react.js";export{x}from"./dom.js";',
  '/webgames/_astro/react.js': 'export{};',
  '/webgames/_astro/side.js': 'import"./react.js";',
  '/webgames/_astro/dom.js': 'export{};',
};
const read = (path: string) => {
  if (!(path in modules)) throw new Error('missing ' + path);
  return modules[path];
};

test('the module graph follows static imports once and leaves lazy ones out', () => {
  assert.deepEqual(moduleGraph(['/webgames/_astro/App.js', '/webgames/_astro/client.js'], read), [
    '/webgames/_astro/App.js',
    '/webgames/_astro/client.js',
    '/webgames/_astro/react.js',
    '/webgames/_astro/side.js',
    '/webgames/_astro/dom.js',
  ]);
});

test('a missing module fails the build', () => {
  assert.throws(() => moduleGraph(['/webgames/_astro/gone.js'], read), /missing/);
});

test('pages with an island preload its graph at the end of the head, others stay unchanged', () => {
  const island =
    '<html><head><title>x</title></head><body><astro-island component-url="/webgames/_astro/App.js" renderer-url="/webgames/_astro/client.js"></astro-island></body></html>';
  const html = addModulePreloads(island, read);
  assert.equal((html.match(/rel="modulepreload"/g) ?? []).length, 5);
  assert.ok(html.indexOf('modulepreload') > html.indexOf('</title>'));
  assert.ok(html.lastIndexOf('modulepreload') < html.indexOf('</head>'));
  assert.equal(addModulePreloads(html, read), html, 'packing twice adds nothing');
  const plain = '<html><head></head><body></body></html>';
  assert.equal(addModulePreloads(plain, read), plain);
});
