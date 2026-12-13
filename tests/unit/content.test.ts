import { describe, expect, it } from 'vitest';
import realGame from '../../content/games/gta-vi/game.json';
import realObjectives from '../../content/games/gta-vi/objectives.json';
import fxGame from '../../content/fixtures/games/gta-vi/game.json';
import fxObjectives from '../../content/fixtures/games/gta-vi/objectives.json';
import fxEntries from '../../content/fixtures/games/gta-vi/entries.json';
import fxVideos from '../../content/fixtures/games/gta-vi/videos.json';
import realEntries from '../../content/games/gta-vi/entries.json';
import realVideos from '../../content/games/gta-vi/videos.json';
import realMap from '../../content/games/gta-vi/map/pins.json';
import platforms from '../../content/platforms.json';
import { validateGameBundle, isPublishable } from '../../src/lib/content/validate';
import type { Platform } from '../../src/lib/content/schema';

const P = platforms as Platform[];
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

describe('content', () => {
  it('real GTA VI content is valid and every platform claim has an official source', () => {
    const b = validateGameBundle(realGame, realObjectives, P, realEntries, realVideos);
    for (const p of b.game.platforms) {
      expect(p.verificationStatus).toBe('official_confirmed');
      expect(b.game.sources.filter((s) => p.sourceIds.includes(s.id)).every((s) => s.official)).toBe(true);
    }
  });
  it('real content contains no fixture data', () => {
    const text = JSON.stringify([realGame, realObjectives, realEntries, realVideos]);
    expect(text).not.toMatch(/fixture|example\.com/i);
  });
  it('fixtures are valid too', () => {
    expect(validateGameBundle(fxGame, fxObjectives, P).objectives.length).toBeGreaterThan(0);
  });
  it('drafts and unverified entries are not publishable', () => {
    const b = validateGameBundle(fxGame, fxObjectives, P);
    expect(b.objectives.filter((o) => o.publicationStatus === 'draft').every((o) => !isPublishable(o))).toBe(true);
  });
  it.each([
    ['duplicate id', (os: any[]) => os.push(clone(os[0]))],
    ['unknown platform', (os: any[]) => (os[0].platformIds = ['switch-2'])],
    ['unknown source', (os: any[]) => (os[0].sourceIds = ['nope'])],
    ['unknown category', (os: any[]) => (os[0].category = 'nope')],
    ['wrong game prefix', (os: any[]) => (os[0].id = 'gta-v:fixture:1')],
    ['spoiler without protected text', (os: any[]) => { os[0].spoilerLevel = 'major'; os[0].protected = null; }],
    ['protected title leaked into safe title', (os: any[]) => { os[4].safeTitle = os[4].protected.title; }],
    ['approved without a date', (os: any[]) => (os[0].checkedAt = null)],
  ])('rejects: %s', (_name, mutate) => {
    const os = clone(fxObjectives) as any[];
    mutate(os);
    expect(() => validateGameBundle(fxGame, os, P)).toThrow();
  });
});

