import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const REAL = 'http://localhost:4321';
const PAGES = ['/', '/games/', '/games/gta-vi/', '/games/gta-vi/achievements/', '/games/gta-vi/guides/', '/games/gta-vi/guides/tips/', '/games/gta-vi/guides/fun/', '/games/gta-vi/guides/controls/', '/games/gta-vi/guides/secrets/', '/games/gta-vi/guides/settings/', '/games/gta-vi/guides/walkthrough/', '/games/gta-vi/guides/collectibles/', '/games/gta-vi/map/', '/account/', '/progress/', '/search/', '/about/', '/privacy/', '/corrections/', '/credits/', '/updates/', '/community/'];

test('COZMC links are exact, separate, and open safely', async ({ page }) => {
  await page.goto(REAL + '/');
  const panel = page.locator('section.cozmc');
  await expect(panel.getByRole('link', { name: /Join the COZMC Discord/ })).toHaveAttribute('href', 'https://discord.gg/VBeBE7MSSq');
  await expect(panel.getByRole('link', { name: /Explore COZMC.US/ })).toHaveAttribute('href', 'https://cozmc.us/');
  for (const a of await page.locator('a[target=_blank]').all()) await expect(a).toHaveAttribute('rel', /noopener/);
  await expect(page.locator('footer').getByRole('link', { name: /COZMC Discord/ })).toBeVisible();
  await expect(page.locator('header').getByRole('link', { name: /COZMC Discord/ })).toBeVisible();
});

test('preview build is not indexable', async ({ page, request }) => {
  await page.goto(REAL + '/');
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
  expect(await (await request.get(REAL + '/robots.txt')).text()).toContain('Disallow: /');
});

test('achievements: real Xbox and PS5 lists, spoiler-safe, ticks saved per platform', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/achievements/');
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  const rows = page.locator('li.row');
  await expect(rows).toHaveCount(54);
  await expect(page.locator('li.row', { hasText: 'A Long Road' })).toContainText('100G');
  // Story trophies stay hidden until revealed; their text isn't in the page.
  await expect(page.locator('body')).not.toContainText('Operation Savage Glory');
  await expect(page.locator('li.row', { hasText: 'Positive Mental Attitude' })).toContainText('Missable');
  await page.locator('li.row', { hasText: 'Cunning Stunts' }).getByRole('checkbox').check();
  await page.getByRole('radio', { name: 'PS5' }).check();
  await expect(rows).toHaveCount(55);
  await expect(page.locator('li.row', { hasText: 'Vice Got a Price!' })).toContainText('Platinum');
  await expect(page.locator('li.row', { hasText: 'Cunning Stunts' }).getByRole('checkbox')).not.toBeChecked();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('nbg:progress')!));
  expect(Object.keys(saved.contexts['gta-vi|xbox-series'].completed)).toContain('gta-vi:xbox:cunning-stunts');
});

test('the public build contains no fixture data', () => {
  const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
  for (const f of walk('dist').filter((f) => /\.(html|json|js)$/.test(f))) {
    expect(readFileSync(f, 'utf8'), f).not.toMatch(/FIXTURE|Fixture objective|TEST BUILD/);
  }
});

test('platforms come from the official source and PC is not claimed', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/');
  await expect(page.getByText('Xbox Series X|S · PlayStation 5')).toBeVisible();
  await expect(page.getByRole('link', { name: /Rockstar Games: Grand Theft Auto VI Now Available/ })).toHaveAttribute('href', 'https://www.rockstargames.com/newswire/article/39akk424a9oo53');
});

for (const path of PAGES) {
  test(`axe: no serious accessibility issues on ${path}`, async ({ page }) => {
    await page.goto(REAL + path);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([]);
  });
}

test('@phone no sideways scrolling at phone and 320px widths', async ({ page }) => {
  for (const w of [320, 390]) {
    await page.setViewportSize({ width: w, height: 800 });
    for (const path of PAGES) {
      await page.goto(REAL + path);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over, `${path} at ${w}px`).toBeLessThanOrEqual(0);
    }
  }
});

test('@phone mobile menu has both community links', async ({ page }) => {
  await page.goto(REAL + '/');
  await page.getByText('Menu', { exact: true }).click();
  const sheet = page.locator('.sheet');
  await expect(sheet.getByRole('link', { name: /Join the COZMC Discord/ })).toHaveAttribute('href', 'https://discord.gg/VBeBE7MSSq');
  await expect(sheet.getByRole('link', { name: /Explore COZMC.US/ })).toHaveAttribute('href', 'https://cozmc.us/');
});

