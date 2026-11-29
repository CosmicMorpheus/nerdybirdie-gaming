/**
 * Wires the access handlers to this deploy. Three cases:
 * - Test site with test accounts on (NB_ENV=staging, NB_TEST_ACCOUNTS=on, NB_TEST_AUTH_SECRET, non-production host):
 *   persona sessions + the Blobs test ledger.
 * - Supabase configured (Milestone 3): real sign-in and the Postgres ledger. Not built yet.
 * - Anything else, including production today: nobody is signed in, so premium content is never returned.
 */
import type { ServerDeps } from '../../../src/lib/access/server.ts';
import { bearer, testAuthAllowed, verifyTestSession } from '../../../src/lib/access/test-auth.ts';
import { memoryRepo } from '../../../src/lib/entitlements/memory.ts';
import { premiumFor, premiumGuides } from './content.mts';
import { blobsRepo, seedTestLedger } from './test-ledger.mts';

export const env = (): Record<string, string | undefined> => process.env;
export const testMode = (req: Request) => testAuthAllowed(env(), req.url);

export async function depsFor(req: Request): Promise<ServerDeps> {
  const base = { guides: premiumGuides(), premium: premiumFor };
  if (testMode(req)) {
    await seedTestLedger();
    const secret = env().NB_TEST_AUTH_SECRET!;
    return { ...base, repo: blobsRepo(), identify: async (r) => verifyTestSession(secret, bearer(r)) };
  }
  return { ...base, repo: memoryRepo(), identify: async () => null };
}
