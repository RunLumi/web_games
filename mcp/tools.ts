import examples from './examples.json' with { type: 'json' };
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';

/** Retained so preserved legacy MCP helpers continue to type-check. */
export type ImageArgs = { base64: string; format: 'jpeg' | 'webp'; edge: number; quality: number };

/** No games are published yet, so the server advertises no game tools. */
export function createServer(remote = false) {
  const notice = remote
    ? 'Remote processing on Cloudflare. Send only non-sensitive data. Use local MCP for private inputs. '
    : '';
  const server = new McpServer(
    { name: 'lumi-web-games', version: '1.0.0' },
    {
      instructions:
        notice + 'No game rules tools are published yet. Read lumi://web-games/examples for examples.',
    },
  );
  server.server.registerCapabilities({ tools: { listChanged: false } });
  server.server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: [] }));
  server.registerResource(
    'examples',
    'lumi://web-games/examples',
    {
      description: 'Runnable tools/call arguments keyed by published game name.',
      mimeType: 'application/json',
    },
    (uri) => ({
      contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(examples) }],
    }),
  );
  return server;
}