test('@phone GTA VI crew callout: exact copy, central invite, optional, after the guide', async ({ page }) => {
  for (const path of ['/games/gta-vi/', '/games/gta-vi/guides/', '/games/gta-vi/guides/tips/']) {
    await page.goto(REAL + path);
    const c = page.locator('aside.cz-inline.crew');
    await expect(c, path).toHaveCount(1);
    await expect(c.getByRole('heading', { level: 2 })).toHaveText('Find your GTA crew.');
    await expect(c).toContainText('Join the COZMC Discord to trade tips, meet players on your platform, and hear about future crew nights.');
    await expect(c).toContainText('Optional: the guides work the same whether you join or not.');
    expect(await c.innerText(), `${path}: no promises`).not.toMatch(/guarantee|server|reserve|lobby/i);
    const join = c.getByRole('link', { name: /^Join the COZMC Discord/ });
    await expect(join).toHaveAttribute('href', 'https://discord.gg/VBeBE7MSSq');
    await expect(join).toHaveAttribute('target', '_blank');
    await expect(join).toHaveAttribute('rel', /noopener/);
    await expect(c.getByRole('link', { name: /^cozmc\.us/ })).toHaveAttribute('href', 'https://cozmc.us/');
    const h1 = await page.locator('h1').boundingBox();
    const box = await c.boundingBox();
    expect(box!.y, `${path}: callout sits below the page content`).toBeGreaterThan(h1!.y + 200);
  }
  // The guide works without joining: entries show and open with no Discord step.
  await page.goto(REAL + '/games/gta-vi/guides/tips/');
  const first = page.locator('li.entry').first();
  await first.getByRole('button', { name: /More details/ }).click();
  await expect(first.locator('summary', { hasText: 'Sources and last checked' })).toBeVisible();
  // Other pages keep the general strip.
  await page.goto(REAL + '/games/gta-vi/achievements/');
  await expect(page.locator('aside.cz-inline.crew')).toHaveCount(0);
  await expect(page.locator('aside.cz-inline')).toHaveCount(1);
});

test('@phone story chapter: ask once, hide later chapters, show anyway, remember, deep links still open', async ({ page }) => {
  const W = REAL + '/games/gta-vi/guides/walkthrough/';
  await page.goto(W);
  const ask = page.locator('.story-ask');
  await expect(ask.getByRole('heading', { name: 'Where are you in the story?' })).toBeVisible();
  await ask.getByRole('button', { name: 'Chapter 2', exact: true }).click();
  await expect(ask).toHaveCount(0);
  await expect(page.locator('.story-line')).toContainText('Up to Chapter 2');
  await expect(page.locator('h2.chapter-h')).toHaveText([/^Chapter 1/, /^Chapter 2/]);
  await expect(page.locator('#entry-mission-bird-in-the-hand')).toHaveCount(0);
  const note = page.locator('.later-note').first();
  await expect(note).toContainText(/entries from Chapter 3 onwards are hidden/);
  await note.getByRole('button', { name: /Show them anyway/ }).click();
  await expect(page.locator('#entry-mission-bird-in-the-hand')).toBeVisible();
  await expect(page.locator('#entry-mission-bird-in-the-hand .tag.ahead')).toContainText('ahead of you');
  // Remembered on this device, and the "show anyway" choice is not.
  await page.reload();
  await expect(page.locator('.story-line')).toContainText('Up to Chapter 2');
  await expect(page.locator('#entry-mission-bird-in-the-hand')).toHaveCount(0);
  // A link straight to a later entry still opens it.
  await page.goto(W + '#entry-mission-bird-in-the-hand');
  await expect(page.locator('#entry-mission-bird-in-the-hand')).toBeVisible();
  // Search and the picker follow it too.
  await page.goto(REAL + '/search/?q=bird%20in%20the%20hand');
  await expect(page.locator('.later-note')).toContainText('from story chapters you haven\'t reached');
  await expect(page.locator('.results li')).toHaveCount(0);
  await page.locator('.later-note').getByRole('button', { name: /Show (it|them) anyway/ }).click();
  await expect(page.locator('.results li', { hasText: 'Bird in the Hand' })).toBeVisible();
  // Change it: finished the story shows everything.
  await page.goto(W);
  await page.locator('.story-line').getByRole('button', { name: /Change/ }).click();
  await page.locator('.story-ask').getByRole('button', { name: 'Finished the story' }).click();
  await expect(page.locator('h2.chapter-h')).toHaveCount(5);
  await expect(page.locator('.later-note')).toHaveCount(0);
});

test('@phone story chapter: skipping shows everything, and sections without chapters never ask', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/guides/controls/');
  await expect(page.locator('li.entry').first()).toBeVisible();
  await expect(page.locator('.story-ask')).toHaveCount(0);
  await page.goto(REAL + '/games/gta-vi/guides/walkthrough/');
  await page.locator('.story-ask').getByRole('button', { name: /Skip: show every chapter/ }).click();
  await expect(page.locator('.story-line')).toContainText('Showing every chapter');
  await expect(page.locator('h2.chapter-h')).toHaveCount(5);
});

