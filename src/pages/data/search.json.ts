import type { APIRoute } from 'astro';
import { games, getPlatform, publicEntries, publicObjectives } from '../../lib/content/load';
import type { SearchDoc } from '../../lib/search';

/** Search index built from spoiler-safe fields only. In a paywall build, paid entries contribute only their free title. */
export const GET: APIRoute = () => {
  const docs: SearchDoc[] = [];
  for (const g of games) {
    docs.push({ id: g.id, title: g.title, text: g.summary, url: `/games/${g.id}/`, kind: 'Game', game: g.shortTitle });
    docs.push({ id: `${g.id}:tracker`, title: `${g.shortTitle} achievements & trophies tracker`, text: 'Track achievements and trophies, spoiler-free', url: `/games/${g.id}/achievements/`, kind: 'Tracker', game: g.shortTitle });
    docs.push({ id: `${g.id}:guides`, title: `${g.shortTitle} guides (quest board)`, text: g.guideCategories.map((c) => c.label).join(', '), url: `/games/${g.id}/guides/`, kind: 'Guides', game: g.shortTitle });
    for (const c of g.guideCategories) {
      docs.push({ id: `${g.id}:section:${c.id}`, title: `${c.label} (${g.shortTitle} guide section)`, text: c.blurb, url: `/games/${g.id}/guides/${c.id}/`, kind: 'Guide section', game: g.shortTitle });
    }
    for (const e of publicEntries(g.id)) {
      // Spoiler-free fields only (never `details`): the same text the guide card shows before anything is revealed.
      const cat = g.guideCategories.find((c) => c.id === e.category)?.label ?? '';
      // Paid entries in a paywall build are previews (title only), so these are empty for them.
      const keywords = [...e.steps, ...e.facts.map((f) => `${f.label} ${f.value}`), e.where ?? '', ...(e.needs ?? []), e.reward ?? '',
        ...(e.controls ?? []).map((c) => c.action)].join(' ');
      docs.push({ id: e.id, title: e.title, text: e.locked ? `${cat} · In the full guide` : `${cat} · ${e.summary}`, keywords, url: `/games/${g.id}/guides/${e.category}/#entry-${e.slug}`, kind: cat || 'Guide', game: g.shortTitle,
        gameId: g.id, ...(e.chapter ? { chapter: e.chapter } : {}) });
    }
    for (const o of publicObjectives(g.id)) {
      const platforms = o.platformIds.map((p) => getPlatform(p).shortLabel).join(', ');
      docs.push({ id: o.id, title: o.safeTitle, text: `${o.safeSummary} · ${platforms}`, url: `/games/${g.id}/achievements/`, kind: getPlatform(o.platformIds[0]!).objectiveNoun.replace(/s$/, ''), game: g.shortTitle });
    }
  }
  docs.push({ id: 'progress', title: 'My progress', text: 'Back up and restore your saved progress', url: '/progress/', kind: 'Page' });
  return new Response(JSON.stringify(docs), { headers: { 'content-type': 'application/json' } });
};
