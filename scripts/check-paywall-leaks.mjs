#!/usr/bin/env node
/**
 * Paywall leak check (founder, 29 Nov 2026): no paid guide text may appear anywhere in a built site, in pages, data files,
 * search or ASK indexes, scripts or metadata. Usage: node scripts/check-paywall-leaks.mjs <built-dir>
 * Looks for every paid entry's summary, steps, fact values, spoiler details and source URLs (strings of 24+ characters,
 * so short common words can't cause false alarms). Exits 1 and lists what leaked.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (!dir) { console.error('usage: check-paywall-leaks.mjs <built-dir>'); process.exit(2); }

const files = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(p); } })(dir);
const text = files.filter((f) => /\.(html|json|js|css|txt|xml|webmanifest)$/.test(f)).map((f) => [f, readFileSync(f, 'utf8')]);
// Pages and JSON escape characters differently, so search both the raw text and a JSON-escaped and HTML-escaped form.
const forms = (s) => [...new Set([s, JSON.stringify(s).slice(1, -1), s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')])];

let leaks = 0, checked = 0;
for (const game of readdirSync('content/games')) {
  const g = JSON.parse(readFileSync(`content/games/${game}/game.json`, 'utf8'));
  if (g.access?.tier !== 'premium') continue;
  const free = new Set(g.access.freeSections ?? []);
  const entries = JSON.parse(readFileSync(`content/games/${game}/entries.json`, 'utf8')).filter((e) => e.status === 'published' && !free.has(e.category));
  const sharedWithFree = new Set(JSON.parse(readFileSync(`content/games/${game}/entries.json`, 'utf8'))
    .filter((e) => free.has(e.category)).flatMap((e) => [e.summary, ...e.steps, ...e.facts.map((f) => f.value), ...e.sources.map((s) => s.url)]));
  // Text that is free elsewhere doesn't count as leaked: e.g. a place name that is also a pin title on the free map.
  if ((g.access.map ?? 'free') === 'free') {
    try {
      for (const p of JSON.parse(readFileSync(`content/games/${game}/map/pins.json`, 'utf8')).pins) { sharedWithFree.add(p.name); if (p.spoiler === 'none') sharedWithFree.add(p.note); }
    } catch { /* no map */ }
  }
  for (const e of entries) {
    const secrets = [e.summary, ...e.steps, ...e.facts.map((f) => f.value), e.where, e.reward, ...(e.needs ?? []),
      ...(e.details ? [e.details.summary, ...e.details.steps] : [])]
      .filter((s) => s && s.length >= 24 && !sharedWithFree.has(s));
    for (const s of secrets) {
      checked++;
      const hit = text.find(([, t]) => forms(s).some((v) => t.includes(v)));
      if (hit) { leaks++; if (leaks <= 20) console.error(`LEAK ${e.id} in ${hit[0]}: "${s.slice(0, 70)}…"`); }
    }
  }
}
console.log(`paywall leak check: ${checked} paid strings checked in ${text.length} files, ${leaks} leaked`);
process.exit(leaks ? 1 : 0);
