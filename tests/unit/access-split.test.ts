import { describe, expect, it } from 'vitest';
import realGame from '../../content/games/gta-vi/game.json';
import realEntries from '../../content/games/gta-vi/entries.json';
import realPins from '../../content/games/gta-vi/map/pins.json';
import { guideAccess, premiumPayload, publicView, toPublic, type LinkPin } from '../../src/lib/content/access';
import { Entry, Game } from '../../src/lib/content/schema';
import { z } from 'zod';

const game = Game.parse(realGame);
const entries = z.array(Entry).parse(realEntries).filter((e) => e.status === 'published');
const pins = (realPins as { pins: LinkPin[] }).pins;

describe('free preview vs premium (founder, 29 Nov 2026)', () => {
  it('a build without the paywall shows every entry in full, exactly as before', () => {
    const view = publicView(entries, guideAccess(game, false));
    expect(view).toEqual(entries.map(toPublic));
    expect(view.some((e) => e.locked)).toBe(false);
  });

  it('with the paywall, free sections stay full and paid sections keep only titles and labels', () => {
    const view = publicView(entries, guideAccess(game, true));
    expect(view).toHaveLength(entries.length);
    for (const e of view) {
      if (game.access.freeSections.includes(e.category)) { expect(e.locked).toBeUndefined(); expect(e.summary.length).toBeGreaterThan(0); continue; }
      expect(e.locked).toBe(true);
      expect(e.title.length).toBeGreaterThan(0);
      expect([e.summary, e.steps.length, e.facts.length, e.sources.length, e.mapPinIds.length, e.objectiveIds.length, e.hasDetails])
        .toEqual(['', 0, 0, 0, 0, 0, false]);
      // Play-session fields (card keys, controls, "What should I do next?", stat boosts) are paid text too.
      for (const k of ['where', 'needs', 'reward', 'play', 'controls', 'statBoosts', 'timing', 'platformIds'] as const) expect(e[k]).toBeUndefined();
    }
  });

  it('preview + premium together hold every published entry exactly once, with nothing paid left in the preview', () => {
    const view = publicView(entries, guideAccess(game, true));
    const prem = premiumPayload(game, entries, pins);
    const free = view.filter((e) => !e.locked).map((e) => e.id);
    const paid = prem.entries.map((e) => e.id);
    expect(new Set([...free, ...paid]).size).toBe(entries.length);
    expect(free.filter((id) => paid.includes(id))).toEqual([]);
    // The premium copy is the full public entry, so owners see what everyone saw before the paywall.
    const byId = new Map(entries.map((e) => [e.id, toPublic(e)]));
    for (const e of prem.entries) expect(e).toEqual(byId.get(e.id));
    // Spoiler details for paid entries travel only in the premium payload.
    for (const id of Object.keys(prem.details)) expect(paid).toContain(id);
    expect(prem.askDocs.map((d) => d.id).sort()).toEqual([...paid].sort());
  });

  it('no paid summary, step or fact text appears anywhere in the preview', () => {
    const preview = JSON.stringify(publicView(entries, guideAccess(game, true)));
    const prem = premiumPayload(game, entries, pins);
    for (const e of prem.entries.slice(0, 80)) {
      expect(preview).not.toContain(e.summary);
      for (const s of e.steps) if (s.length > 25) expect(preview).not.toContain(s);
    }
  });
});
