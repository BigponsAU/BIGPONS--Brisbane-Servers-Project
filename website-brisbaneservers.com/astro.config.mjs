import { defineConfig } from 'astro/config';
import fs from 'node:fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const siteBuildId = String(
  process.env.CF_PAGES_COMMIT_SHA || process.env.PUBLIC_BUILD_ID || 'local-dev',
).slice(0, 12);

function writePublicBuildId() {
  fs.writeFileSync(path.join(__dirname, 'public', 'build-id.txt'), `${siteBuildId}\n`, 'utf8');
}

/** Canonical origin for URLs, sitemap, and social previews. Override per env (Cloudflare Pages, preview deploys). */
const rawSite = process.env.PUBLIC_SITE_URL ?? 'https://brisbaneservers.com';
const site = rawSite.replace(/\/$/, '');
const rawBase = process.env.PUBLIC_SITE_BASE ?? '/';
const base = rawBase === '/' ? '/' : `/${rawBase.replace(/^\/+|\/+$/g, '')}/`;

// https://astro.build/config
export default defineConfig({
  site,
  base,
  srcDir: './src',
  // Astro 7 defaults compressHTML to 'jsx', which drops spaces between inline tags.
  // Keep the previous HTML-aware compression so existing markup spacing stays intact.
  compressHTML: true,
  // Production SEO: static HTML + publish-public-surfaces.ts (CDN purge + Pages deploy hook).
  // SSR for /resources/** deferred — Pages SESSION KV caused prod 500; static path is canonical.
  output: 'static',
  integrations: [
    {
      name: 'brisbane-build-id',
      hooks: {
        'astro:config:setup': () => {
          writePublicBuildId();
        },
        'astro:build:start': () => {
          writePublicBuildId();
        },
      },
    },
  ],
  server: {
    port: 3000,
    host: true,
  },
  build: {
    assets: 'assets',
    inlineStylesheets: 'auto',
  },
  vite: {
    define: {
      'import.meta.env.PUBLIC_BUILD_ID': JSON.stringify(siteBuildId),
    },
    resolve: {
      alias: {
        '~': path.resolve(__dirname, './src'),
        '@voice-framework': path.resolve(__dirname, '../voice-framework'),
      }
    },
    server: {
      watch: {
        usePolling: false,
        interval: 100
      },
    },
    build: {
      cssCodeSplit: true,
      cssMinify: true,
      assetsInlineLimit: 4096,
      rolldownOptions: {
        output: {
          // Keep shared portal helpers out of account-workspace-app so lazy panels
          // (admin-users, etc.) do not create a circular chunk import.
          codeSplitting: {
            groups: [
              {
                name: 'portal-shared',
                test: /\/src\/scripts\/(?:portal-confirm-dialog|portal-markov-tracker|account-workspace-utils)(?:\.[cm]?[jt]s)?/,
              },
            ],
          },
        },
      },
    },
    esbuild: {
      target: 'es2020',
      keepNames: true,
      charset: 'utf8',
      legalComments: 'none',
      logLevel: 'warning',
      platform: 'browser',
      sourcemap: process.env.NODE_ENV === 'development' ? 'inline' : false
    },
    css: {
      postcss: undefined,
    },
    dev: {
      sourcemap: {
        css: true,
      },
    },
  }
});
