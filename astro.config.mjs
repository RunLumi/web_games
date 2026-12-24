import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { recordGameStyles } from './scripts/game-styles.mjs';

export default defineConfig({
  site: 'https://runlumi.app',
  base: '/webgames',
  outDir: './dist/webgames',
  output: 'static',
  trailingSlash: 'never',
  integrations: [react()],
  vite: { plugins: [tailwindcss(), recordGameStyles('/webgames')] },
  devToolbar: { enabled: false },
  markdown: { syntaxHighlight: false },
  security: {
    csp: {
      directives: [
        "connect-src 'self' https://*.google-analytics.com https://*.google.com",
        "img-src 'self' blob: data: https://www.googletagmanager.com https://*.google-analytics.com",
      ],
      scriptDirective: {
        resources: ["'self'", 'https://www.googletagmanager.com'],
      },
      styleDirective: { resources: [{ resource: "'unsafe-inline'", kind: 'attribute' }] },
    },
  },
  build: { inlineStylesheets: 'never' },
});
