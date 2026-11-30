/**
 * Server-side access rules (founder, 29 Nov 2026). Pure request handlers: the Netlify functions in netlify/functions/ only
 * wire in the real sign-in check, ledger storage and content, so every permission rule here is unit tested with the test
 * personas (tests/unit/access-server.test.ts).
 *
 * The rule that matters: premium guide content leaves the server only for a signed-in account whose ownership of that guide
 * is "owned" in the ledger (a verified, unrefunded purchase or a logged manual grant). Nothing the browser says counts.
 */
import type { PremiumPayload } from '../content/access';
import { applyStoreEvent, ownership, recordPurchase, tokenRef } from '../entitlements/ledger';
import { productForGuide, type EntitlementSource, type EntitlementStatus, type Grant, type Repo } from '../entitlements/model';
import { testVerifier } from '../entitlements/stores';
import { planDiscordRoles, type DiscordRoleMap } from '../discord/roles';
import type { Identity } from './test-auth';
import type { AccountStore } from './supabase';

export interface GuideInfo { id: string; title: string; grant: Grant; productId: string; freeSections: readonly string[] }

export interface ServerDeps {
  /** Who is calling, from a verified session token; null when signed out or the token is invalid. */
  identify(req: Request): Promise<Identity | null>;
  repo: Repo;
  /** Premium guides that can be bought (premium in game.json and active in content/products.json). */
  guides: readonly GuideInfo[];
  premium(gameId: string): PremiumPayload | null;
  /** Discord role ids per guide, once the founder sets them up. Empty = roles not configured (nothing is assigned). */
  discordRoles?: DiscordRoleMap;
  /** Account deletion. Present only where real accounts exist (Supabase); absent on the test site's persona accounts. */
  accounts?: AccountStore;
}

/** The premium guides this caller owns (empty when signed out). */
export async function ownedGuideIds(req: Request, deps: ServerDeps): Promise<Set<string>> {
  const who = await deps.identify(req);
  const owned = new Set<string>();
  if (!who) return owned;
  for (const g of deps.guides) if ((await ownership(deps.repo, who.userId, g.grant)).status === 'owned') owned.add(g.id);
  return owned;
}

/**
 * Can this caller read this guide entry in full? Free sections: everyone. Paid sections of a premium guide: owners only.
 * Server side this is deliberately fail-closed: a premium guide's paid sections are treated as locked on every deploy, even
 * one whose pages were built without the paywall, so a server feature can never hand out paid text by mistake.
 */
export function entryVisibleTo(e: { gameId: string; category: string }, guides: readonly GuideInfo[], owned: ReadonlySet<string>): boolean {
  const g = guides.find((x) => x.id === e.gameId);
  return !g || owned.has(g.id) || g.freeSections.includes(e.category);
}

const HEADERS = { 'content-type': 'application/json', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex', vary: 'authorization' };
export const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: HEADERS });
const fail = (status: number, error: string, extra: Record<string, unknown> = {}) => json({ error, ...extra }, status);

/** GET /api/guides/:id/content: the premium part of one guide, for its owners only. */
export async function handleGuideContent(req: Request, guideId: string, deps: ServerDeps): Promise<Response> {
  if (req.method !== 'GET') return fail(405, 'method-not-allowed');
  const guide = deps.guides.find((g) => g.id === guideId);
  const payload = guide ? deps.premium(guide.id) : null;
  if (!guide || !payload) return fail(404, 'unknown-guide');
  const who = await deps.identify(req);
  if (!who) return fail(401, 'sign-in-required');
  const { status } = await ownership(deps.repo, who.userId, guide.grant);
  if (status !== 'owned') return fail(403, 'not-owned', { state: status });
  return json(payload);
}

export interface LibraryItem { guideId: string; title: string; productId: string; state: EntitlementStatus; via: EntitlementSource | null }

/** GET /api/me/library: the caller's guides and their ownership states, connected accounts and community access. */
export async function handleLibrary(req: Request, deps: ServerDeps): Promise<Response> {
  if (req.method !== 'GET') return fail(405, 'method-not-allowed');
  const who = await deps.identify(req);
  if (!who) return json({ signedIn: false, guides: deps.guides.map((g) => ({ guideId: g.id, title: g.title, productId: g.productId, state: 'none', via: null })) });
  const guides: LibraryItem[] = [];
  for (const g of deps.guides) {
    const { status, via } = await ownership(deps.repo, who.userId, g.grant);
    guides.push({ guideId: g.id, title: g.title, productId: g.productId, state: status, via });
  }
  const owned = guides.filter((g) => g.state === 'owned').map((g) => g.guideId);
  return json({
    signedIn: true,
    user: { id: who.userId, email: who.email, role: who.role },
    connected: { discord: who.discord ? { username: who.discord.username, simulated: who.discord.simulated } : null },
    guides,
    community: {
      eligible: owned.length > 0,
      // What the bot would do for this customer. Nothing is sent to Discord in this milestone.
      discordPlan: who.discord ? planDiscordRoles({ ownedGuides: owned, currentRoleIds: [], roles: deps.discordRoles ?? { guideOwner: null, perGuide: {} } }) : null,
    },
  });
}

