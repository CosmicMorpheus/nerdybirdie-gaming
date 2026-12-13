import { readdirSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { handleAdminCustomer, handleGuideContent, handleLibrary, handleTestPurchase, type ServerDeps } from '../../src/lib/access/server';
import { issueTestSession, personaSeedRecords, PRODUCTION_HOSTS, testAuthAllowed, verifyTestSession, bearer } from '../../src/lib/access/test-auth';
import { memoryRepo } from '../../src/lib/entitlements/memory';
import { planDiscordRoles } from '../../src/lib/discord/roles';
import { BUNDLED_GUIDE_IDS, premiumFor, premiumGuides } from '../../netlify/lib/access/content.mts';

const SECRET = 'x'.repeat(40);
const at = '2026-11-29T00:00:00.000Z';

/** The same seed the test site writes to its Blobs ledger, in memory. */
function seededRepo() {
  const repo = memoryRepo();
  const { purchases, grants } = personaSeedRecords(at);
  repo.purchases.push(...purchases);
  for (const g of grants) void repo.saveGrant(g);
  return repo;
}

let deps: ServerDeps;
beforeEach(() => {
  deps = { repo: seededRepo(), guides: premiumGuides(), premium: premiumFor, identify: async (r) => verifyTestSession(SECRET, bearer(r)) };
});

const req = (path: string, persona?: string, init: RequestInit = {}) => {
  const token = persona && persona !== 'guest' ? issueTestSession(SECRET, persona) : null;
  return new Request(`https://nb-staging.netlify.app${path}`, { ...init, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init.headers ?? {}) } });
};
const content = async (persona?: string, headers?: Record<string, string>) =>
  handleGuideContent(req('/api/guides/gta-vi/content', persona, { headers }), 'gta-vi', deps);

describe('test accounts: each persona gets exactly its permissions (founder §9)', () => {
  it('guest: no premium content, library shows the guide as not purchased', async () => {
    expect((await content('guest')).status).toBe(401);
    const lib = await (await handleLibrary(req('/api/me/library'), deps)).json();
    expect(lib).toMatchObject({ signedIn: false, guides: [{ guideId: 'gta-vi', productId: 'guide_unlock_001', state: 'none' }] });
  });

  it('registered free user: signed in, but 403 for premium content', async () => {
    const r = await content('free');
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ error: 'not-owned', state: 'none' });
  });

  it('GTA guide owner: gets the premium content, never cached publicly', async () => {
    const r = await content('owner');
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    const body = await r.json();
    expect(body.gameId).toBe('gta-vi');
    expect(body.entries.length).toBeGreaterThan(100);
    expect(body.entries.every((e: { category: string }) => !['tips', 'controls', 'settings'].includes(e.category))).toBe(true);
  });

  it('refunded customer: access removed, shown as Refunded or Revoked', async () => {
    const r = await content('refunded');
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ error: 'not-owned', state: 'revoked' });
  });

  it('Discord-linked customer: owns the guide and sees a (simulated) linked account; roles stay unassigned until configured', async () => {
    expect((await content('discord')).status).toBe(200);
    const lib = await (await handleLibrary(req('/api/me/library', 'discord'), deps)).json();
    expect(lib.connected.discord).toEqual({ username: 'cozmc_tester', simulated: true });
    expect(lib.community).toMatchObject({ eligible: true, discordPlan: { add: [], remove: [], configured: false } });
  });

  it('administrator: can look up customers (logged); guide access comes from a manual grant, shown as a grant', async () => {
    const r = await handleAdminCustomer(req('/api/admin/customer?user=test-owner', 'admin'), deps);
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.purchases).toHaveLength(1);
    expect(body.purchases[0].token).toMatch(/^test:…/); // tokens are masked
    expect(JSON.stringify(body)).not.toContain('test-purchased-owner01');
    expect(deps.repo).toHaveProperty('log');
    expect((deps.repo as ReturnType<typeof memoryRepo>).log.at(-1)).toMatchObject({ actor: 'test-admin', action: 'admin.customer-lookup', target: 'test-owner' });
    const lib = await (await handleLibrary(req('/api/me/library', 'admin'), deps)).json();
    expect(lib.guides[0]).toMatchObject({ state: 'owned', via: 'grant' });
  });

  it('non-administrators cannot use admin functions', async () => {
    for (const p of ['guest', 'free', 'owner', 'refunded', 'discord']) {
      const r = await handleAdminCustomer(req('/api/admin/customer?user=test-owner', p), deps);
      expect([401, 403]).toContain(r.status);
    }
  });
});

