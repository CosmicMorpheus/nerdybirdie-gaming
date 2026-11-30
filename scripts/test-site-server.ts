/**
 * Local copy of the test site: the paywall build plus the REAL access handlers (src/lib/access/server.ts) with the six test
 * accounts and an in-memory ledger. For demos and browser tests on a laptop, never deployed.
 * Run: npm run test-site:build && npm run test-site:serve   →  http://localhost:4400
 */
import { createServer, type IncomingMessage } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { handleAccountDelete, handleAdminCustomer, handleGuideContent, handleLibrary, handleTestPurchase, json, type ServerDeps } from '../src/lib/access/server';
import { bearer, issueTestSession, PERSONAS, personaSeedRecords, verifyTestSession } from '../src/lib/access/test-auth';
import { memoryRepo } from '../src/lib/entitlements/memory';
import { premiumFor, premiumGuides } from '../netlify/lib/access/content.mts';

const [dir = 'dist-paywall', port = '4400'] = process.argv.slice(2);
const root = resolve(dir);
const secret = randomBytes(32).toString('hex');
const types: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.txt': 'text/plain', '.xml': 'application/xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp4': 'video/mp4' };

let deps: ServerDeps;
function reset() {
  const repo = memoryRepo();
  const { purchases, grants } = personaSeedRecords(new Date().toISOString());
  repo.purchases.push(...purchases);
  for (const g of grants) void repo.saveGrant(g);
  deps = { repo, guides: premiumGuides(), premium: premiumFor, identify: async (r) => verifyTestSession(secret, bearer(r)) };
}
reset();

async function toRequest(req: IncomingMessage): Promise<Request> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  return new Request(`http://localhost:${port}${req.url}`, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method ?? 'GET') ? undefined : Buffer.concat(chunks) });
}

async function api(r: Request): Promise<Response | null> {
  const path = new URL(r.url).pathname;
  const m = /^\/api\/guides\/([a-z0-9-]+)\/content$/.exec(path);
  if (m) return handleGuideContent(r, m[1]!, deps);
  if (path === '/api/me/library') return handleLibrary(r, deps);
  if (path === '/api/admin/customer') return handleAdminCustomer(r, deps);
  if (path === '/api/test/purchase') return handleTestPurchase(r, deps);
  // Test personas have no real accounts to delete, so this answers 503 like the test site does.
  if (path === '/api/account/delete') return handleAccountDelete(r, deps);
  if (path === '/api/test/session') {
    if (r.method === 'GET') return json({ personas: PERSONAS.map((p) => ({ id: p.id, label: p.label, description: p.description })) });
    const body = await r.json().catch(() => ({})) as { persona?: string; reset?: boolean };
    if (body.reset) { reset(); return json({ reset: true }); }
    if (body.persona === 'guest') return json({ token: null });
    const token = body.persona ? issueTestSession(secret, body.persona) : null;
    return token ? json({ token }) : json({ error: 'unknown-persona' }, 400);
  }
  return path.startsWith('/api/') ? json({ error: 'not-found' }, 404) : null;
}

createServer(async (req, res) => {
  try {
    const r = await toRequest(req);
    const out = await api(r);
    if (out) { res.writeHead(out.status, Object.fromEntries(out.headers)).end(Buffer.from(await out.arrayBuffer())); return; }
    const path = normalize(decodeURIComponent(new URL(r.url).pathname));
    let file = join(root, path);
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    if ((await stat(file).catch(() => null))?.isDirectory()) file = join(file, 'index.html');
    const body = await readFile(file).catch(() => null);
    if (body) { res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body); return; }
    res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' }).end(await readFile(join(root, '404.html')).catch(() => 'Not found'));
  } catch (e) { res.writeHead(500).end(String(e)); }
}).listen(Number(port), () => console.log(`test site on http://localhost:${port} (paywall build: ${root})`));
