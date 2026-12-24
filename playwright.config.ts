import { defineConfig } from '@playwright/test';

const testPort = Number(process.env.WEBGAMES_E2E_PORT ?? 8787);
if (!Number.isInteger(testPort) || testPort < 1024 || testPort > 64535) {
  throw new Error('WEBGAMES_E2E_PORT must be an integer between 1024 and 64535.');
}
const testOrigin = `http://127.0.0.1:${testPort}`;

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  // Every test opens its own page, so CI can split them evenly between machines.
  fullyParallel: true,
  workers: 2,
  reporter: 'list',
  timeout: 60000,
  use: {
    baseURL: testOrigin,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `"${process.execPath}" node_modules/wrangler/bin/wrangler.js dev --ip 127.0.0.1 --local --port ${testPort} --inspector-port ${testPort + 1000} --infer-origin-from-routes=false`,
    url: `${testOrigin}/webgames`,
    timeout: 120000,
    env: {
      WRANGLER_SEND_METRICS: 'false',
      CLOUDFLARE_CF_FETCH_ENABLED: 'false',
      WRANGLER_HIDE_BANNER: 'true',
    },
  },
});