test('goal hubs group the quest board without changing any section link', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/guides/');
  const hubs = ['Fun tonight', 'Play the story', 'Stronger & richer', 'Go for 100%', 'Set up'];
  await expect(page.locator('h2.hub-h')).toHaveText(hubs);
  await expect(page.locator('.hub-jump a')).toHaveText(hubs);
  const inHub = (hub: string) => page.locator('section.hub', { has: page.getByRole('heading', { name: hub, exact: true }) });
  await expect(inHub('Fun tonight').locator('.quest h3')).toHaveText(['Fun things to do', 'Easter eggs & secrets', 'Optional missions & activities']);
  await expect(inHub('Play the story').getByRole('link', { name: /Walkthrough/ })).toHaveAttribute('href', '/games/gta-vi/guides/walkthrough/');
  await expect(inHub('Go for 100%').getByRole('link', { name: /Achievements & trophies tracker/ })).toHaveAttribute('href', '/games/gta-vi/achievements/');
  await expect(inHub('Go for 100%').getByRole('link', { name: /^Map/ })).toHaveAttribute('href', '/games/gta-vi/map/');
  await page.locator('.hub-jump a', { hasText: 'Set up' }).click();
  await expect(page).toHaveURL(/#goal-setup$/);
  await page.goto(REAL + '/games/gta-vi/');
  await expect(page.locator('h3.hub-h3')).toHaveText(hubs);
  await expect(page.locator('h3.hub-h3 a').first()).toHaveAttribute('href', '/games/gta-vi/guides/#goal-fun-tonight');
});

test('@phone Tonight planner: a plan that fits the time, tick, favorite, remembered, shuffle, clear', async ({ page }) => {
  await page.goto(REAL + '/');
  const t = page.locator('section.tonight');
  await expect(t.getByRole('heading', { name: 'Tonight in GTA VI' })).toBeVisible();
  await t.getByRole('button', { name: '30 minutes' }).click();
  await expect(t.locator('.plan-head')).toHaveText(/About 30 minutes · 0 of 2 done/i);
  await t.getByRole('button', { name: 'About an hour' }).click();
  const items = t.locator('.plan-item');
  const n = await items.count();
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThanOrEqual(3);
  for (const a of await items.getByRole('link', { name: /Open the guide/ }).all()) await expect(a).toHaveAttribute('href', /^\/games\/gta-vi\/guides\/[a-z-]+\/#entry-[a-z0-9-]+$/);
  const first = await items.first().locator('.title').innerText();
  await items.first().locator('.check').check();
  await expect(t.locator('.plan-head')).toHaveText(new RegExp(`1 of ${n} done`, 'i'));
  await items.nth(0).getByRole('button', { name: /Save to favorites/ }).click();
  await expect(items.nth(0).getByRole('button', { name: /Saved/ })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(t.locator('.plan-item').first().locator('.title')).toHaveText(first);
  await expect(t.locator('.plan-item').first().locator('.check')).toBeChecked();
  await t.getByRole('button', { name: 'Shuffle the plan' }).click();
  await expect(t.locator('.plan-item .title', { hasText: first })).toHaveCount(0); // done, so never planned again
  await t.getByRole('button', { name: 'Clear' }).click();
  await expect(t.locator('.plan-item')).toHaveCount(0);
  await expect(t).toContainText('tell the guide which chapter you\'re on');
});

test('@phone My Progress hub: chapter, stat boosts, finale prep gated by chapter, new since last visit', async ({ page }) => {
  await page.goto(REAL + '/progress/');
  const hub = page.locator('.hub-page');
  await expect(hub.locator('#hub-boosts-h')).toHaveText(/Stat boosts earned · 0 of 7/i);
  await expect(hub.locator('#hub-prep-h')).toHaveText(/^Ready for the finale\?$/i);
  await expect(hub).toContainText("once you tell us you've reached Chapter 5");
  await expect(hub.locator('#prep-savings')).toHaveCount(0);
  await expect(hub.locator('#hub-new-h')).toHaveText(/Latest in the guide/i);
  await hub.locator('.story-ask').getByRole('button', { name: 'Chapter 2', exact: true }).click();
  await expect(hub.locator('#hub-boosts-h')).toHaveText(/0 of 6/);
  await expect(hub).toContainText('1 more opens up in later chapters');
  // Tick a boost here: it's the same tick as in the guide.
  await hub.locator('#boost-secret-hell-hole').check();
  await expect(hub.locator('#hub-boosts-h')).toHaveText(/1 of 6/);
  await hub.locator('.story-line').getByRole('button', { name: /Change/ }).click();
  await hub.locator('.story-ask').getByRole('button', { name: 'Chapter 5' }).click();
  await expect(hub.locator('#hub-prep-h')).toHaveText(/0 of 6/);
  await hub.locator('#prep-savings').check();
  await expect(hub.locator('#hub-prep-h')).toHaveText(/1 of 6/);
  await expect(hub.getByRole('link', { name: /How to steer your ending/ })).toHaveAttribute('href', '/games/gta-vi/guides/walkthrough/#entry-ch5-how-to-steer-your-ending');
  await page.reload();
  await expect(hub.locator('#prep-savings')).toBeChecked();
  await expect(hub.locator('#hub-new-h')).toHaveText(/New in the guide since your last visit/i);
  await expect(hub).toContainText('Nothing new since your last visit');
  await page.goto(REAL + '/games/gta-vi/guides/secrets/#entry-secret-hell-hole');
  await expect(page.locator('#e-secret-hell-hole')).toBeChecked();
});

test('real guide entries: every entry cites a source with a check date', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/guides/tips/');
  const entries = page.locator('li.entry');
  await expect(entries.first()).toBeVisible();
  for (const e of await entries.all()) {
    await e.getByRole('button', { name: /More details/ }).click();
    await e.locator('summary', { hasText: 'Sources and last checked' }).click();
    await expect(e.locator('.sources-box a').first()).toHaveAttribute('href', /^https:\/\/(www\.rockstargames\.com|www\.ign\.com|www\.youtube\.com|www\.gamesradar\.com|www\.pcgamer\.com|www\.pushsquare\.com|www\.videogameschronicle\.com|www\.powerpyx\.com|www\.gtabase\.com)\//);
    await expect(e.locator('.sources-box')).toContainText(/checked \d{4}-\d{2}-\d{2}/);
  }
});

test('walkthrough: story missions in order, sourced, with plot details kept out of the page until revealed', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/guides/walkthrough/');
  const titles = page.locator('li.entry .entry-head');
  await expect(titles.first()).toContainText('Prologue');
  expect(await page.locator('li.entry').count()).toBeGreaterThanOrEqual(68);
  // Spoiler text lives only in protected.json until the player reveals it.
  await expect(page.locator('body')).not.toContainText('packed up and left town');
  const e = page.locator('li.entry', { hasText: 'Don Gone' });
  await e.getByRole('button', { name: /More details/ }).click();
  await e.locator('summary', { hasText: 'Sources and last checked' }).click();
  await expect(e.locator('.sources-box a').first()).toHaveAttribute('href', 'https://www.ign.com/wikis/gta-6/Walkthrough');
  await e.getByRole('button', { name: /Reveal mild spoiler/ }).click();
  await expect(e).toContainText('packed up and left town');
});

test('character bios are behind a deliberate reveal', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/guides/tips/');
  await expect(page.locator('body')).not.toContainText('Leonida Penitentiary');
  const e = page.locator('li.entry', { hasText: 'Meet the main characters' });
  await expect(e).toContainText('Mild spoiler');
  await e.getByRole('button', { name: /More details/ }).click();
  await e.getByRole('button', { name: /Reveal mild spoiler/ }).click();
  await expect(e).toContainText('Leonida Penitentiary');
});

