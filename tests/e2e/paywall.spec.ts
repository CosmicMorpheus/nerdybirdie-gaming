import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';

// The local test site: paywall build (dist-paywall) + the real access handlers with the six test accounts (scripts/test-site-server.ts).
const SITE = 'http://localhost:4323';
const LABEL = { free: 'Registered free user', owner: 'GTA guide owner', refunded: 'Refunded customer', discord: 'Discord-linked customer', admin: 'Administrator' } as const;
type Persona = 'guest' | keyof typeof LABEL;

async function signInAs(page: Page, persona: Persona) {
  await page.goto(SITE + '/library/');
  const button = page.getByRole('button', { name: persona === 'guest' ? 'Guest visitor' : LABEL[persona] });
  await button.click();
  // Pressed only after the session token is stored, so the next page load is signed in.
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.lib-list')).toBeVisible();
}
async function settled(page: Page) {
  await expect(page.locator('.own-notice', { hasText: 'Checking' })).toHaveCount(0);
}

test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ request }) => { await request.post(SITE + '/api/test/session', { data: { reset: true } }); });

for (const [persona, owns] of [['guest', false], ['free', false], ['refunded', false], ['owner', true], ['discord', true], ['admin', true]] as const) {
  test(`test account "${persona}": ${owns ? 'reads the full guide and can track' : 'sees the preview only, tracking off'}`, async ({ page }) => {
    await signInAs(page, persona);
    await page.goto(SITE + '/games/gta-vi/guides/walkthrough/');
    await expect(page.locator('.entry').first()).toBeVisible();
    await settled(page);
    if (owns) {
      await expect(page.locator('.locked-entry')).toHaveCount(0);
      await expect(page.locator('.entry .check').first()).toBeEnabled();
    } else {
      await expect(page.locator('.entry:not(.locked-entry)')).toHaveCount(0);
      await expect(page.locator('.own-notice')).toBeVisible();
    }
    await page.goto(SITE + '/games/gta-vi/achievements/');
    await expect(page.locator('.row').first()).toBeVisible();
    await settled(page);
    // The achievement list is free for everyone; ticking needs the guide.
    expect(await page.locator('.row').count()).toBeGreaterThan(40);
    if (owns) await expect(page.locator('.row .check').first()).toBeEnabled(); else await expect(page.locator('.row .check').first()).toBeDisabled();
    // Free sections are free for everyone.
    await page.goto(SITE + '/games/gta-vi/guides/tips/');
    await expect(page.locator('.entry').first()).toBeVisible();
    await expect(page.locator('.locked-entry')).toHaveCount(0);
  });
}

test('library states: refunded shows "Refunded or revoked", admin access shows as a support grant, Discord link is shown', async ({ page }) => {
  await signInAs(page, 'refunded');
  await expect(page.locator('.lib-item .tag').first()).toHaveText('Refunded or revoked');
  await signInAs(page, 'admin');
  await expect(page.getByText('Access granted by support')).toBeVisible();
  await signInAs(page, 'discord');
  await expect(page.getByText('cozmc_tester')).toBeVisible();
  await expect(page.locator('#cz-h')).toHaveText('COZMC community');
});

test('simulated purchase: pending does not unlock, purchase unlocks, refund locks again', async ({ page }) => {
  await page.request.post(SITE + '/api/test/session', { data: { reset: true } });
  // A pending payment never unlocks (refunded customer tries again; payment not cleared yet).
  await signInAs(page, 'refunded');
  await page.goto(SITE + '/games/gta-vi/unlock/');
  await page.getByRole('button', { name: 'Pending payment' }).click();
  await expect(page.getByText('Your purchase is pending with Google Play')).toBeVisible();
  await page.goto(SITE + '/games/gta-vi/guides/walkthrough/');
  await expect(page.locator('.locked-entry').first()).toBeVisible();
  // A completed purchase unlocks; a refund locks it again.
  await signInAs(page, 'free');
  await page.goto(SITE + '/games/gta-vi/unlock/');
  await page.getByRole('button', { name: 'Test purchase' }).click();
  await expect(page.getByText('You own this guide')).toBeVisible();
  await page.goto(SITE + '/games/gta-vi/guides/walkthrough/');
  await expect(page.locator('.entry').first()).toBeVisible();
  await expect(page.locator('.locked-entry')).toHaveCount(0);
  await page.goto(SITE + '/games/gta-vi/unlock/');
  await page.getByRole('button', { name: 'Refund' }).click();
  await expect(page.locator('.unlock-panel .notice.error')).toBeVisible();
  await page.goto(SITE + '/games/gta-vi/guides/walkthrough/');
  await expect(page.locator('.locked-entry').first()).toBeVisible();
  await page.request.post(SITE + '/api/test/session', { data: { reset: true } });
});

