import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { httpServer } from '../mcp/http.ts';

for (const mode of ['stdio', 'http'])
  test('empty game MCP surface via ' + mode, { timeout: 30000 }, async (t) => {
    const client = new Client({ name: 'contract', version: '1' });
    if (mode === 'stdio') {
      await client.connect(
        new StdioClientTransport({ command: process.execPath, args: ['mcp/stdio.ts'] }),
      );
    } else {
      const server = httpServer().listen(0, '127.0.0.1');
      t.after(() => {
        server.closeAllConnections();
        server.close();
      });
      await once(server, 'listening');
      const address = server.address();
      assert.ok(address && typeof address === 'object');
      const url = new URL('http://127.0.0.1:' + address.port + '/mcp');
      assert.equal((await fetch(url, { headers: { Origin: 'https://example.org' } })).status, 403);
      assert.equal((await fetch(url)).status, 405);
      assert.equal((await fetch(new URL('/other', url))).status, 404);
      await client.connect(new StreamableHTTPClientTransport(url));
    }

    t.after(() => client.close());
    assert.deepEqual((await client.listTools()).tools, []);
    const uri = 'lumi://web-games/examples';
    assert.ok((await client.listResources()).resources.some((resource) => resource.uri === uri));
    const { contents } = await client.readResource({ uri });
    assert.ok('text' in contents[0]);
    assert.deepEqual(JSON.parse(contents[0].text), {});
  });
