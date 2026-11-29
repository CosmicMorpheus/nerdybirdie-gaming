import { z } from 'zod';
import registryJson from '../../../content/products.json';

/**
 * Per-guide purchases (founder, 29 Nov 2026): each premium guide is a one-time, non-consumable purchase. Ownership belongs
 * to the customer's account, so it works on every device and on the website once signed in.
 *
 * This module is the store-agnostic core: products, purchase states and the rule that turns verified purchases into
 * entitlements. It never trusts the client: a purchase only counts after a store verifier (server side) has checked it.
 */

/**
 * What an entitlement unlocks: one guide (`guide:<id>`) or, if the founder ever makes a map paid, one map (`map:<id>`).
 * Map access is a separate grant on purpose, so the map can stay free (founder, 29 Nov 2026) or change later on its own.
 */
export type Grant = `guide:${string}` | `map:${string}`;
export const GRANT_PATTERN = /^(guide|map):[a-z0-9-]+$/;
export const isGrant = (s: string): s is Grant => GRANT_PATTERN.test(s);

/** Purchase sources. Apple and a website checkout are planned (founder, 29 Nov 2026) but not built: add them here when approved. */
export type Store = 'google_play' | 'test';

export interface Product {
  /** Permanent id from content/products.json (guide_unlock_NNN), never shown to customers. */
  id: string;
  guideId: string;
  grants: Grant[];
  /** Store-specific product ids. Prices are never stored here: the store supplies the local price. */
  storeIds: Partial<Record<Store, string>>;
}

const ProductId = z.string().regex(/^guide_unlock_\d{3}$/, 'guide_unlock_NNN');
export const ProductRegistry = z.strictObject({
  schemaVersion: z.literal(1),
  note: z.string().optional(),
  products: z.array(z.discriminatedUnion('status', [
    z.strictObject({
      id: ProductId,
      status: z.literal('active'),
      guideId: z.string().regex(/^[a-z0-9-]+$/),
      grant: z.string().regex(/^guide:[a-z0-9-]+$/),
      stores: z.strictObject({ google_play: z.string().regex(/^[a-z0-9_.]+$/).optional(), test: z.string().regex(/^[a-z0-9_.]+$/).optional() }),
    }),
    // A reserved id holds its number for a future guide. It has no guide and no store ids, so nothing can be bought.
    z.strictObject({ id: ProductId, status: z.literal('reserved') }),
  ])),
});

/** Parse and check the registry: unique ids, unique store ids, grant matches the guide. Throws on any problem. */
export function parseRegistry(raw: unknown): Product[] {
  const reg = ProductRegistry.parse(raw);
  const ids = reg.products.map((p) => p.id);
  if (new Set(ids).size !== ids.length) throw new Error('products.json: duplicate product id');
  const active = reg.products.filter((p) => p.status === 'active');
  for (const p of active) if (p.grant !== `guide:${p.guideId}`) throw new Error(`products.json: ${p.id} grant must be guide:${p.guideId}`);
  if (new Set(active.map((p) => p.guideId)).size !== active.length) throw new Error('products.json: two products for one guide');
  for (const store of ['google_play', 'test'] as const) {
    const sids = active.map((p) => p.stores[store]).filter(Boolean);
    if (new Set(sids).size !== sids.length) throw new Error(`products.json: duplicate ${store} id`);
  }
  return active.map((p) => ({ id: p.id, guideId: p.guideId, grants: [p.grant as Grant], storeIds: p.stores }));
}

/** Products that can be bought. Reserved ids are left out. */
export const PRODUCTS: readonly Product[] = parseRegistry(registryJson);

export function productForStoreId(store: Store, storeProductId: string): Product | undefined {
  return PRODUCTS.find((p) => p.storeIds[store] === storeProductId);
}

export function productForGuide(guideId: string): Product | undefined {
  return PRODUCTS.find((p) => p.guideId === guideId);
}

/**
 * Normalised purchase state after server-side verification.
 * pending: paid but not cleared (e.g. cash payment): never unlocks. purchased: unlocks. canceled: never completed.
 * refunded / revoked: was owned, access removed.
 */
export type PurchaseState = 'pending' | 'purchased' | 'canceled' | 'refunded' | 'revoked';

export interface VerifiedPurchase {
  store: Store;
  /** The store's purchase token: unique per purchase, the key for duplicate protection. */
  token: string;
  storeProductId: string;
  orderId: string | null;
  state: PurchaseState;
  acknowledged: boolean;
}

/**
 * A customer's ownership of one guide. Kept separate from the guide's release status (founder brief §8).
 * none = Not Purchased, pending = Purchase Pending, owned = Owned, revoked = Refunded or Revoked (and not owned again since).
 */
export type EntitlementStatus = 'owned' | 'pending' | 'revoked' | 'none';
export type EntitlementSource = 'purchase' | 'grant';

export interface PurchaseRecord extends VerifiedPurchase {
  userId: string;
  productId: string;
  createdAt: string;
  updatedAt: string;
}

export interface GrantRecord {
  userId: string;
  grant: Grant;
  /** Who granted it (admin user id) and why: support, reviewer access, testing. Never mistaken for a paid purchase. */
  grantedBy: string;
  reason: string;
  active: boolean;
  createdAt: string;
}

export interface AuditEntry {
  at: string;
  actor: string;
  action: string;
  target: string;
  detail?: string;
}

/** The ledger's storage. A Supabase implementation sits behind the server functions; tests use the in-memory one. */
export interface Repo {
  findPurchase(store: Store, token: string): Promise<PurchaseRecord | undefined>;
  savePurchase(p: PurchaseRecord): Promise<void>;
  purchasesFor(userId: string): Promise<PurchaseRecord[]>;
  saveGrant(g: GrantRecord): Promise<void>;
  grantsFor(userId: string): Promise<GrantRecord[]>;
  audit(e: AuditEntry): Promise<void>;
}

/** Verifies a token with the store (server side only). Google's implementation calls the Play Developer API. */
export interface StoreVerifier {
  store: Store;
  verify(token: string, storeProductId: string): Promise<VerifiedPurchase>;
}