test('accounts: the site says plainly that progress is device-only until accounts are switched on', async ({ page }) => {
  await page.goto(REAL + '/account/');
  await expect(page.getByText("Accounts aren't switched on yet")).toBeVisible();
  await expect(page.getByText(/in this browser on this device only/)).toBeVisible();
});

test('real map: loads the imported snapshot and finds the pilot card', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/map/?pin=collectible-card-086');
  await expect(page.locator('.pin-detail h2')).toHaveText('Jack of Hearts card: Pricilla Pace (Silver)');
  await expect(page.locator('.pin-detail')).toContainText('Unconfirmed');
  await expect(page.locator('.pin-detail .video-flag')).toContainText('Not yet checked');
  await expect(page.locator('.pin-detail').getByRole('button', { name: /Play from 0:49/ })).toBeVisible();
});

test('robberies: own section on the board, every robbery spot listed, grouped by chapter', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/guides/');
  await expect(page.locator('.quest', { hasText: 'Robberies & heists' })).toBeVisible();
  await page.goto(REAL + '/games/gta-vi/guides/robberies/');
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  for (const name of ['Fishing Shacks', 'Exotic Animals Front', 'Backroom Weed Front', 'Industrial Weed Grow', 'Manatee Motel', 'Sunrise RV Park',
    'Brooks Boatworks', 'June Warehouse', 'Kingpin Bowling', 'La Cascara Motel', 'Stash House', 'Nova Auto Junkyard'])
    await expect(page.locator('li.entry', { hasText: name }).first()).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Jump to chapter' })).toContainText('Chapter 2');
  await expect(page.getByRole('heading', { name: /Chapter 2/ })).toBeVisible();
  // Moved from Money: same id, so an existing tick still counts.
  await expect(page.locator('#entry-money-kingfishers-fishing-shacks')).toBeVisible();
});

test('guides overview: the long list waits for a search, and results are grouped by section', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/guides/');
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await expect(page.getByText(/Type above to search all \d+ entries/)).toBeVisible();
  await expect(page.locator('li.entry')).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Search guide entries' }).fill('safe');
  await expect(page.getByRole('navigation', { name: 'Jump to section' })).toContainText('Robberies & heists');
  expect(await page.locator('li.entry').count()).toBeGreaterThan(3);
});

test('robbery checklist: map colours, IGN cross-check, and a tick here is the same tick as on the map', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/guides/robberies/');
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  const list = page.locator('.robbery-list');
  for (const label of ['Illegal operations', "Smash 'n' Grabs", 'Stick-ups', 'Banks and vaults', 'Payday loans']) await expect(list.locator('summary', { hasText: label })).toBeVisible();
  const smash = list.locator('details', { has: page.locator('summary', { hasText: "Smash 'n' Grabs" }) });
  await smash.locator('summary').click();
  await expect(smash.locator('li', { hasText: 'Marshal' }).getByText('IGN lists it too')).toBeVisible();
  await smash.getByRole('checkbox', { name: /Marshal/ }).check();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('nbg:progress')!));
  expect(Object.keys(saved.contexts['gta-vi|map'].completed)).toContain('gta-vi:map:smash-n-grab-026');
  // No plain ATMs in the bank list.
  await list.locator('summary', { hasText: 'Banks and vaults' }).click();
  await expect(list.locator('li', { hasText: /^ATM/ })).toHaveCount(0);
  // Same tick on the map.
  await page.goto(REAL + '/games/gta-vi/map/?pin=smash-n-grab-026');
  await expect(page.locator('.pin-detail').getByRole('checkbox')).toBeChecked();
});

