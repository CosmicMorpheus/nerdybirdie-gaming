import { describe, expect, it } from 'vitest';
import { ask } from '../../src/lib/ask/engine';
import { overridesForViewer, type Override } from '../../src/lib/ask/queue';
import { entryVisibleTo, type GuideInfo } from '../../src/lib/access/server';
import type { JsonStore } from '../../src/lib/ask/store';
import type { Entry } from '../../src/lib/content/schema';

const guides: GuideInfo[] = [{ id: 'gta-vi', title: 'Grand Theft Auto VI', grant: 'guide:gta-vi', productId: 'guide_unlock_001', freeSections: ['tips', 'settings'] }];
const entry = (slug: string, category: string, summary: string, details: Entry['details'] = null, title = `Title ${slug}`): Entry => ({
  id: `gta-vi:entry:${slug}`, gameId: 'gta-vi', slug, category, title, summary, steps: [], facts: [], chapter: null, mode: 'story',
  spoilerLevel: details ? 'minor' : 'none', details, verification: 'confirmed', sources: [{ publisher: 'Test', title: 'T', url: 'https://example.com/', checkedAt: '2026-11-29' }],
  platformNote: null, gameVersion: null, mapPinIds: [], objectiveIds: [], status: 'published',
});
const overrides: Record<string, Override> = {
  'gta-vi:entry:paid-heist': { entry: entry('paid-heist', 'robberies', 'PAID SECRET vault approach through the roof', { summary: 'PAID SPOILER', steps: [] }, 'Vault roof approach'), approvedAt: '2026-11-29', itemId: 'q1', version: 1 },
  'gta-vi:entry:free-tip': { entry: entry('free-tip', 'tips', 'Free tip about saving often'), approvedAt: '2026-11-29', itemId: 'q2', version: 1 },
};
const memoryStore = (seed: Record<string, unknown>): JsonStore => {
  const m = new Map(Object.entries(seed));
  const store: JsonStore = {
    async get<T>(k: string) { return (m.get(k) as T | undefined) ?? null; },
    async set(k, v) { m.set(k, v); },
    async delete(k) { m.delete(k); },
    async list(prefix) { return [...m.keys()].filter((k) => k.startsWith(prefix)); },
  };
  return store;
};

describe('who can read an entry in full (server side, fail-closed)', () => {
  it('free sections: everyone; paid sections: owners only; guides that are not premium: everyone', () => {
    const none = new Set<string>(), owner = new Set(['gta-vi']);
    expect(entryVisibleTo({ gameId: 'gta-vi', category: 'tips' }, guides, none)).toBe(true);
    expect(entryVisibleTo({ gameId: 'gta-vi', category: 'robberies' }, guides, none)).toBe(false);
    expect(entryVisibleTo({ gameId: 'gta-vi', category: 'robberies' }, guides, owner)).toBe(true);
    expect(entryVisibleTo({ gameId: 'some-free-game', category: 'robberies' }, guides, none)).toBe(true);
  });
});

describe('approved corrections (/api/guide-overrides)', () => {
  const nonOwner = (e: { gameId: string; category: string }) => entryVisibleTo(e, guides, new Set());
  const owner = (e: { gameId: string; category: string }) => entryVisibleTo(e, guides, new Set(['gta-vi']));

  it('a non-owner gets only corrections to free sections, in both the entry list and the spoiler details', () => {
    const list = overridesForViewer(overrides, nonOwner, false) as { id: string }[];
    expect(list.map((e) => e.id)).toEqual(['gta-vi:entry:free-tip']);
    expect(JSON.stringify(list)).not.toContain('PAID');
    expect(JSON.stringify(overridesForViewer(overrides, nonOwner, true))).not.toContain('PAID');
  });
  it('an owner gets every correction', () => {
    expect((overridesForViewer(overrides, owner, false) as unknown[]).length).toBe(2);
    expect(overridesForViewer(overrides, owner, true)).toHaveProperty(['gta-vi:entry:paid-heist']);
  });
});

describe('server ASK never answers from paid corrections for a non-owner', () => {
  const deps = (canSee?: (e: { gameId: string; category: string }) => boolean) => ({
    store: memoryStore({ 'overrides/entries': overrides }), docs: [], sectionLabels: { robberies: 'Robberies & heists', tips: 'Beginner tips & basics' },
    researcher: null, config: { limits: { questionsPerVisitorPerDay: 50, webSearchesPerDay: 0, maxWebSearchesPerQuestion: 0, answerCacheHours: 1 } },
    community: null, canSee,
  });
  it('non-owner: the paid correction is invisible; owner: it answers', async () => {
    const q = 'What is the vault roof approach?';
    const locked = await ask(q, 'safe', 'v1', deps((e) => entryVisibleTo(e, guides, new Set())));
    expect(JSON.stringify(locked)).not.toContain('PAID SECRET');
    const owned = await ask(q, 'safe', 'v2', deps((e) => entryVisibleTo(e, guides, new Set(['gta-vi']))));
    expect(JSON.stringify(owned)).toContain('PAID SECRET');
  });
});
