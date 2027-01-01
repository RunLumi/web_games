import { createServer as listen } from 'node:http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createServer } from './tools.ts';

const BODY_LIMIT_BYTES = 1_048_576;
const SECURITY_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'X-Robots-Tag': 'noindex',
};

export function httpServer() {
  return listen(async (req, res) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
    const addr = req.socket.localPort;
    if (req.headers.host !== '127.0.0.1:' + addr || req.headers.origin !== undefined)
      return res.writeHead(403).end();
    let url: URL;
    try {
      url = new URL(req.url ?? '/', 'http://127.0.0.1:' + addr);
    } catch {
      return res.writeHead(400).end();
    }
    if (url.pathname !== '/mcp') return res.writeHead(404).end();
    if (url.search) return res.writeHead(400).end();
    if (req.method !== 'POST') return res.writeHead(405, { Allow: 'POST' }).end();
    const contentType = req.headers['content-type']?.split(';')[0].trim().toLowerCase();
    if (contentType !== 'application/json' || req.headers['content-encoding'] !== undefined)
      return res.writeHead(415).end();
    if (Number(req.headers['content-length']) > BODY_LIMIT_BYTES) return res.writeHead(413).end();
    let server: ReturnType<typeof createServer> | undefined;
    try {
      let size = 0;
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > BODY_LIMIT_BYTES) return res.writeHead(413).end();
        chunks.push(chunk);
      }
      const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
      const body: unknown = JSON.parse(text);
      if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        typeof (body as { method?: unknown }).method !== 'string'
      ) {
        return res.writeHead(400).end();
      }
      server = createServer();
      res.once('close', () => void server?.close());
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch {
      if (!res.headersSent) res.writeHead(400);
      res.end();
    }
  });
}
if (import.meta.main)
  httpServer().listen(8788, '127.0.0.1', () => console.error('Listening on http://127.0.0.1:8788/mcp'));