test('exploration: own section with a purple map checklist; Kenton sets link to their map pins', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/guides/exploration/');
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  const list = page.locator('.explore-list');
  for (const label of ['WAiNK', 'Treasures', 'Meditation']) await expect(list.locator('summary', { hasText: label }).first()).toBeVisible();
  const wrecks = list.locator('details', { has: page.locator('summary', { hasText: 'Treasures' }) });
  await wrecks.locator('summary').click();
  await expect(wrecks.getByText('IGN lists it too')).toHaveCount(5);
  const e = page.locator('li.entry', { hasText: 'Urca de Cinco Torres' });
  await e.getByRole('button', { name: /More details/ }).click();
  await expect(e.getByRole('link', { name: /Show on map/ })).toHaveAttribute('href', /pin=treasure-004/);
});

test('achievements show how-to tips and guide links; hidden tips only after Reveal', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/achievements/');
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  const wainker = page.locator('li.row', { hasText: 'You WAiNKer!' });
  await expect(wainker.locator('.ach-tip')).toContainText('WAiNK phone app');
  await expect(wainker.getByRole('link', { name: /WAiNK guide/ })).toHaveAttribute('href', '/games/gta-vi/guides/exploration/#entry-exploration-waink');
  await expect(page.locator('body')).not.toContainText('Keep the alarm off for a perfect heist');
  // Found by its permanent id: the visible text changes once revealed.
  const heist = page.locator('li.row', { has: page.locator('#o-gta-vi-xbox-break-the-bank') });
  await expect(heist).toContainText('Story progress (Chapter 3).');
  await heist.getByRole('button', { name: /Reveal/ }).click();
  await expect(heist).toContainText('Break the Bank');
  await expect(heist.locator('.ach-tip')).toContainText('Keep the alarm off');
});

test('walkthrough Chapter 4: listed with a jump button, plot behind Reveal, choices flagged', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/guides/walkthrough/');
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await expect(page.getByRole('navigation', { name: 'Jump to chapter' })).toContainText('Chapter 4');
  await expect(page.locator('body')).not.toContainText('Gustavo');
  const e = page.locator('li.entry', { hasText: "Child's Play" });
  await e.getByRole('button', { name: /More details/ }).click();
  await expect(e).toContainText('no lasting consequence');
  await e.getByRole('button', { name: /Reveal major spoiler/ }).click();
  await expect(e).toContainText('Gustavo');
});

test('standout vehicles: grouped location lists, access shown; the laptop-password secret is findable by its words', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/guides/vehicles/');
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  const fast = page.locator('li.entry', { hasText: 'Standout supercars' });
  await fast.getByRole('button', { name: /More details/ }).click();
  await expect(fast).toContainText('Granforma Tsunami Zorrusso');
  await expect(fast).toContainText('Needs the Key Cloner');
  await page.goto(REAL + '/games/gta-vi/guides/');
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await page.getByRole('searchbox').first().fill('muffins queen');
  await expect(page.locator('li.entry', { hasText: "Vanessa's pink Pfister Growler" })).toBeVisible();
});

test('report a problem: each entry links to a report helper that names the entry and builds the text; nothing is sent', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(REAL + '/games/gta-vi/guides/secrets/');
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  const e = page.locator('li.entry', { hasText: "Vanessa's pink" });
  await e.getByRole('button', { name: /More details/ }).click();
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await e.getByRole('link', { name: 'Report a problem with this entry' }).click();
  await expect(page.locator('#report-entry')).toContainText("Vanessa's pink Pfister Growler");
  await page.getByLabel("What's the problem?").selectOption('Wrong or out of date');
  await page.getByLabel('What did you see, and how do you know?').fill('Garage code did not work on PS5');
  requests.length = 0;
  await page.getByRole('button', { name: 'Copy report' }).click();
  await expect(page.getByRole('status')).toContainText(/Copied|Select/);
  await expect(page.locator('#r-out')).toHaveValue(/Problem: Wrong or out of date[\s\S]*Garage code did not work/);
  expect(requests.filter((u) => !u.startsWith(REAL))).toEqual([]);
});

test('catalog and credits: the Games card shows status, counts and last update; Credits lists cited sources and the map licence', async ({ page }) => {
  await page.goto(REAL + '/games/');
  const card = page.locator('.lib li').first();
  await expect(card).toContainText('Available');
  await expect(card).toContainText('Free');
  await expect(card).toContainText(/\d+ guide entries in \d+ sections/);
  await expect(card).toContainText(/Last updated \d+ \w+ 2026/);
  await page.goto(REAL + '/credits/');
  await expect(page.locator('.pubs')).toContainText('IGN');
  await expect(page.locator('main')).toContainText('CC BY 4.0');
});

