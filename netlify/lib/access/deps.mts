/**
 * Wires the access handlers to this deploy:
 * - Real accounts (NB_ACCOUNTS=on with SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY): Supabase sign-in and the Postgres ledger.
 *   Takes precedence; the six test personas are then switched off (create real test accounts instead).
 * - Test personas (test site only: NB_ENV=staging, NB_TEST_ACCOUNTS=on, NB_TEST_AUTH_SECRET, non-production host):
 *   persona sessions + the Blobs test ledger.
 * - Anything else, including production today: nobody is signed in, so premium content is never returned.
 * Simulated purchases (test store) are allowed on staging only: with personas, or with real accounts when NB_TEST_STORE=on.
 */
import { createClient } from '@supabase/supabase-js';
import type { ServerDeps } from '../../../src/lib/access/server.ts';
import { supabaseAccounts, supabaseIdentify, supabaseRepo, type SupabaseLike } from '../../../src/lib/access/supabase.ts';
import { bearer, PRODUCTION_HOSTS, testAuthAllowed, verifyTestSession } from '../../../src/lib/access/test-auth.ts';
import { testStoreAllowed } from '../../../src/lib/entitlements/stores.ts';
import { memoryRepo } from '../../../src/lib/entitlements/memory.ts';
import { premiumFor, premiumGuides } from './content.mts';
import { blobsRepo, seedTestLedger } from './test-ledger.mts';

export const env = (): Record<string, string | undefined> => process.env;

export function accountsOn(e = env()): boolean {
  return e.NB_ACCOUNTS === 'on' && /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(e.SUPABASE_URL ?? '') && (e.SUPABASE_SERVICE_ROLE_KEY ?? '').length > 20;
}
/** The six test personas: test site only, and only while real accounts are off. */
export const testMode = (req: Request) => !accountsOn() && testAuthAllowed(env(), req.url);
/** Simulated purchases: personas, or real accounts on staging with NB_TEST_STORE=on. Never on a production host. */
export const testStoreMode = (req: Request) => {
  if (testMode(req)) return true;
  let host = '';
  try { host = new URL(req.url).hostname; } catch { return false; }
  return accountsOn() && !PRODUCTION_HOSTS.includes(host) && testStoreAllowed(env(), PRODUCTION_HOSTS);
};

let db: SupabaseLike | null = null;
const supabase = (): SupabaseLike => {
  db ??= createClient(env().SUPABASE_URL!, env().SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } }) as unknown as SupabaseLike;
  return db;
};

export async function depsFor(req: Request): Promise<ServerDeps> {
  const base = { guides: premiumGuides(), premium: premiumFor };
  if (accountsOn()) {
    const client = supabase();
    return { ...base, repo: supabaseRepo(client), identify: (r) => supabaseIdentify(client, bearer(r)), accounts: supabaseAccounts(client) };
  }
  if (testMode(req)) {
    await seedTestLedger();
    const secret = env().NB_TEST_AUTH_SECRET!;
    return { ...base, repo: blobsRepo(), identify: async (r) => verifyTestSession(secret, bearer(r)) };
  }
  return { ...base, repo: memoryRepo(), identify: async () => null };
}
