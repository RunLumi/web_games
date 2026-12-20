import { test, expect } from '@playwright/test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const path = '/webgames/mcp';
test('public MCP rejects unsafe requests and prevents caching', async ({ request }) => {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  const response = await request.get(path);
  expect(response.status()).toBe(405);
  expect(response.headers().allow).toBe('POST');
  expect(response.headers()['cache-control']).toContain('no-store');
  expect(response.headers()['access-control-allow-origin']).toBeUndefined();
  expect(
    (
      await request.post(path, { headers: { ...headers, Origin: 'https://example.org' }, data: '{}' })
    ).status(),
  ).toBe(403);
  expect((await request.post(path, { data: 'a' })).status()).toBe(415);
  expect((await request.post(path + '?x=1', { headers, data: '{}' })).status()).toBe(400);
  for (const data of ['null', '[]', '{"private":"test-value"']) {
    const bad = await request.post(path, { headers, data });
    expect(bad.status()).toBe(400);
    expect(await bad.text()).not.toContain('test-value');
  }
  expect((await request.post(path, { headers, data: 'x'.repeat(1048577) })).status()).toBe(413);
});
test('Cloudflare MCP exposes no tools until a game is published', async ({ baseURL }) => {
  const client = new Client({ name: 'edge-check', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(path, baseURL)));
  try {
    const { tools } = await client.listTools();
    expect(tools).toEqual([]);
    const uri = 'lumi://web-games/examples';
    const { contents } = await client.readResource({ uri });
    const content = contents[0];
    if (!('text' in content)) throw new Error('The examples resource must be text.');
    expect(JSON.parse(content.text)).toEqual({});
  } finally {
    await client.close();
  }
});