for (const path of ['/', '/games/gta-vi/guides/robberies/', '/credits/']) {
  test(`header logo goes to the games list from ${path}, keeps its name and shows keyboard focus`, async ({ page }) => {
    await page.goto(REAL + path);
    const logo = page.getByRole('link', { name: 'Nerdy Birdie Gaming Guides, games list', exact: true });
    await expect(logo).toHaveAttribute('href', '/games/');
    await expect(logo.locator('img')).toHaveAttribute('src', '/brand/nerdy-birdie-mark-96.webp');
    await page.keyboard.press('Tab');
    if (!(await logo.evaluate((el) => el === document.activeElement))) await page.keyboard.press('Tab'); // skip link first
    await expect(logo).toBeFocused();
    expect(await logo.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(REAL + '/games/');
    await expect(page.getByRole('heading', { level: 1, name: 'Game guides' })).toBeVisible();
  });
}

test('landing page: Explore Game Guides leads to the library; featured guide, recent updates and progress are on one page', async ({ page }) => {
  await page.goto(REAL + '/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Get more out of the games you love');
  const explore = page.getByRole('link', { name: /Explore Game Guides/ });
  await expect(explore).toHaveAttribute('href', '/games/');
  await expect(page.locator('.featured .gcard')).toHaveCount(1);
  await expect(page.locator('.featured .gcard')).toContainText('Grand Theft Auto VI');
  await expect(page.locator('.recent li')).toHaveCount(4);
  await expect(page.locator('.recent li').first()).toContainText('GTA VI');
  await expect(page.locator('.hud')).toBeVisible();
  // Game-specific tools moved to the game's own page.
  await expect(page.getByRole('heading', { name: 'Quest board' })).toHaveCount(0);
  await explore.click();
  await expect(page).toHaveURL(REAL + '/games/');
});

test('game landing page holds the quest board, how-to-100% and the sourced platform note', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/');
  await expect(page.getByRole('heading', { name: 'Quest board' })).toBeVisible();
  await expect(page.locator('.quests li').first()).toContainText(/\d+ entr(y|ies)/i);
  await expect(page.getByRole('heading', { name: 'How to 100% it' })).toBeVisible();
  await expect(page.getByText('Xbox Series X|S and PS5 lists are tracked separately.')).toBeVisible();
  await expect(page.getByText(/PC isn't listed because Rockstar hasn't announced a PC version/)).toBeVisible();
});

test('Updates history renders from data, newest first, and the footer links back to the parent company', async ({ page }) => {
  await page.goto(REAL + '/updates/');
  const heads = await page.locator('main h2').filter({ hasText: /\d{4} ·/ }).allTextContents();
  expect(heads.length).toBeGreaterThan(10);
  const first = JSON.parse(readFileSync('content/games/gta-vi/updates.json', 'utf8')).updates[0];
  expect(heads[0]).toBe(`${new Date(first.date + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })} · ${first.title}`);
  expect(heads.at(-1)).toBe('24 November 2026 · Preview');
  await expect(page.locator('footer').getByRole('link', { name: 'NerdyBirdie LLC home' })).toHaveAttribute('href', 'https://nerdy-birdie.com/');
});

test('guide entries link to their map places: one named link per place, or one link for a set', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/guides/robberies/');
  const kingpin = page.locator('li', { hasText: 'Kingpin Bowling (illegal operation)' }).last();
  await kingpin.getByRole('button', { name: /More details/ }).click();
  const links = kingpin.locator('.map-links a');
  await expect(links).toHaveCount(2);
  await expect(links.first()).toHaveAttribute('href', '/games/gta-vi/map/?pin=gang-operation-004');
  await expect(links.nth(1)).toContainText('Gutterball Moreland 850');
  await page.goto(REAL + '/games/gta-vi/guides/collectibles/');
  const delights = page.locator('li', { hasText: 'Delights card set (18 cards)' }).last();
  await delights.getByRole('button', { name: /More details/ }).click();
  const set = delights.getByRole('link', { name: /Show \d+ places on the map/ });
  await expect(set).toHaveAttribute('href', /\/games\/gta-vi\/map\/\?show=card-delights-/);
});

test('logo: animated card-galaxy version in the footer and on About, still logo when reduced motion is on', async ({ browser }) => {
  for (const [motion, expected] of [['no-preference', /nerdy-birdie-logo-animated-(192|400)\.webp$/], ['reduce', /nerdy-birdie-logo-(192|384|512|1024)\.webp$/]] as const) {
    const ctx = await browser.newContext({ reducedMotion: motion });
    const page = await ctx.newPage();
    await page.goto(REAL + '/about/');
    const about = page.locator('main img.logo');
    await expect(about).toHaveJSProperty('complete', true);
    expect(await about.evaluate((i: HTMLImageElement) => i.currentSrc)).toMatch(expected);
    const foot = page.locator('footer img.nb-logo');
    await foot.scrollIntoViewIfNeeded();
    await expect(foot).toHaveJSProperty('complete', true);
    expect(await foot.evaluate((i: HTMLImageElement) => i.currentSrc)).toMatch(expected);
    await ctx.close();
  }
});

// ---- UX review fixes (Dec 2026): search, direct links, navigation, community, progress, phone overlay ----

