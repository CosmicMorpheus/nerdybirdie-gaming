/**
 * Supabase adapters for the access rules (Milestone 3). Server-only: they use the service-role client, which bypasses
 * row-level security, so they must never be imported by browser code. Each one implements an interface the handlers in
 * src/lib/access/server.ts already use, so the rules tested with the test accounts are the rules that run here.
 *
 * Supabase docs used (checked 30 Nov 2026): auth.getClaims() verifies a JWT against the project's signing keys
 * (supabase.com/docs/reference/javascript/auth-getclaims); auth.admin.deleteUser() needs the service role
 * (supabase.com/docs/reference/javascript/auth-admin-deleteuser).
 */
import type { AuditEntry, GrantRecord, PurchaseRecord, PurchaseState, Repo, Store } from '../entitlements/model';
import { isGrant } from '../entitlements/model';
import type { Identity, Role } from './test-auth';

/** The part of the supabase-js client these adapters use. Kept narrow so tests can provide a small fake. */
export interface SupabaseLike {
  auth: {
    getClaims(jwt: string): Promise<{ data: { claims: Record<string, unknown> } | null; error: unknown }>;
    admin: { deleteUser(id: string, shouldSoftDelete?: boolean): Promise<{ error: unknown }> };
  };
  from(table: string): any; // eslint-disable-line @typescript-eslint/no-explicit-any -- supabase-js query builder
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Who is calling, from a Supabase access token. Verified by getClaims (signature, expiry, issuer); then the role and any
 * linked Discord account come from our own tables (never from the token's user-editable metadata).
 */
export async function supabaseIdentify(db: SupabaseLike, token: string): Promise<Identity | null> {
  if (!token || token.length > 4096) return null;
  const { data, error } = await db.auth.getClaims(token).catch((e) => ({ data: null, error: e }));
  const sub = data?.claims?.sub;
  if (error || typeof sub !== 'string' || !UUID.test(sub)) return null;
  // Only signed-in users: anonymous sign-ins (if ever enabled) and the anon key itself are not customers.
  if (data!.claims.role !== 'authenticated' || data!.claims.is_anonymous === true) return null;
  const [{ data: profile }, { data: link }] = await Promise.all([
    db.from('profiles').select('role').eq('user_id', sub).maybeSingle(),
    db.from('discord_links').select('discord_id, username').eq('user_id', sub).maybeSingle(),
  ]);
  const role: Role = profile?.role === 'admin' ? 'admin' : 'customer';
  const email = typeof data!.claims.email === 'string' ? data!.claims.email : null;
  return { userId: sub, email, role, discord: link ? { id: String(link.discord_id), username: String(link.username), simulated: false } : null };
}

type PurchaseRow = {
  user_id: string | null; store: Store; purchase_token: string; store_product_id: string; product_id: string; order_id: string | null;
  state: PurchaseState; acknowledged: boolean; created_at: string; updated_at: string;
};
const toPurchase = (r: PurchaseRow): PurchaseRecord => ({
  userId: r.user_id ?? '', store: r.store, token: r.purchase_token, storeProductId: r.store_product_id, productId: r.product_id,
  orderId: r.order_id, state: r.state, acknowledged: r.acknowledged, createdAt: r.created_at, updatedAt: r.updated_at,
});

const must = <T>(r: { data: T; error: unknown }, what: string): T => {
  if (r.error) throw new Error(`${what} failed`);
  return r.data;
};

/** The purchase ledger in Postgres (supabase/migrations/…_entitlements.sql). Same interface as the test ledgers. */
export function supabaseRepo(db: SupabaseLike): Repo {
  return {
    async findPurchase(store, token) {
      const row = must<PurchaseRow | null>(await db.from('purchases').select('*').eq('store', store).eq('purchase_token', token).maybeSingle(), 'find purchase');
      return row ? toPurchase(row) : undefined;
    },
    async savePurchase(p) {
      must(await db.from('purchases').upsert({
        // A purchase detached from a deleted account keeps user_id null (a later refund event still updates its state).
        user_id: p.userId || null, store: p.store, purchase_token: p.token, store_product_id: p.storeProductId, product_id: p.productId,
        order_id: p.orderId, state: p.state, acknowledged: p.acknowledged, created_at: p.createdAt, updated_at: p.updatedAt,
      }, { onConflict: 'store,purchase_token' }), 'save purchase');
    },
    async purchasesFor(userId) {
      if (!UUID.test(userId)) return [];
      return (must<PurchaseRow[] | null>(await db.from('purchases').select('*').eq('user_id', userId), 'list purchases') ?? []).map(toPurchase);
    },
    async saveGrant(g) {
      must(await db.from('grants').insert({ user_id: g.userId, grant_key: g.grant, granted_by: g.grantedBy, reason: g.reason, active: g.active, created_at: g.createdAt }), 'save grant');
    },
    async grantsFor(userId) {
      if (!UUID.test(userId)) return [];
      const rows = must<{ grant_key: string; granted_by: string; reason: string; active: boolean; created_at: string }[] | null>(
        await db.from('grants').select('grant_key, granted_by, reason, active, created_at').eq('user_id', userId), 'list grants') ?? [];
      return rows.filter((r) => isGrant(r.grant_key)).map((r): GrantRecord => ({
        userId, grant: r.grant_key as GrantRecord['grant'], grantedBy: r.granted_by, reason: r.reason, active: r.active, createdAt: r.created_at,
      }));
    },
    async audit(e: AuditEntry) {
      must(await db.from('audit_log').insert({ at: e.at, actor: e.actor, action: e.action, target: e.target, detail: e.detail ?? null }), 'audit');
    },
  };
}

/** Deleting a customer account (server side). */
export interface AccountStore {
  deleteAccount(userId: string): Promise<void>;
}

/**
 * Delete the auth user. The database does the rest in the same step (see the migrations): progress, profile, Discord link and
 * grants are deleted; purchase records are kept for accounting and fraud prevention but detached from the account
 * (user_id set to null and the deletion time stamped). A token issued before deletion can't unlock anything afterwards,
 * because ownership is looked up by user id and nothing belongs to that id any more.
 */
export function supabaseAccounts(db: SupabaseLike): AccountStore {
  return {
    async deleteAccount(userId) {
      if (!UUID.test(userId)) throw new Error('bad user id');
      const { error } = await db.auth.admin.deleteUser(userId, false);
      if (error) throw new Error('delete user failed');
    },
  };
}
