import type { Config } from '@netlify/functions';
import { json } from '../../src/lib/access/server.ts';
import { issueTestSession, PERSONAS } from '../../src/lib/access/test-auth.ts';
import { env, testMode } from '../lib/access/deps.mts';
import { seedTestLedger } from '../lib/access/test-ledger.mts';

/**
 * Test site only: list the test personas (GET) or sign in as one (POST { persona }), or reset the test ledger
 * (POST { reset: true }). Answers 404 everywhere test accounts aren't allowed, including production.
 */
export default async (req: Request) => {
  if (!testMode(req)) return json({ error: 'not-found' }, 404);
  if (req.method === 'GET') return json({ personas: PERSONAS.map((p) => ({ id: p.id, label: p.label, description: p.description })) });
  let body: { persona?: unknown; reset?: unknown };
  try { body = await req.json(); } catch { return json({ error: 'bad-json' }, 400); }
  if (body.reset === true) { await seedTestLedger(true); return json({ reset: true }); }
  if (body.persona === 'guest') return json({ token: null });
  const token = typeof body.persona === 'string' ? issueTestSession(env().NB_TEST_AUTH_SECRET!, body.persona) : null;
  return token ? json({ token }) : json({ error: 'unknown-persona' }, 400);
};

export const config: Config = {
  path: '/api/test/session',
  method: ['GET', 'POST'],
  rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