describe('unauthorised requests never get premium content', () => {
  it('forged, tampered, expired or wrong-secret tokens are treated as signed out', async () => {
    const good = issueTestSession(SECRET, 'owner')!;
    const [prefix, sig] = [good.slice(0, good.lastIndexOf('.')), good.slice(good.lastIndexOf('.') + 1)];
    const forgedPersona = prefix.replace('.owner.', '.admin.') + '.' + sig;
    const wrongSecret = issueTestSession('y'.repeat(40), 'owner')!;
    const expired = issueTestSession(SECRET, 'owner', Date.now() - 9 * 3600_000)!;
    for (const t of [forgedPersona, wrongSecret, expired, 'owner', 'Bearer', `${good}x`, good.toUpperCase()]) {
      const r = await content(undefined, { authorization: `Bearer ${t}` });
      expect(r.status).toBe(401);
    }
  });

  it('client claims are ignored: query flags, headers and cookies saying "owned" change nothing', async () => {
    const r = await handleGuideContent(req('/api/guides/gta-vi/content?owned=1&paid=true', 'free', { headers: { 'x-owned': 'true', cookie: 'nb_owned=1' } }), 'gta-vi', deps);
    expect(r.status).toBe(403);
  });

  it('an unknown or free guide returns 404, and only GET is allowed', async () => {
    expect((await handleGuideContent(req('/api/guides/nope/content', 'owner'), 'nope', deps)).status).toBe(404);
    expect((await handleGuideContent(req('/api/guides/gta-vi/content', 'owner', { method: 'POST' }), 'gta-vi', deps)).status).toBe(405);
  });
});

describe('simulated purchases (test store) go through the real ledger rules', () => {
  const buy = (persona: string, outcome: string) => handleTestPurchase(req('/api/test/purchase', persona, { method: 'POST', body: JSON.stringify({ guideId: 'gta-vi', outcome }) }), deps);

  it('pending and canceled do not unlock; purchased unlocks; refund removes access again', async () => {
    expect(await (await buy('free', 'pending')).json()).toMatchObject({ state: 'pending' });
    expect((await content('free')).status).toBe(403);
    expect(await (await buy('free', 'canceled')).json()).toMatchObject({ state: 'pending' });
    expect((await content('free')).status).toBe(403);
    expect(await (await buy('free', 'purchased')).json()).toMatchObject({ state: 'owned' });
    expect((await content('free')).status).toBe(200);
    expect(await (await buy('free', 'refund')).json()).toMatchObject({ refunded: 1 });
    expect((await content('free')).status).toBe(403);
  });

  it('a guest cannot test-buy, and bad input is rejected', async () => {
    expect((await buy('guest', 'purchased')).status).toBe(401);
    expect((await buy('free', 'free-please')).status).toBe(400);
  });
});

describe('where test accounts may run', () => {
  const ok = { NB_ENV: 'staging', NB_TEST_ACCOUNTS: 'on', NB_TEST_AUTH_SECRET: SECRET, URL: 'https://nb-staging.netlify.app' };
  it('only on staging, switched on, with a long secret, and never on a production host', () => {
    expect(testAuthAllowed(ok, 'https://nb-staging.netlify.app/api/test/session')).toBe(true);
    expect(testAuthAllowed({ ...ok, NB_ENV: 'production' }, 'https://nb-staging.netlify.app/x')).toBe(false);
    expect(testAuthAllowed({ ...ok, NB_TEST_ACCOUNTS: 'off' }, 'https://nb-staging.netlify.app/x')).toBe(false);
    expect(testAuthAllowed({ ...ok, NB_TEST_AUTH_SECRET: 'short' }, 'https://nb-staging.netlify.app/x')).toBe(false);
    for (const h of PRODUCTION_HOSTS) {
      expect(testAuthAllowed(ok, `https://${h}/api/test/session`)).toBe(false);
      expect(testAuthAllowed({ ...ok, URL: `https://${h}` }, 'https://nb-staging.netlify.app/x')).toBe(false);
    }
  });
});

describe('server content registry', () => {
  it('bundles every premium guide in content/games', () => {
    const premium = readdirSync('content/games').filter((id) => JSON.parse(readFileSync(`content/games/${id}/game.json`, 'utf8')).access?.tier === 'premium');
    expect(BUNDLED_GUIDE_IDS.sort()).toEqual(expect.arrayContaining(premium.sort()));
  });
});

describe('Discord role plan (prepared, not connected)', () => {
  const roles = { guideOwner: '111111111111111111', perGuide: { 'gta-vi': '222222222222222222' } };
  const existing = ['999999999999999999', '888888888888888888']; // e.g. COZMC member, moderator

  it('an owner gets the general and the game role; existing roles are never touched', () => {
    expect(planDiscordRoles({ ownedGuides: ['gta-vi'], currentRoleIds: existing, roles })).toEqual({ add: ['111111111111111111', '222222222222222222'], remove: [], configured: true });
  });
  it('a refund removes only the purchase roles', () => {
    expect(planDiscordRoles({ ownedGuides: [], currentRoleIds: [...existing, ...Object.values(roles.perGuide), roles.guideOwner], roles }))
      .toEqual({ add: [], remove: ['111111111111111111', '222222222222222222'], configured: true });
  });
  it('nothing happens until roles are configured', () => {
    expect(planDiscordRoles({ ownedGuides: ['gta-vi'], currentRoleIds: existing, roles: { guideOwner: null, perGuide: {} } })).toEqual({ add: [], remove: [], configured: false });
  });
});
