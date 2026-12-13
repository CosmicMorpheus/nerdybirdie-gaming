import { describe, expect, it } from 'vitest';
import realGame from '../../content/games/gta-vi/game.json';
import realObjectives from '../../content/games/gta-vi/objectives.json';
import realUpdates from '../../content/games/gta-vi/updates.json';
import fxGame from '../../content/fixtures/games/gta-vi/game.json';
import fxObjectives from '../../content/fixtures/games/gta-vi/objectives.json';
import platforms from '../../content/platforms.json';
import { accessProblems, validateGameBundle } from '../../src/lib/content/validate';
import { GameUpdates, type Platform } from '../../src/lib/content/schema';

const P = platforms as Platform[];
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

describe('game configuration (library architecture)', () => {
  it('GTA VI is featured and premium: Beginner tips and Settings free, map free, tracking for owners (founder, 29 Nov 2026)', () => {
    const { game } = validateGameBundle(realGame, realObjectives, P);
    expect(game.featured).toBe(true);
    expect(game.access).toEqual({ tier: 'premium', grant: 'guide:gta-vi', freeSections: ['tips', 'controls', 'settings'], map: 'free', tracking: 'owners' });
  });

  it('a game without the new fields defaults to free and not featured (older game.json files keep working)', () => {
    const { game } = validateGameBundle(fxGame, fxObjectives, P);
    expect(game.featured).toBe(false);
    expect(game.access.tier).toBe('free');
  });

  it('paid-guide settings that would sell nothing, the wrong thing, or lock the free map fail the build', () => {
    const bad = (access: unknown) => { const g = clone(realGame) as any; g.access = access; return () => validateGameBundle(g, realObjectives, P); };
    expect(bad({ tier: 'premium', grant: 'guide:other-game' })).toThrow(/needs grant "guide:gta-vi"/);
    expect(bad({ tier: 'premium' })).toThrow(/needs grant/);
    expect(bad({ tier: 'premium', grant: 'guide:gta-vi', map: 'premium' })).toThrow(/paid map is not approved/);
    expect(bad({ tier: 'premium', grant: 'guide:gta-vi', freeSections: ['not-a-section'] })).toThrow(/not a guide section/);
    expect(bad({ tier: 'free', tracking: 'owners' })).toThrow(/can't limit tracking/);
    const all = (realGame as any).guideCategories.map((c: { id: string }) => c.id);
    expect(bad({ tier: 'premium', grant: 'guide:gta-vi', freeSections: all })).toThrow(/nothing is premium/);
    // A premium guide with no active product in content/products.json can't be sold.
    const other = { ...(clone(realGame) as any), id: 'future-game', access: { tier: 'premium', grant: 'guide:future-game', freeSections: [], map: 'free', tracking: 'owners' } };
    expect(accessProblems(other).join('\n')).toMatch(/active product/);
  });

  it('rejects an unknown access tier or a malformed grant', () => {
    const g = clone(realGame) as any;
    g.access = { tier: 'subscription' };
    expect(() => validateGameBundle(g, realObjectives, P)).toThrow(/access/);
    g.access = { tier: 'free', grant: 'pro' };
    expect(() => validateGameBundle(g, realObjectives, P)).toThrow(/access/);
    g.access = { tier: 'free', grant: 'guide:gta-vi' };
    expect(() => validateGameBundle(g, realObjectives, P)).toThrow(/access/);
  });

  it('update history is valid, newest first, with no empty update', () => {
    const { updates } = GameUpdates.parse(realUpdates);
    expect(updates.length).toBeGreaterThan(0);
    for (let i = 1; i < updates.length; i++) expect(updates[i].date <= updates[i - 1].date).toBe(true);
    const bad = clone(realUpdates) as any;
    bad.updates[0].items = [];
    expect(GameUpdates.safeParse(bad).success).toBe(false);
  });
});
