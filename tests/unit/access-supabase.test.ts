import { describe, expect, it } from 'vitest';
import { supabaseAccounts, supabaseIdentify, supabaseRepo, type SupabaseLike } from '../../src/lib/access/supabase';
import { handleAccountDelete, handleGuideContent, type ServerDeps } from '../../src/lib/access/server';
import { recordPurchase, applyStoreEvent, statusFor } from '../../src/lib/entitlements/ledger';
import { premiumFor, premiumGuides } from '../../netlify/lib/access/content.mts';

const ALICE = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';

/**
 * A small stand-in for the supabase-js client: tables in memory, the query-builder calls the adapters use, a fake
 * getClaims that accepts "valid:<uuid>[:role]" tokens, and deleteUser that applies the migrations' cascade rules.
 */
function fakeSupabase() {
  const tables: Record<string, Record<string, unknown>[]> = { purchases: [], grants: [], audit_log: [], profiles: [], discord_links: [], progress: [] };
  const deleted: string[] = [];
  const query = (table: string) => {
    const filters: [string, unknown][] = [];
    const rows = () => tables[table]!.filter((r) => filters.every(([k, v]) => r[k] === v));
    const builder = {
      select() { return builder; },
      eq(k: string, v: unknown) { filters.push([k, v]); return builder; },
      async maybeSingle() { return { data: rows()[0] ?? null, error: null }; },
      then(res: (v: { data: unknown; error: null }) => unknown) { return Promise.resolve({ data: rows(), error: null }).then(res); },
    };
    return {
      ...builder,
      async insert(row: Record<string, unknown>) { tables[table]!.push({ ...row }); return { data: null, error: null }; },
      async upsert(row: Record<string, unknown>, opts: { onConflict: string }) {
        const keys = opts.onConflict.split(',');
        const i = tables[table]!.findIndex((r) => keys.every((k) => r[k] === row[k]));
        if (i >= 0) tables[table]![i] = { ...row }; else tables[table]!.push({ ...row });
        return { data: null, error: null };
      },
    };
  };
  const client: SupabaseLike = {
    auth: {
      async getClaims(jwt: string) {
        const m = /^valid:([0-9a-f-]{36})(?::(\w+))?$/.exec(jwt);
        if (!m) return { data: null, error: new Error('invalid JWT') };
        return { data: { claims: { sub: m[1], role: m[2] ?? 'authenticated', email: 'x@test.invalid' } }, error: null };
      },
      admin: {
        async deleteUser(id: string) {
          deleted.push(id);
          // Migration rules: progress, profile, Discord link and grants cascade; purchases are kept with user_id set to null.
          for (const t of ['progress', 'profiles', 'discord_links', 'grants']) tables[t] = tables[t]!.filter((r) => r.user_id !== id);
          for (const p of tables.purchases!) if (p.user_id === id) p.user_id = null;
          return { error: null };
        },
      },
    },
    from: (t: string) => query(t),
  };
  return { client, tables, deleted };
}

