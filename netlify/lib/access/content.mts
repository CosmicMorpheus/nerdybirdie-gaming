/**
 * Premium guide content bundled into the server functions (never into the public site). Imported as modules so esbuild
 * bundles them; validated with the same schemas as the site build, so a bad file fails loudly instead of serving nonsense.
 * Adding a premium guide: import its files below (tests/unit/access-server.test.ts fails until every premium guide is here).
 */
import { z } from 'zod';
import gtaGame from '../../../content/games/gta-vi/game.json' with { type: 'json' };
import gtaEntries from '../../../content/games/gta-vi/entries.json' with { type: 'json' };
import gtaPins from '../../../content/games/gta-vi/map/pins.json' with { type: 'json' };
import { premiumPayload, type LinkPin, type PremiumPayload } from '../../../src/lib/content/access.ts';
import { Entry, Game } from '../../../src/lib/content/schema.ts';
import { productForGuide, type Grant } from '../../../src/lib/entitlements/model.ts';
import type { GuideInfo } from '../../../src/lib/access/server.ts';

const SOURCES: Record<string, { game: unknown; entries: unknown; pins: { pins: LinkPin[] } | null }> = {
  'gta-vi': { game: gtaGame, entries: gtaEntries, pins: gtaPins as { pins: LinkPin[] } },
};

export const BUNDLED_GUIDE_IDS = Object.keys(SOURCES);

let cache: { guides: GuideInfo[]; payloads: Map<string, PremiumPayload> } | null = null;

function load() {
  if (cache) return cache;
  const guides: GuideInfo[] = [];
  const payloads = new Map<string, PremiumPayload>();
  for (const [id, src] of Object.entries(SOURCES)) {
    const game = Game.parse(src.game);
    if (game.id !== id || game.access.tier !== 'premium') continue;
    const product = productForGuide(game.id);
    if (!product) continue;
    guides.push({ id: game.id, title: game.title, grant: `guide:${game.id}` as Grant, productId: product.id, freeSections: game.access.freeSections });
    payloads.set(game.id, premiumPayload(game, z.array(Entry).parse(src.entries), src.pins?.pins ?? []));
  }
  cache = { guides, payloads };
  return cache;
}

export const premiumGuides = () => load().guides;
export const premiumFor = (id: string) => load().payloads.get(id) ?? null;