/**
 * POST /api/test/purchase (test site only): simulate a Google Play outcome through the real ledger rules.
 * Body: { guideId, outcome: 'purchased' | 'pending' | 'canceled' | 'refund' }. The caller must already have checked
 * testAuthAllowed(); this handler never runs in production.
 */
export async function handleTestPurchase(req: Request, deps: ServerDeps): Promise<Response> {
  if (req.method !== 'POST') return fail(405, 'method-not-allowed');
  const who = await deps.identify(req);
  if (!who) return fail(401, 'sign-in-required');
  let body: { guideId?: unknown; outcome?: unknown };
  try { body = await req.json(); } catch { return fail(400, 'bad-json'); }
  const guide = deps.guides.find((g) => g.id === body.guideId);
  const product = guide ? productForGuide(guide.id) : undefined;
  const storeProductId = product?.storeIds.test;
  if (!guide || !storeProductId) return fail(404, 'unknown-guide');
  if (body.outcome === 'refund') {
    const mine = (await deps.repo.purchasesFor(who.userId)).filter((p) => p.store === 'test' && p.productId === product!.id && p.state === 'purchased');
    for (const p of mine) await applyStoreEvent(deps.repo, 'test', p.token, 'refunded');
    return json({ refunded: mine.length, state: (await ownership(deps.repo, who.userId, guide.grant)).status });
  }
  if (body.outcome !== 'purchased' && body.outcome !== 'pending' && body.outcome !== 'canceled') return fail(400, 'bad-outcome');
  const token = `test-${body.outcome}-${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const verified = await testVerifier().verify(token, storeProductId);
  // Acknowledged straight away, as the real verify function will do with Google after recording the purchase.
  const r = await recordPurchase(deps.repo, who.userId, { ...verified, acknowledged: verified.state === 'purchased' });
  if (!r.ok) return fail(409, r.reason);
  return json({ state: r.status, purchaseState: r.purchase.state });
}

/** GET /api/admin/customer?user=<user id>: a customer's purchases and grants, for support. Administrators only; every lookup is logged. */
export async function handleAdminCustomer(req: Request, deps: ServerDeps): Promise<Response> {
  if (req.method !== 'GET') return fail(405, 'method-not-allowed');
  const who = await deps.identify(req);
  if (!who) return fail(401, 'sign-in-required');
  if (who.role !== 'admin') return fail(403, 'admin-only');
  const userId = new URL(req.url).searchParams.get('user') ?? '';
  if (!/^[A-Za-z0-9-]{1,64}$/.test(userId)) return fail(400, 'bad-user');
  await deps.repo.audit({ at: new Date().toISOString(), actor: who.userId, action: 'admin.customer-lookup', target: userId });
  const purchases = (await deps.repo.purchasesFor(userId)).map((p) => ({
    store: p.store, productId: p.productId, state: p.state, acknowledged: p.acknowledged, token: tokenRef(p.store, p.token), createdAt: p.createdAt, updatedAt: p.updatedAt,
  }));
  const grants = (await deps.repo.grantsFor(userId)).map((g) => ({ grant: g.grant, grantedBy: g.grantedBy, reason: g.reason, active: g.active, createdAt: g.createdAt }));
  return json({ user: userId, purchases, grants });
}

/**
 * POST /api/account/delete { confirm: "DELETE" }: delete the caller's own account (Google Play requires deletion both in the
 * app and on the web). Only ever the signed-in caller's account; an administrator can't delete someone else's here.
 * Logged without the email. Purchase records are kept, detached, for accounting and fraud prevention (see supabase.ts).
 */
export async function handleAccountDelete(req: Request, deps: ServerDeps): Promise<Response> {
  if (req.method !== 'POST') return fail(405, 'method-not-allowed');
  if (!deps.accounts) return fail(503, 'accounts-not-available');
  const who = await deps.identify(req);
  if (!who) return fail(401, 'sign-in-required');
  let body: { confirm?: unknown };
  try { body = await req.json(); } catch { return fail(400, 'bad-json'); }
  if (body.confirm !== 'DELETE') return fail(400, 'confirmation-required');
  await deps.repo.audit({ at: new Date().toISOString(), actor: who.userId, action: 'account.delete-requested', target: who.userId });
  try {
    await deps.accounts.deleteAccount(who.userId);
  } catch {
    return fail(502, 'delete-failed');
  }
  await deps.repo.audit({ at: new Date().toISOString(), actor: 'system', action: 'account.deleted', target: who.userId });
  return json({ deleted: true });
}
