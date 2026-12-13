/**
 * Test accounts for the test site (founder, 29 Nov 2026, §9), until the Supabase staging project exists.
 * Server-only (node:crypto); never imported by browser code.
 *
 * A persona session is a short-lived token signed with NB_TEST_AUTH_SECRET (HMAC-SHA256). It works only where
 * testAuthAllowed() is true: NB_ENV=staging, NB_TEST_ACCOUNTS=on, a long secret, and a host that isn't production.
 * Real customers will sign in with Supabase (magic link / Google); this module is then switched off, not reused.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { productForStoreId, type Grant, type GrantRecord, type PurchaseRecord, type PurchaseState } from '../entitlements/model';

export type Role = 'customer' | 'admin';

export interface Identity {
  userId: string;
  email: string | null;
  role: Role;
  /** A linked Discord account. Simulated for the test persona; real linking needs the founder's Discord app (docs/DISCORD_INTEGRATION.md). */
  discord: { id: string; username: string; simulated: boolean } | null;
}

/** Hosts that must never accept test accounts or test purchases, whatever the environment variables say. */
export const PRODUCTION_HOSTS: readonly string[] = ['gameguides-nerdy-birdie.live', 'www.gameguides-nerdy-birdie.live', 'nerdybirdiegameguides.netlify.app'];

export interface PersonaSeed {
  /** Starting purchases (test store) and grants, written to the test ledger on first use and on reset. */
  purchases: { token: string; storeProductId: string; state: PurchaseState }[];
  grants: { grant: Grant; reason: string }[];
}

export interface Persona { id: string; label: string; description: string; identity: Identity | null; seed: PersonaSeed }

const none: PersonaSeed = { purchases: [], grants: [] };

/** The six test accounts the founder asked for. Ids are fixed so tests and the demo can refer to them. */
export const PERSONAS: readonly Persona[] = [
  { id: 'guest', label: 'Guest visitor', description: 'Not signed in. Sees the catalog and free preview.', identity: null, seed: none },
  { id: 'free', label: 'Registered free user', description: 'Signed in, owns nothing. Can test-buy the guide.',
    identity: { userId: 'test-free', email: 'free@test.invalid', role: 'customer', discord: null }, seed: none },
  { id: 'owner', label: 'GTA guide owner', description: 'Owns the GTA VI guide (test purchase).',
    identity: { userId: 'test-owner', email: 'owner@test.invalid', role: 'customer', discord: null },
    seed: { purchases: [{ token: 'test-purchased-owner01', storeProductId: 'guide_unlock_001', state: 'purchased' }], grants: [] } },
  { id: 'refunded', label: 'Refunded customer', description: 'Bought the guide, then was refunded. Access removed.',
    identity: { userId: 'test-refunded', email: 'refunded@test.invalid', role: 'customer', discord: null },
    seed: { purchases: [{ token: 'test-purchased-refund01', storeProductId: 'guide_unlock_001', state: 'refunded' }], grants: [] } },
  { id: 'discord', label: 'Discord-linked customer', description: 'Owns the guide and has a (simulated) linked Discord account.',
    identity: { userId: 'test-discord', email: 'discord@test.invalid', role: 'customer', discord: { id: '000000000000000001', username: 'cozmc_tester', simulated: true } },
    seed: { purchases: [{ token: 'test-purchased-discord01', storeProductId: 'guide_unlock_001', state: 'purchased' }], grants: [] } },
  { id: 'admin', label: 'Administrator', description: 'Can look up customers. Guide access comes from a logged manual grant, not a purchase.',
    identity: { userId: 'test-admin', email: 'admin@test.invalid', role: 'admin', discord: null },
    seed: { purchases: [], grants: [{ grant: 'guide:gta-vi', reason: 'Administrator review access (test site)' }] } },
];

/** The personas' starting purchases (test store, acknowledged) and grants, as ledger records. One source for every test ledger. */
export function personaSeedRecords(at: string): { purchases: PurchaseRecord[]; grants: GrantRecord[] } {
  const purchases: PurchaseRecord[] = [];
  const grants: GrantRecord[] = [];
  for (const p of PERSONAS) {
    if (!p.identity) continue;
    const userId = p.identity.userId;
    for (const x of p.seed.purchases) purchases.push({ store: 'test', token: x.token, storeProductId: x.storeProductId, productId: productForStoreId('test', x.storeProductId)!.id,
      orderId: `TEST.${x.token}`, state: x.state, acknowledged: true, userId, createdAt: at, updatedAt: at });
    for (const g of p.seed.grants) grants.push({ userId, grant: g.grant, grantedBy: 'test-admin', reason: g.reason, active: true, createdAt: at });
  }
  return { purchases, grants };
}

export const personaById = (id: string) => PERSONAS.find((p) => p.id === id);
export const personaByUser = (userId: string) => PERSONAS.find((p) => p.identity?.userId === userId);

type Env = Record<string, string | undefined>;

const hostOf = (url: string | undefined) => { try { return url ? new URL(url).hostname : ''; } catch { return ''; } };

/** Test accounts run only on a staging deploy with the switch on and a real secret, never on a production host. */
export function testAuthAllowed(env: Env, requestUrl: string): boolean {
  if (env.NB_ENV !== 'staging' || env.NB_TEST_ACCOUNTS !== 'on') return false;
  if ((env.NB_TEST_AUTH_SECRET ?? '').length < 32) return false;
  const hosts = [hostOf(requestUrl), hostOf(env.URL)].filter(Boolean);
  return hosts.length > 0 && !hosts.some((h) => PRODUCTION_HOSTS.includes(h));
}

const SESSION_HOURS = 8;
const sign = (secret: string, body: string) => createHmac('sha256', secret).update(body).digest('base64url');

export function issueTestSession(secret: string, personaId: string, now = Date.now()): string | null {
  const p = personaById(personaId);
  if (!p?.identity) return null;
  const body = `nbtest.${p.id}.${Math.floor(now / 1000) + SESSION_HOURS * 3600}`;
  return `${body}.${sign(secret, body)}`;
}

/** The identity behind a test session token, or null if it's missing, forged, expired or for an unknown persona. */
export function verifyTestSession(secret: string, token: string, now = Date.now()): Identity | null {
  const m = /^(nbtest\.([a-z]+)\.(\d{10}))\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!m) return null;
  const want = Buffer.from(sign(secret, m[1]!));
  const got = Buffer.from(m[4]!);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  if (Number(m[3]) * 1000 < now) return null;
  return personaById(m[2]!)?.identity ?? null;
}

export const bearer = (req: Request) => (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