const req = (token?: string, init: RequestInit = {}) =>
  new Request('https://nb-staging.netlify.app/api/x', { ...init, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json' } });
const purchase = (token: string, state: 'purchased' | 'pending' = 'purchased') =>
  ({ store: 'google_play' as const, token, storeProductId: 'guide_unlock_001', orderId: 'GPA.1', state, acknowledged: true });

describe('Supabase sign-in check', () => {
  it('accepts a verified token; role and Discord link come from our tables, not the token', async () => {
    const { client, tables } = fakeSupabase();
    tables.profiles!.push({ user_id: ALICE, role: 'admin' });
    tables.discord_links!.push({ user_id: ALICE, discord_id: '123456789012345678', username: 'alice' });
    expect(await supabaseIdentify(client, `valid:${ALICE}`)).toEqual({ userId: ALICE, email: 'x@test.invalid', role: 'admin', discord: { id: '123456789012345678', username: 'alice', simulated: false } });
    expect((await supabaseIdentify(client, `valid:${BOB}`))?.role).toBe('customer');
  });
  it('refuses invalid tokens, the anon role and missing tokens', async () => {
    const { client } = fakeSupabase();
    for (const t of ['', 'garbage', `valid:${ALICE}:anon`, `valid:not-a-uuid-not-a-uuid-not-a-uuid-xx`]) expect(await supabaseIdentify(client, t)).toBeNull();
  });
});

describe('Postgres ledger keeps the same rules', () => {
  it('purchase, duplicate token from another account, refund', async () => {
    const { client, tables } = fakeSupabase();
    const repo = supabaseRepo(client);
    expect((await recordPurchase(repo, ALICE, purchase('tok-1'))).ok).toBe(true);
    expect(await statusFor(repo, ALICE, 'guide:gta-vi')).toBe('owned');
    expect(await recordPurchase(repo, BOB, purchase('tok-1'))).toEqual({ ok: false, reason: 'token-belongs-to-another-account' });
    await applyStoreEvent(repo, 'google_play', 'tok-1', 'refunded');
    expect(await statusFor(repo, ALICE, 'guide:gta-vi')).toBe('revoked');
    expect(tables.purchases).toHaveLength(1);
    expect(JSON.stringify(tables.audit_log)).not.toContain('tok-1-full-token');
  });
});

describe('account deletion', () => {
  const setup = () => {
    const f = fakeSupabase();
    const deps: ServerDeps = { repo: supabaseRepo(f.client), guides: premiumGuides(), premium: premiumFor, identify: (r) => supabaseIdentify(f.client, (r.headers.get('authorization') ?? '').slice(7)), accounts: supabaseAccounts(f.client) };
    return { ...f, deps };
  };

  it('needs a signed-in caller and an explicit confirmation', async () => {
    const { deps, deleted } = setup();
    expect((await handleAccountDelete(req(undefined, { method: 'POST', body: '{"confirm":"DELETE"}' }), deps)).status).toBe(401);
    expect((await handleAccountDelete(req(`valid:${ALICE}`, { method: 'POST', body: '{}' }), deps)).status).toBe(400);
    expect((await handleAccountDelete(req(`valid:${ALICE}`, { method: 'GET' }), deps)).status).toBe(405);
    expect(deleted).toEqual([]);
  });

  it('deletes only the caller; purchases are kept but detached, so an old token unlocks nothing afterwards', async () => {
    const { deps, deleted, tables } = setup();
    await recordPurchase(deps.repo, ALICE, purchase('tok-a'));
    await recordPurchase(deps.repo, BOB, purchase('tok-b'));
    tables.progress!.push({ user_id: ALICE, data: {} }, { user_id: BOB, data: {} });
    expect((await handleGuideContent(req(`valid:${ALICE}`), 'gta-vi', deps)).status).toBe(200);
    const r = await handleAccountDelete(req(`valid:${ALICE}`, { method: 'POST', body: '{"confirm":"DELETE"}' }), deps);
    expect(r.status).toBe(200);
    expect(deleted).toEqual([ALICE]);
    expect(tables.progress!.map((p) => p.user_id)).toEqual([BOB]);
    expect(tables.purchases!.find((p) => p.purchase_token === 'tok-a')?.user_id).toBeNull();
    // An access token issued before deletion still passes the signature check until it expires, but owns nothing now.
    expect((await handleGuideContent(req(`valid:${ALICE}`), 'gta-vi', deps)).status).toBe(403);
    expect((await handleGuideContent(req(`valid:${BOB}`), 'gta-vi', deps)).status).toBe(200);
    expect(tables.audit_log!.map((a) => a.action)).toEqual(expect.arrayContaining(['account.delete-requested', 'account.deleted']));
    // A refund arriving later for the detached purchase still updates it.
    await applyStoreEvent(deps.repo, 'google_play', 'tok-a', 'refunded');
    expect(tables.purchases!.find((p) => p.purchase_token === 'tok-a')).toMatchObject({ user_id: null, state: 'refunded' });
  });

  it('is unavailable where real accounts are not set up (test personas, production today)', async () => {
    const { deps } = setup();
    expect((await handleAccountDelete(req(`valid:${ALICE}`, { method: 'POST', body: '{"confirm":"DELETE"}' }), { ...deps, accounts: undefined })).status).toBe(503);
  });
});

describe('restoring after account deletion', () => {
  it('a detached purchase re-verified by the store attaches to the new account; an owned one still cannot move', async () => {
    const f = fakeSupabase();
    const repo = supabaseRepo(f.client);
    await recordPurchase(repo, ALICE, purchase('tok-r'));
    await supabaseAccounts(f.client).deleteAccount(ALICE);
    const NEW_ALICE = '33333333-3333-4333-8333-333333333333';
    const r = await recordPurchase(repo, NEW_ALICE, purchase('tok-r'));
    expect(r.ok && r.status).toBe('owned');
    expect(f.tables.purchases).toHaveLength(1);
    expect(f.tables.audit_log!.some((a) => a.action === 'purchase.reattached')).toBe(true);
    expect(await recordPurchase(repo, BOB, purchase('tok-r'))).toEqual({ ok: false, reason: 'token-belongs-to-another-account' });
  });
});

describe('which sign-in a deploy uses', async () => {
  const { accountsOn } = await import('../../netlify/lib/access/deps.mts');
  it('real accounts only with the switch, a Supabase project URL and a service key', () => {
    const ok = { NB_ACCOUNTS: 'on', SUPABASE_URL: 'https://abcdefgh.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'x'.repeat(40) };
    expect(accountsOn(ok)).toBe(true);
    expect(accountsOn({ ...ok, NB_ACCOUNTS: 'off' })).toBe(false);
    expect(accountsOn({ ...ok, SUPABASE_URL: 'https://evil.example.com' })).toBe(false);
    expect(accountsOn({ ...ok, SUPABASE_SERVICE_ROLE_KEY: '' })).toBe(false);
    expect(accountsOn({})).toBe(false);
  });
});