test('search: "scuba" and "scuba gear" both reach the diving entry; nothing published says so and offers ways on', async ({ page }) => {
  for (const q of ['scuba', 'scuba gear', 'diving gear']) {
    await page.goto(`${REAL}/search/?q=${encodeURIComponent(q)}`);
    await expect(page.locator('.results li strong').first()).toHaveText('Scuba diving and the metal detector');
  }
  // A typo gets a suggestion; the suggestion runs the search.
  await page.goto(`${REAL}/search/?q=scubba`);
  await page.locator('.did-you-mean').getByRole('button', { name: 'scuba' }).click();
  await expect(page).toHaveURL(/\?q=scuba$/);
  // No match at all: says it's about what we've published, not the game, and offers sections and the community.
  await page.goto(`${REAL}/search/?q=${encodeURIComponent('zzzz qqqq')}`);
  const empty = page.locator('.search-empty');
  await expect(empty).toContainText("Nothing we've published matches");
  await expect(empty).toContainText("doesn't mean it isn't in the game");
  await expect(empty.getByRole('link', { name: 'Easter eggs & secrets' })).toHaveAttribute('href', '/games/gta-vi/guides/secrets/');
  await expect(empty.getByRole('link', { name: /Ask the community on the COZMC Discord/ })).toHaveAttribute('href', 'https://discord.gg/VBeBE7MSSq');
});

test('search stays spoiler-safe: the index holds no spoiler details', async ({ request }) => {
  const index = await (await request.get(REAL + '/data/search.json')).text();
  const prot = JSON.parse(await (await request.get(REAL + '/data/gta-vi/protected.json')).text()) as Record<string, { summary: string; steps?: string[] }>;
  const leaks = Object.values(prot).flatMap((d) => [d.summary, ...(d.steps ?? [])]).filter((t) => t.length > 40 && index.includes(t));
  expect(leaks).toEqual([]);
});

for (const [label, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone width', { width: 390, height: 844 }]] as const) {
  test(`direct links land below the sticky header (${label})`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport });
    const page = await ctx.newPage();
    for (const path of ['/games/gta-vi/guides/controls/#entry-controls-outfit-from-trunk', '/games/gta-vi/guides/exploration/#entry-exploration-diving-and-metal-detector']) {
      await page.goto(REAL + path);
      const id = path.replace(/.*#/, '#');
      await expect(page.locator(`${id} .entry-more`)).toBeVisible(); // opened, details expanded
      await page.waitForTimeout(1300); // after the late re-check
      const hdr = (await page.locator('header.hdr').boundingBox())!;
      const title = (await page.locator(`${id} .title`).boundingBox())!;
      expect(title.y).toBeGreaterThanOrEqual(hdr.y + hdr.height);
      expect(title.y).toBeLessThan(hdr.y + hdr.height + 80);
    }
    await ctx.close();
  });
}

test('guide index: search comes first, rare filters fold away, goals sit next to it', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/guides/');
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  const box = (await page.getByRole('searchbox', { name: 'Search guide entries' }).boundingBox())!;
  expect(box.y).toBeLessThan(500);
  await expect(page.getByLabel('Verification')).toBeHidden();
  await page.locator('.more-filters > summary').click();
  await expect(page.getByLabel('Verification')).toBeVisible();
  await expect(page.getByLabel('Show spoilers')).toHaveValue('safe');
  await expect(page.getByRole('navigation', { name: 'Jump to a goal' })).toContainText('Fun tonight');
  await page.getByRole('searchbox', { name: 'Search guide entries' }).fill('scuba gear');
  await expect(page.locator('li.entry .title').first()).toHaveText('Scuba diving and the metal detector');
});

test('navigation: site sections in the header, the game\'s own sections on game pages; URLs unchanged', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/map/');
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText(['Games', 'Community', 'My Progress']);
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Games' })).toHaveAttribute('aria-current', 'true');
  const gameNav = page.getByRole('navigation', { name: 'GTA VI sections' });
  await expect(gameNav.getByRole('link')).toHaveText(['GTA VI', 'Overview', 'Guides', 'Map', 'Achievements']);
  await expect(gameNav.getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'page');
  await expect(gameNav.getByRole('link', { name: 'Guides' })).toHaveAttribute('href', '/games/gta-vi/guides/');
  await page.goto(REAL + '/progress/');
  await expect(page.getByRole('navigation', { name: 'GTA VI sections' })).toHaveCount(0);
  await expect(page.locator('footer').getByRole('link', { name: 'Updates' })).toHaveAttribute('href', '/updates/');
});

test('@phone the menu lists site sections, then the game\'s sections', async ({ page }) => {
  await page.goto(REAL + '/');
  await page.locator('.menu summary').click();
  const m = page.getByRole('navigation', { name: 'Mobile' });
  await expect(m.getByRole('link', { name: 'Community' })).toHaveAttribute('href', '/community/');
  await expect(m.getByRole('link', { name: 'Guides' })).toHaveAttribute('href', '/games/gta-vi/guides/');
  await expect(m.getByRole('link', { name: "What's new" })).toHaveAttribute('href', '/updates/');
});

