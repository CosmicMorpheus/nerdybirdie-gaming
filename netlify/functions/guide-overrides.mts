import type { Config } from '@netlify/functions';
import { getOverrides, overridesForViewer } from '../../src/lib/ask/queue.ts';
import { entryVisibleTo, ownedGuideIds } from '../../src/lib/access/server.ts';
import { depsFor } from '../lib/access/deps.mts';
import { json, store } from '../lib/shared.mts';

/**
 * Approved guide changes, live before the next site build.
 * GET → entries without spoiler details; GET ?protected=1 → spoiler details only (fetched on reveal).
 * Corrections to a paid guide's paid sections go only to its signed-in owners (src/lib/access/server.ts, fail-closed).
 */
/** Off unless the founder turns ASK server features on (ASK_SERVER_ENABLED=on); otherwise nothing is stored or served. */
const enabled = () => process.env.ASK_SERVER_ENABLED === 'on';

export default async (req: Request) => {
  if (!enabled()) return json({ error: 'ASK server features are switched off' }, 404);
  const deps = await depsFor(req);
  const owned = await ownedGuideIds(req, deps);
  const canSee = (e: { gameId: string; category: string }) => entryVisibleTo(e, deps.guides, owned);
  const result = overridesForViewer(await getOverrides(store()), canSee, new URL(req.url).searchParams.get('protected') === '1');
  return new Response(JSON.stringify(result), { headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store', vary: 'authorization' } });
};
export const config: Config = { path: '/api/guide-overrides' };
