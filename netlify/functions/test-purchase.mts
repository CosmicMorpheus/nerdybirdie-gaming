import type { Config } from '@netlify/functions';
import { handleTestPurchase, json } from '../../src/lib/access/server.ts';
import { depsFor, testStoreMode } from '../lib/access/deps.mts';

/** Test site only: simulated store purchases through the real ledger rules. 404 everywhere else, including production. */
export default async (req: Request) => (testStoreMode(req) ? handleTestPurchase(req, await depsFor(req)) : json({ error: 'not-found' }, 404));

export const config: Config = {
  path: '/api/test/purchase',
  method: 'POST',
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
