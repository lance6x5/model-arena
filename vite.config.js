import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CONNECT_SRC, OPEN_CONNECT_SRC } from './src/lib/csp.js';
import { validatePricing } from './src/lib/pricing.js';
import { renderRows, renderSources, DEFAULT_CALC } from './src/lib/calcRender.js';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const r = (p) => fileURLToPath(new URL(p, import.meta.url));

// Content Security Policy, injected only into the production build (the Vite dev
// server relies on inline scripts for HMR, which this policy would block).
// connect-src: see src/lib/csp.js.
//   strict (index.html, cost-calculator/): exact provider hosts, localhost, the visit counter.
//   open   (open/index.html only): strict + "https:" so a remote custom endpoint can be reached.
const csp = (connect) =>
  [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src ${connect.join(' ')}`,
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');

function securityPlugin() {
  return {
    name: 'duelbench-csp',
    apply: 'build',
    transformIndexHtml(html, ctx) {
      const isOpen = /[\\/]open[\\/]index\.html$/.test(ctx.filename || '') || ctx.path === '/open/index.html';
      const mode = isOpen ? 'open' : 'strict';
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp(isOpen ? OPEN_CONNECT_SRC : CONNECT_SRC)}" />\n    <meta name="duelbench-build" content="${mode}" />`
      );
    },
  };
}

// Pre-render the cost calculator's default table and "last updated" date from
// public/data/pricing.json (the single price source) so the page is crawlable
// and useful without JavaScript. Runs in dev and build.
function pricingPlugin() {
  return {
    name: 'duelbench-pricing-prerender',
    transformIndexHtml(html) {
      if (!html.includes('<!--PRICING_ROWS-->') && !html.includes('%PRICING_LAST_UPDATED%')) return html;
      const pricing = validatePricing(JSON.parse(readFileSync(r('./public/data/pricing.json'), 'utf8')));
      return html
        .replaceAll('%PRICING_LAST_UPDATED%', pricing.lastUpdated)
        .replace('<!--PRICING_ROWS-->', renderRows(pricing, DEFAULT_CALC))
        .replace('<!--PRICING_SOURCES-->', renderSources(pricing));
    },
  };
}

// base must match the GitHub repo name so assets resolve on GitHub Pages.
export default defineConfig({
  base: '/model-arena/',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    rollupOptions: {
      input: {
        main: r('./index.html'),
        open: r('./open/index.html'),
        calculator: r('./cost-calculator/index.html'),
      },
    },
  },
  plugins: [
    react(),
    pricingPlugin(),
    securityPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'logo.svg', 'mark.svg', 'apple-touch-icon.png', 'silverlight-mark.svg', 'data/pricing.json'],
      manifest: {
        id: '/model-arena/',
        name: 'Duelbench - AI Model Arena',
        short_name: 'Duelbench',
        description: 'Send one prompt to 2-4 AI models side by side with your own keys. Compare answers, speed, tokens and cost.',
        theme_color: '#4a2f1c',
        background_color: '#f5efe2',
        display: 'standalone',
        start_url: '/model-arena/',
        scope: '/model-arena/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'mark.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,json,woff2}'],
        globIgnores: ['**/og-*.png'],
        navigateFallback: 'index.html',
        // The calculator and open build are real pages, not SPA routes.
        navigateFallbackDenylist: [/\/cost-calculator\//, /\/open\//],
        // No runtimeCaching on purpose: the service worker only serves the precached
        // app shell (incl. data/pricing.json). Cross-origin calls (AI providers, custom
        // endpoints, the anonymous visit counter in src/lib/visits.js) are never
        // cached or intercepted.
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
  },
});
