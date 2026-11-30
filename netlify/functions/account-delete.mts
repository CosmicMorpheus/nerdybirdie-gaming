import type { Config } from '@netlify/functions';
import { handleAccountDelete } from '../../src/lib/access/server.ts';
import { depsFor } from '../lib/access/deps.mts';

/** A signed-in customer deletes their own account (src/lib/access/server.ts). 503 where real accounts aren't set up. */
export default async (req: Request) => handleAccountDelete(req, await depsFor(req));

export const config: Config = {
  path: '/api/account/delete',
  method: 'POST',
  rateLimit: { windowLimit: 5, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
