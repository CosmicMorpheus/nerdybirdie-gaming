import { defineConfig, devices } from '@playwright/test';

// Three builds: the real site (dist/), the fixture test build (dist-test/) and the paid-guides test site (dist-paywall/). `npm run e2e` builds both first.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  // The test machine runs several browsers at once; give hydration a little headroom.
  workers: 3,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: { trace: 'off' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, grepInvert: /@phone/ },
    { name: 'phone', use: { ...devices['Pixel 7'] }, grep: /@phone/ },
  ],
  webServer: [
    { command: 'node scripts/serve.mjs dist 4321', port: 4321, reuseExistingServer: false },
    { command: 'node scripts/serve.mjs dist-test 4322', port: 4322, reuseExistingServer: false },
    // The test site (paywall build + real access handlers, test accounts): `npm run e2e` builds dist-paywall and the server bundle first.
    { command: 'node .test-site/server.mjs dist-paywall 4323', port: 4323, reuseExistingServer: false },
  ],
});
