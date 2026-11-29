import type { Config, Context } from '@netlify/functions';
import { handleGuideContent } from '../../src/lib/access/server.ts';
import { depsFor } from '../lib/access/deps.mts';

/** Premium guide content for owners only (src/lib/access/server.ts). */
export default async (req: Request, context: Context) => handleGuideContent(req, context.params.id ?? '', await depsFor(req));

export const config: Config = {
  path: '/api/guides/:id/content',
  method: 'GET',
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