describe('entries', () => {
  it('fixture entries and videos are valid', () => {
    expect(validateGameBundle(fxGame, fxObjectives, P, fxEntries, fxVideos).entries.length).toBe(9);
  });
  it('every real entry cites a source with a check date, and only confirmed entries are published', () => {
    const b = validateGameBundle(realGame, realObjectives, P, realEntries, realVideos);
    expect(b.entries.length).toBeGreaterThan(0);
    for (const e of b.entries) {
      expect(e.sources.length).toBeGreaterThan(0);
      for (const s of e.sources) expect(s.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      if (e.status === 'published') expect(e.verification).not.toBe('rumor');
    }
  });
  it.each([
    ['unknown section', (es: any[]) => (es[0].category = 'nope')],
    ['id not matching slug', (es: any[]) => (es[0].id = 'gta-vi:entry:other')],
    ['duplicate id', (es: any[]) => es.push(clone(es[0]))],
    ['unknown video', (es: any[]) => (es[0].videoIds = ['nope'])],
    ['spoiler entry without details', (es: any[]) => { es[0].spoilerLevel = 'minor'; }],
    ['details on a spoiler-free entry', (es: any[]) => { es[0].details = { summary: 'x', steps: [] }; }],
    ['spoiler details repeated in the summary', (es: any[]) => { es[4].summary = es[4].details.summary; }],
    ['no sources', (es: any[]) => (es[0].sources = [])],
    ['source without check date', (es: any[]) => { delete es[0].sources[0].checkedAt; }],
    ['rumor calling itself confirmed', (es: any[]) => { es[2].summary = 'This is confirmed.'; }],
    ['bad verification value', (es: any[]) => (es[0].verification = 'probably')],
    ['fan theory calling itself confirmed', (es: any[]) => { es[0].verification = 'theory'; es[0].title = 'Confirmed: aliens'; }],
    ['limited-time without an end date', (es: any[]) => { es[0].timing = 'limited-time'; }],
    ['end date on a permanent entry', (es: any[]) => { es[0].until = '2027-01-01'; }],
    ['published online entry while the game has no online mode yet', (es: any[]) => { es[0].mode = 'online'; }],
    ['platform the game is not on', (es: any[]) => { es[0].platformIds = ['switch-2']; }],
    ['empty controls table', (es: any[]) => { es[0].controls = []; }],
    ['unknown button-press type', (es: any[]) => { es[0].controls = [{ action: 'x', ps5: 'X', xbox: 'A', press: 'mash' }]; }],
    ['play tag without a mood', (es: any[]) => { es[0].play = { time: 'quick', moods: [] }; }],
    ['spoiler details repeated on the card', (es: any[]) => { es[4].where = es[4].details.summary; }],
  ])('rejects: %s', (_n, mutate) => {
    const es = clone(fxEntries) as any[];
    mutate(es);
    expect(() => validateGameBundle(fxGame, fxObjectives, P, es, fxVideos)).toThrow();
  });
  it('accepts a limited-time entry with an end date and a console-only entry', () => {
    const es = clone(fxEntries) as any[];
    Object.assign(es[0], { timing: 'limited-time', until: '2027-01-01', platformIds: ['ps5'] });
    expect(validateGameBundle(fxGame, fxObjectives, P, es, fxVideos).entries[0]!.until).toBe('2027-01-01');
  });
  it('real game lists GTA Online as not out yet, with a dated source', () => {
    const online = validateGameBundle(realGame, realObjectives, P).game.modes?.find((m) => m.id === 'online');
    expect(online?.available).toBe(false);
    expect(online?.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(online?.sourceIds.length).toBeGreaterThan(0);
  });
  it('goal hubs: every section in the real game is in a known hub, at most once', () => {
    const g = validateGameBundle(realGame, realObjectives, P).game;
    const ids = (g.goalHubs ?? []).flatMap((h) => h.categoryIds);
    expect(g.goalHubs?.map((h) => h.label)).toEqual(['Fun tonight', 'Play the story', 'Stronger & richer', 'Go for 100%', 'Set up']);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(g.guideCategories.some((c) => c.id === id)).toBe(true);
  });
  it('goal hubs: rejects an unknown section, a section in two hubs, and a duplicate hub id', () => {
    const hub = (id: string, categoryIds: string[]) => ({ id, label: id, blurb: 'x', categoryIds });
    const [sec, sec2] = (fxGame as any).guideCategories.map((c: { id: string }) => c.id);
    for (const hubs of [[hub('a', ['no-such-section'])], [hub('a', [sec]), hub('b', [sec])], [hub('a', [sec]), hub('a', [sec2])]]) {
      expect(() => validateGameBundle({ ...clone(fxGame), goalHubs: hubs }, fxObjectives, P)).toThrow();
    }
    expect(validateGameBundle({ ...clone(fxGame), goalHubs: [hub('a', [sec])] }, fxObjectives, P).game.goalHubs).toHaveLength(1);
  });
  it('stat boosts and finale prep: real data is tagged, and bad prep is rejected', () => {
    const b = validateGameBundle(realGame, realObjectives, P, realEntries, realVideos);
    expect(b.entries.filter((e) => e.statBoosts).map((e) => e.slug).sort()).toEqual(
      ['secret-brainwashing', 'secret-final-flush', 'secret-hell-hole', 'secret-mushroom-trip', 'side-iguana-cull', 'side-mckittrick-farm', 'side-ufo-abduction']);
    expect(b.game.endingPrep?.fromChapter).toBe(5);
    const bad = clone(realGame) as any;
    bad.endingPrep.guideSlugs = ['no-such-entry'];
    expect(() => validateGameBundle(bad, realObjectives, P, realEntries, realVideos)).toThrow(/no-such-entry/);
    const dup = clone(realGame) as any;
    dup.endingPrep.items.push({ ...dup.endingPrep.items[0] });
    expect(() => validateGameBundle(dup, realObjectives, P, realEntries, realVideos)).toThrow(/duplicate item/);
    const es = clone(realEntries) as any[];
    es[0].statBoosts = ['charisma'];
    expect(() => validateGameBundle(realGame, realObjectives, P, es, realVideos)).toThrow();
  });
  it('rejects a malformed YouTube id', () => {
    const vs = clone(fxVideos) as any[];
    vs[0].youtubeId = 'https://youtu.be/x';
    expect(() => validateGameBundle(fxGame, fxObjectives, P, fxEntries, vs)).toThrow();
  });
});

describe('map snapshot and videos', () => {
  it('every real video moment points at a real entry or map pin, and nothing unreviewed is approved', () => {
    const pinIds = new Set<string>((realMap as any).pins.map((p: any) => p.id as string));
    const b = validateGameBundle(realGame, realObjectives, P, realEntries, realVideos, pinIds);
    for (const v of b.videos) if (v.status === 'approved') expect(v.moments.every((m) => m.verified)).toBe(true);
    expect(pinIds.has('gta-vi:map:collectible-card-086')).toBe(true);
  });
  it('snapshot records its source, revision and license; ids are unique and namespaced', () => {
    const m = realMap as any;
    expect(m.provenance.license).toBe('CC BY 4.0');
    expect(m.provenance.revision).toMatch(/^[0-9a-f]{40}$/);
    const ids = m.pins.map((p: any) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id: string) => id.startsWith('gta-vi:map:'))).toBe(true);
    expect(m.pins.every((p: any) => p.x >= 0 && p.x <= 1024 && p.y >= 0 && p.y <= 1024)).toBe(true);
  });
});
