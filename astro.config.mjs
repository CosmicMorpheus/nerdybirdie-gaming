// @ts-check
import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';

// The test site (a separate Netlify project with NB_ENV=staging) shares this repo's netlify.toml, whose production SITE_URL and
// PUBLIC_INDEXABLE would otherwise apply to it. On staging the canonical address is the deploy's own URL and nothing is indexed.
const staging = process.env.NB_ENV === 'staging';
// SITE_URL is unset until the founder confirms a domain. Without it there are no canonical URLs or sitemap.
const site = (staging ? process.env.URL : process.env.SITE_URL) || undefined;
// NBG_FIXTURES=1 builds a test-only copy of the site from content/fixtures into dist-test/. Never deploy it.
const fixtures = process.env.NBG_FIXTURES === '1';

export default defineConfig({
  site,
  // NB_OUT_DIR lets the local test-site build (paywall on) sit beside the normal one: npm run test-site:build.
  outDir: fixtures ? './dist-test' : process.env.NB_OUT_DIR || './dist',
  trailingSlash: 'always',
  integrations: [preact(), ...(site && !staging ? [sitemap({ filter: (p) => !/\/(data|search|review|account|library|admin|404)\b/.test(p) })] : [])],
  vite: { define: { __NBG_FIXTURES__: JSON.stringify(fixtures), __NB_STAGING__: JSON.stringify(staging) } },
});
