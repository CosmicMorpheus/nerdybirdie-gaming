import type { Config } from '@netlify/functions';
import { handleAdminCustomer } from '../../src/lib/access/server.ts';
import { depsFor } from '../lib/access/deps.mts';

/** Support lookup of one customer's purchases and grants. Administrators only; every lookup is logged. */
export default async (req: Request) => handleAdminCustomer(req, await depsFor(req));

export const config: Config = {
  path: '/api/admin/customer',
  method: 'GET',
  rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
