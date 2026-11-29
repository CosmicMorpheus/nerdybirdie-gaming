/**
 * Test-site ledger in Netlify Blobs (store "nb-test-ledger"), used only while test accounts are allowed (staging).
 * Same Repo interface as the Supabase ledger that replaces it, so the access rules being tested are the real ones.
 * Seeded with the test personas' purchases on first use; POST /api/test/session { reset: true } reseeds it.
 */
import { getStore } from '@netlify/blobs';
import { createHash, randomUUID } from 'node:crypto';
import type { AuditEntry, GrantRecord, PurchaseRecord, Repo, Store } from '../../../src/lib/entitlements/model.ts';
import { personaSeedRecords } from '../../../src/lib/access/test-auth.ts';

interface UserDoc { purchases: PurchaseRecord[]; grants: GrantRecord[] }
const SEED_VERSION = '1';

const store = () => getStore({ name: 'nb-test-ledger', consistency: 'strong' });
const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 40);
const userKey = (id: string) => `u/${id}`;
const tokenKey = (s: Store, t: string) => `t/${s}/${hash(t)}`;

async function userDoc(id: string): Promise<UserDoc> {
  return ((await store().get(userKey(id), { type: 'json' })) as UserDoc | null) ?? { purchases: [], grants: [] };
}

export function blobsRepo(): Repo {
  return {
    async findPurchase(s, token) {
      const idx = (await store().get(tokenKey(s, token), { type: 'json' })) as { userId: string } | null;
      if (!idx) return undefined;
      return (await userDoc(idx.userId)).purchases.find((p) => p.store === s && p.token === token);
    },
    async savePurchase(p) {
      const doc = await userDoc(p.userId);
      const i = doc.purchases.findIndex((x) => x.store === p.store && x.token === p.token);
      if (i >= 0) doc.purchases[i] = p; else doc.purchases.push(p);
      await store().setJSON(userKey(p.userId), doc);
      await store().setJSON(tokenKey(p.store, p.token), { userId: p.userId });
    },
    async purchasesFor(userId) { return (await userDoc(userId)).purchases; },
    async saveGrant(g) { const doc = await userDoc(g.userId); doc.grants.push(g); await store().setJSON(userKey(g.userId), doc); },
    async grantsFor(userId) { return (await userDoc(userId)).grants; },
    async audit(e: AuditEntry) { await store().setJSON(`a/${e.at}-${randomUUID().slice(0, 8)}`, e); },
  };
}

/** Write the personas' starting purchases and grants. With reset, everything in the test ledger is cleared first. */
export async function seedTestLedger(reset = false): Promise<void> {
  const s = store();
  if (!reset && (await s.get('meta/seeded', { type: 'text' })) === SEED_VERSION) return;
  if (reset) {
    const { blobs } = await s.list();
    for (const b of blobs) await s.delete(b.key);
  }
  const { purchases, grants } = personaSeedRecords(new Date().toISOString());
  const users = new Set([...purchases.map((p) => p.userId), ...grants.map((g) => g.userId)]);
  for (const userId of users) {
    await s.setJSON(userKey(userId), { purchases: purchases.filter((p) => p.userId === userId), grants: grants.filter((g) => g.userId === userId) } satisfies UserDoc);
  }
  for (const p of purchases) await s.setJSON(tokenKey(p.store, p.token), { userId: p.userId });
  await s.set('meta/seeded', SEED_VERSION);
}
