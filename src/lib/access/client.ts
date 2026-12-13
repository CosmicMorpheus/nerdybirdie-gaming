/**
 * Browser side of guide ownership. Asks the server what the signed-in customer owns and fetches premium content for owners.
 * Nothing here is access control: the server decides (src/lib/access/server.ts). Premium content is kept in memory only,
 * never in localStorage or any cache, so it isn't left behind on shared devices.
 */
import { TEST_ACCOUNTS } from '../../config';
import { ACCOUNTS_ENABLED } from '../account/config';
import type { PremiumPayload } from '../content/access';
import type { EntitlementSource, EntitlementStatus } from '../entitlements/model';

export const TEST_SESSION_KEY = 'nbg:test-session';

export interface LibraryResponse {
  signedIn: boolean;
  user?: { id: string; email: string | null; role: 'customer' | 'admin' };
  connected?: { discord: { username: string; simulated: boolean } | null };
  guides: { guideId: string; title: string; productId: string; state: EntitlementStatus; via: EntitlementSource | null }[];
  community?: { eligible: boolean; discordPlan: { add: string[]; remove: string[]; configured: boolean } | null };
}

function storage(): Storage | null { try { return window.localStorage; } catch { return null; } }

/** The current session token: a test-persona token on the test site, the Supabase access token once accounts are on. */
export async function sessionToken(): Promise<string | null> {
  // Real accounts take precedence; the test personas only exist while accounts are off (TEST_ACCOUNTS is false then).
  if (ACCOUNTS_ENABLED) {
    const { supabase } = await import('../account/client');
    return (await supabase().auth.getSession()).data.session?.access_token ?? null;
  }
  if (TEST_ACCOUNTS) { try { return storage()?.getItem(TEST_SESSION_KEY) ?? null; } catch { return null; } }
  return null;
}

export function setTestSession(token: string | null) {
  try { if (token) storage()?.setItem(TEST_SESSION_KEY, token); else storage()?.removeItem(TEST_SESSION_KEY); } catch { /* storage blocked: stays signed out */ }
}

/** fetch() with the session token, for any endpoint whose answer depends on what the customer owns. */
export async function authed(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await sessionToken();
  return fetch(path, { ...init, credentials: 'same-origin', cache: 'no-store', headers: { ...(init.headers ?? {}), ...(token ? { authorization: `Bearer ${token}` } : {}) } });
}

export async function fetchLibrary(): Promise<LibraryResponse> {
  const r = await authed('/api/me/library');
  if (!r.ok || !r.headers.get('content-type')?.includes('json')) throw new Error(`library ${r.status}`);
  return r.json();
}

/** Premium content, or a reason it wasn't returned. */
export async function fetchPremium(gameId: string): Promise<{ ok: true; payload: PremiumPayload } | { ok: false; status: number }> {
  const r = await authed(`/api/guides/${encodeURIComponent(gameId)}/content`);
  if (!r.ok || !r.headers.get('content-type')?.includes('json')) return { ok: false, status: r.status };
  return { ok: true, payload: await r.json() };
}

export async function testPurchase(guideId: string, outcome: 'purchased' | 'pending' | 'canceled' | 'refund') {
  const r = await authed('/api/test/purchase', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ guideId, outcome }) });
  return { ok: r.ok, body: await r.json().catch(() => ({})) };
}
