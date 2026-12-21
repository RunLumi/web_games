import examples from './examples.json' with { type: 'json' };
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { applyMove, createGame, type Edge } from '../src/apps/dots-and-boxes/rules.ts';
import {
  checkQuestionAnswer,
  generateQuestion,
  visibleQuestion,
} from '../src/apps/mental-math-sprint/rules.ts';

/** Retained so preserved legacy MCP helpers continue to type-check. */
export type ImageArgs = { base64: string; format: 'jpeg' | 'webp'; edge: number; quality: number };

export function createServer(remote = false) {
  const notice = remote
    ? 'Remote processing on Cloudflare. Send only non-sensitive data. Use local MCP for private inputs. '
    : '';
  const server = new McpServer(
    { name: 'lumi-web-games', version: '1.0.0' },
    {
      instructions:
        notice +
        'Use game tools to run the same pure rules as the browser games. Inputs are bounded and never stored. Read lumi://web-games/examples for examples.',
    },
  );
  server.server.registerCapabilities({ tools: { listChanged: false } });
  server.registerTool(
    'dots-and-boxes',
    {
      title: 'Dots and Boxes rules',
      description:
        'Replay a bounded list of legal same-screen Dots and Boxes moves and return the board, scores and next player. This tool does not connect players or save game state.',
      inputSchema: {
        rows: z.number().int().min(1).max(6).default(3),
        cols: z.number().int().min(1).max(6).default(3),
        moves: z
          .array(
            z.object({
              orientation: z.enum(['horizontal', 'vertical']),
              row: z.number().int().min(0).max(6),
              col: z.number().int().min(0).max(6),
            }),
          )
          .max(84)
          .default([]),
      },
    },
    ({ rows, cols, moves }) => {
      try {
        let state = createGame(rows, cols);
        for (const edge of moves as Edge[]) state = applyMove(state, edge).state;
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                coordinateSystem:
                  'row and column start at 0; row 0 is at the top; columns increase left to right',
                status: state.status,
                turn: state.turn + 1,
                scores: state.scores,
                moves: state.moves,
                horizontal: state.horizontal,
                vertical: state.vertical,
                boxes: state.boxes,
              }),
            },
          ],
        };
      } catch (error) {
        return {
          isError: true,
          content: [
            { type: 'text', text: error instanceof Error ? error.message : 'Invalid game state.' },
          ],
        };
      }
    },
  );
  server.registerTool(
    'mental-math-sprint',
    {
      title: 'Mental math sprint rules',
      description:
        'Generate a seeded arithmetic question without revealing its answer, or check an explicitly supplied answer against the same pure sprint rules used in the browser. The tool does not run a timer or save results.',
      inputSchema: {
        action: z.enum(['question', 'check']).default('question'),
        seed: z.number().int().min(0).max(0xffff_ffff),
        index: z.number().int().min(0).max(1_000_000).default(0),
        level: z.number().int().min(0).max(100).default(0),
        answer: z.number().int().min(0).max(1_000_000).optional(),
      },
    },
    ({ action, seed, index, level, answer }) => {
      try {
        const question = generateQuestion(seed, index, level);
        if (action === 'question') {
          return {
            content: [{ type: 'text', text: JSON.stringify({ question: visibleQuestion(question) }) }],
          };
        }
        if (answer === undefined) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'An answer is required for the check action.' }],
          };
        }
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ correct: checkQuestionAnswer(seed, index, level, answer) }),
            },
          ],
        };
      } catch (error) {
        return {
          isError: true,
          content: [
            { type: 'text', text: error instanceof Error ? error.message : 'Invalid question request.' },
          ],
        };
      }
    },
  );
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