test('direct requests: premium content and admin lookups refuse anyone without the right account', async ({ request }) => {
  expect((await request.get(SITE + '/api/guides/gta-vi/content')).status()).toBe(401);
  const token = async (persona: string) => (await (await request.post(SITE + '/api/test/session', { data: { persona } })).json()).token as string;
  const free = await token('free');
  const r = await request.get(SITE + '/api/guides/gta-vi/content?owned=1', { headers: { authorization: `Bearer ${free}`, 'x-owned': 'true' } });
  expect(r.status()).toBe(403);
  expect((await request.get(SITE + '/api/guides/gta-vi/content', { headers: { authorization: 'Bearer nbtest.owner.9999999999.forged-signature-forged-signature-forged0' } })).status()).toBe(401);
  expect((await request.get(SITE + '/api/admin/customer?user=test-owner', { headers: { authorization: `Bearer ${await token('owner')}` } })).status()).toBe(403);
  const ok = await request.get(SITE + '/api/guides/gta-vi/content', { headers: { authorization: `Bearer ${await token('owner')}` } });
  expect(ok.status()).toBe(200);
  expect(ok.headers()['cache-control']).toBe('private, no-store');
});

test('merged UX features follow the paywall: search, labels, planner and progress', async ({ page }) => {
  await signInAs(page, 'guest');
  // Guides index: search first, paid entries found by title and labelled "Full guide", the legend explains it.
  await page.goto(SITE + '/games/gta-vi/guides/');
  await settled(page);
  await page.getByRole('searchbox').first().fill('Just a Scratch');
  const hit = page.locator('.locked-entry', { hasText: 'Just a Scratch' }).first();
  await expect(hit).toBeVisible();
  await expect(hit.locator('.tag.full')).toHaveText('Full guide');
  await expect(hit.getByRole('link', { name: /What's in the full guide/ })).toHaveAttribute('href', '/games/gta-vi/unlock/');
  await page.getByText('What the labels mean').click();
  await expect(page.locator('.legend-box .tag.full')).toBeVisible();
  // Free sections stay full, including the controls section.
  await page.goto(SITE + '/games/gta-vi/guides/controls/');
  await settled(page);
  await expect(page.locator('.locked-entry')).toHaveCount(0);
  // Site search: a paid entry shows its title and "In the full guide", never its text.
  await page.goto(SITE + '/search/?q=Just%20a%20Scratch');
  await expect(page.getByText('Walkthrough · In the full guide').first()).toBeVisible();
  // Tonight planner: ideas show, but checking off and favorites wait for the full guide.
  await page.goto(SITE + '/');
  await page.getByRole('button', { name: 'An evening' }).click();
  await expect(page.locator('.plan-item').first()).toBeVisible();
  await expect(page.locator('.plan-item .check').first()).toBeDisabled();
  await expect(page.getByText('Checking things off and saving favorites come with the full guide.')).toBeVisible();
  // My Progress: the finale checklist (walkthrough advice) isn't in a paywall build's page.
  await page.goto(SITE + '/progress/');
  await expect(page.getByRole('heading', { name: 'Guide checklist' })).toBeVisible();
  await expect(page.getByText('Ready for the finale?')).toHaveCount(0);
  expect(await page.content()).not.toContain('A manual save made before Protective Custody');
  // Nothing on the test site names a price or a subscription.
  for (const path of ['/', '/games/', '/games/gta-vi/unlock/', '/community/']) {
    await page.goto(SITE + path);
    expect(await page.locator('body').innerText()).not.toMatch(/\$\d|subscribe now|monthly plan|per month/i);
  }
});

test('ASK only answers from paid entries for owners', async ({ page }) => {
  await signInAs(page, 'guest');
  const idx = await (await page.request.get(SITE + '/data/gta-vi/ask-index.json')).json();
  const entryDocs = idx.docs.filter((d: { kind: string }) => d.kind === 'entry');
  expect(entryDocs.length).toBeGreaterThan(0);
  // Only the free sections' labels (read from game.json, so a renamed or added free section doesn't break this).
  const g = JSON.parse(readFileSync('content/games/gta-vi/game.json', 'utf8'));
  const free = g.guideCategories.filter((c: { id: string }) => g.access.freeSections.includes(c.id)).map((c: { label: string }) => c.label);
  expect(entryDocs.every((d: { category: string }) => free.includes(d.category))).toBe(true);
});

test('account deletion page works without the app and says honestly that accounts are not open yet', async ({ page }) => {
  await page.goto(SITE + '/account/delete/');
  await expect(page.getByRole('heading', { name: 'Delete your account', level: 1 })).toBeVisible();
  await expect(page.getByText("Accounts aren't open yet")).toBeVisible();
  await expect(page.getByRole('heading', { name: "What's kept" })).toBeVisible();
  // No sign-in, no delete: the endpoint refuses where real accounts aren't set up.
  expect((await page.request.post(SITE + '/api/account/delete', { data: { confirm: 'DELETE' } })).status()).toBeGreaterThanOrEqual(400);
});

for (const path of ['/library/', '/games/gta-vi/unlock/', '/games/gta-vi/guides/walkthrough/', '/account/delete/']) {
  test(`axe: no serious accessibility issues on the test site's ${path}`, async ({ page }) => {
    await page.goto(SITE + path);
    await page.waitForTimeout(600);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });
}

test('@phone test site pages fit a phone: no sideways scroll', async ({ page }) => {
  for (const path of ['/library/', '/games/gta-vi/unlock/', '/games/gta-vi/guides/walkthrough/', '/account/delete/']) {
    await page.goto(SITE + path);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});
