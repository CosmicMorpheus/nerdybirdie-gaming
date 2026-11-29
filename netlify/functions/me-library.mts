import type { Config } from '@netlify/functions';
import { handleLibrary } from '../../src/lib/access/server.ts';
import { depsFor } from '../lib/access/deps.mts';

/** The signed-in customer's guides, ownership states and connected accounts. */
export default async (req: Request) => handleLibrary(req, await depsFor(req));

export const config: Config = {
  path: '/api/me/library',
  method: 'GET',
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