test('community page: what COZMC is, free, real invite only, no invented claims or promises', async ({ page }) => {
  await page.goto(REAL + '/community/');
  await expect(page.locator('h1')).toHaveText('Find your people.');
  const main = page.locator('main');
  await expect(main).toContainText('Join COZMC, the gaming community connected to Nerdy Birdie.');
  await expect(main).toContainText('Membership is free');
  await expect(main.getByRole('link', { name: /Join the COZMC Discord/ })).toHaveAttribute('href', 'https://discord.gg/VBeBE7MSSq');
  await expect(main.getByRole('link', { name: /Visit cozmc.us/ })).toHaveAttribute('href', 'https://cozmc.us/');
  await expect(main).toContainText("We're exploring future GTA community sessions and private-server possibilities.");
  const text = await main.innerText();
  expect(text).not.toMatch(/\d[\d,]*\+? (members|players)|online now|testimonial|guarantee|reserved|respon(d|se) (time|within)|every (week|night)/i);
  for (const a of await page.locator('a[href^="http"]').all()) expect(await a.getAttribute('href')).toMatch(/^https:\/\/(discord\.gg\/VBeBE7MSSq|cozmc\.us\/|nerdy-birdie\.com\/)/);
});

test('contextual invites: game page asks about playing together; an open entry invites a discovery', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/');
  await expect(page.locator('[data-cz-callout]')).toContainText('Looking for people to play with?');
  await expect(page.locator('[data-cz-callout]').getByRole('link', { name: 'What is COZMC?' })).toHaveAttribute('href', '/community/');
  await page.goto(REAL + '/games/gta-vi/guides/exploration/#entry-exploration-diving-and-metal-detector');
  await expect(page.locator('#entry-exploration-diving-and-metal-detector').getByRole('link', { name: /Found another way\? Share your discovery/ }))
    .toHaveAttribute('href', 'https://discord.gg/VBeBE7MSSq');
});

test('labels: "Paid in game" means in-game purchases; this branch adds no price, checkout or subscription', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/guides/money/');
  await page.locator('.legend-box > summary').click();
  await expect(page.locator('.legend-box')).toContainText('Paid in game');
  await expect(page.locator('.legend-box')).toContainText('about the game, not this site');
  for (const path of ['/', '/games/gta-vi/', '/games/gta-vi/guides/', '/community/', '/progress/']) {
    await page.goto(REAL + path);
    expect(await page.locator('body').innerText()).not.toMatch(/\$1\.99|checkout|subscribe now|monthly plan/i);
  }
});

test('my progress: continue, favorites and recent ticks first; storage, transfer and backup after; saved progress kept', async ({ page }) => {
  await page.goto(REAL + '/progress/');
  await page.evaluate(() => {
    const now = new Date().toISOString();
    localStorage.setItem('nbg:progress', JSON.stringify({ schemaVersion: 1, updatedAt: now,
      contexts: { 'gta-vi|guides': { completed: { 'gta-vi:entry:exploration-diving-and-metal-detector': now }, bookmarks: ['gta-vi:entry:secret-evergreen-cabin'], notes: {}, unchecked: {} } },
      prefs: { spoilerMode: 'safe', platformByGame: {}, storyByGame: {}, resume: { href: '/games/gta-vi/guides/exploration/', label: 'GTA VI · Exploration', at: now }, map: { view: null, filters: null, pin: null } } }));
  });
  await page.reload();
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  const heads = await page.locator('main h2, main h3').allInnerTexts();
  expect(heads.slice(0, 5)).toEqual(['GTA VI', 'Continue playing', 'Guide checklist', 'Favorites · 1', 'Recently checked off']);
  expect(heads.indexOf('Where your progress is saved')).toBeGreaterThan(heads.indexOf('Guide progress by section'));
  expect(heads.indexOf('Back up and restore')).toBeGreaterThan(heads.indexOf('Continue in another browser'));
  await expect(page.getByRole('link', { name: '↻ Continue: GTA VI · Exploration' })).toHaveAttribute('href', '/games/gta-vi/guides/exploration/');
  await expect(page.locator('.save-line')).toContainText('in this browser on this device');
  await expect(page.locator('main')).not.toContainText(/synced|cloud/i);
  await expect(page.locator('#hub-fav-h').locator('..')).toContainText('The locked Evergreen Cabin');
  await expect(page.locator('#hub-recent-h').locator('..')).toContainText('Scuba diving and the metal detector');
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('nbg:progress')!).contexts['gta-vi|guides']);
  expect(Object.keys(kept.completed)).toEqual(['gta-vi:entry:exploration-diving-and-metal-detector']);
  expect(kept.bookmarks).toEqual(['gta-vi:entry:secret-evergreen-cabin']);
});

test('@phone ASK button is a small round button that leaves the page end readable, and explains its limits', async ({ page }) => {
  await page.goto(REAL + '/games/gta-vi/guides/tips/');
  const fab = page.getByRole('button', { name: /ASK "COZMC"/ });
  const b = (await fab.boundingBox())!;
  expect(b.width).toBeLessThanOrEqual(56);
  expect(b.height).toBeGreaterThanOrEqual(44);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  const last = (await page.locator('footer .disclaimer').boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(b.y);
  await fab.click();
  await expect(page.locator('.ask-about')).toContainText("I can't see your game or your save");
  await expect(page.locator('.ask-foot').getByRole('link', { name: /Need a hand\? Ask the community/ })).toHaveAttribute('href', 'https://discord.gg/VBeBE7MSSq');
});
