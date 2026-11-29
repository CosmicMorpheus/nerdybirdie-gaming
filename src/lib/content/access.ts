/**
 * The free preview and the premium part of a guide (founder, 29 Nov 2026). Pure functions, shared by the site build
 * (which writes only the preview into pages and public data) and the guide-content server function (which returns the
 * premium part after checking ownership). Keeping one implementation means the two halves always fit together.
 */
import { entryDoc } from '../ask/docs';
import type { AskDoc } from '../ask/retrieve';
import type { Entry, Game, PublicEntry } from './schema';

export interface GuideAccess {
  /** True when the guide is premium AND this is a paywall build. False everywhere else, so non-paywall builds are unchanged. */
  locked: boolean;
  grant: string | null;
  freeSections: readonly string[];
  /** Ticking and progress tracking need the guide (paywall builds only). */
  trackingNeedsOwnership: boolean;
}

export function guideAccess(game: Pick<Game, 'access'>, paywall: boolean): GuideAccess {
  const locked = paywall && game.access.tier === 'premium';
  return {
    locked,
    grant: locked ? (game.access.grant ?? null) : null,
    freeSections: game.access.freeSections,
    trackingNeedsOwnership: locked && game.access.tracking === 'owners',
  };
}

export const isSectionLocked = (section: string, a: GuideAccess) => a.locked && !a.freeSections.includes(section);

/** Spoiler details stripped, as on the public site today. */
export function toPublic({ details, ...e }: Entry): PublicEntry {
  return { ...e, hasDetails: details !== null };
}

/**
 * What everyone sees of an entry in a paid section: the title and its labels, which the founder made free, and nothing
 * that answers the question (summary, steps, facts, sources, map pins, linked achievements, spoiler details).
 */
export function toPreview(e: PublicEntry): PublicEntry {
  return {
    id: e.id, gameId: e.gameId, slug: e.slug, category: e.category, title: e.title, chapter: e.chapter, mode: e.mode,
    spoilerLevel: e.spoilerLevel, verification: e.verification, status: e.status, ...(e.paid !== undefined ? { paid: e.paid } : {}),
    summary: '', steps: [], facts: [], sources: [], mapPinIds: [], objectiveIds: [], platformNote: null, gameVersion: null,
    hasDetails: false, locked: true,
  };
}

/** Entries as the public build shows them: full in free sections, preview in paid ones. */
export function publicView(entries: readonly Entry[], a: GuideAccess): PublicEntry[] {
  return entries.map((e) => (isSectionLocked(e.category, a) ? toPreview(toPublic(e)) : toPublic(e)));
}

export interface MapLink { href: string; label: string }
export interface LinkPin { id: string; src: string; kind: string; name: string; area: string | null; exact: boolean }

/**
 * "Show on map" links, from each entry's mapPinIds: up to 6 places get a link each (named); more get one link labelled
 * with how many places are mapped (community data can be incomplete, so never "all"). A set that is exactly every pin of
 * its categories uses the category filter (?c=); any other set uses ?show=. Only exact pins count.
 */
export function buildMapLinks(gameId: string, allPins: readonly LinkPin[], entries: readonly { id: string; mapPinIds: string[] }[]): Record<string, MapLink[]> {
  const pinsOnMap = allPins.filter((p) => p.exact);
  const base = `/games/${gameId}/map/`;
  const byId = new Map(pinsOnMap.map((p) => [p.id, p]));
  const out: Record<string, MapLink[]> = {};
  for (const e of entries) {
    const pins = e.mapPinIds.map((id) => byId.get(id)).filter((p): p is LinkPin => !!p);
    if (!pins.length) continue;
    if (pins.length <= 6) {
      out[e.id] = pins.map((p) => ({ href: `${base}?pin=${p.src}`, label: p.area && !p.name.includes(p.area) ? `${p.name} · ${p.area}` : p.name }));
      continue;
    }
    const kinds = [...new Set(pins.map((p) => p.kind))];
    const wholeKinds = pinsOnMap.filter((p) => kinds.includes(p.kind)).length === pins.length;
    out[e.id] = [{ href: wholeKinds ? `${base}?c=${kinds.join(',')}` : `${base}?show=${pins.map((p) => p.src).join(',')}`, label: `${pins.length} places on the map` }];
  }
  return out;
}

/** Everything an owner gets on top of the preview. Served only by the guide-content function, never as a static file. */
export interface PremiumPayload {
  gameId: string;
  /** Full entries for the paid sections (spoiler details still separate, below). */
  entries: PublicEntry[];
  /** Spoiler details for those entries, revealed on demand like protected.json. */
  details: Record<string, { title: string; summary: string; steps?: string[] }>;
  mapLinks: Record<string, MapLink[]>;
  /** ASK "COZMC" items for those entries, so ASK never answers from paid content for someone who doesn't own it. */
  askDocs: AskDoc[];
}

export function premiumPayload(game: Pick<Game, 'id' | 'access' | 'guideCategories'>, entries: readonly Entry[], pins: readonly LinkPin[]): PremiumPayload {
  const a = guideAccess(game, true);
  const paid = entries.filter((e) => e.status === 'published' && isSectionLocked(e.category, a));
  const full = paid.map(toPublic);
  const label = Object.fromEntries(game.guideCategories.map((c) => [c.id, c.label]));
  const details: PremiumPayload['details'] = {};
  for (const e of paid) if (e.details) details[e.id] = { title: e.title, summary: e.details.summary, steps: e.details.steps };
  return {
    gameId: game.id,
    entries: full,
    details,
    mapLinks: buildMapLinks(game.id, pins, full),
    askDocs: full.map((e) => entryDoc(e, label[e.category] ?? e.category, `/games/${game.id}`)),
  };
}
