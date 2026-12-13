import { z } from 'zod';
import { parseVideoUrl } from '../video';
import { productForGuide } from '../entitlements/model';
import { Entry, Game, Objective, Platform, Video, type Entry as EntryT, type Objective as Obj, type Video as VideoT } from './schema';

export interface GameBundle {
  game: Game;
  objectives: Obj[];
  entries: EntryT[];
  videos: VideoT[];
}

const PUBLISHABLE = new Set(['official_confirmed', 'independently_verified']);

/** Shown on the public site: approved and adequately verified. */
export function isPublishable(o: Pick<Obj, 'publicationStatus' | 'verificationStatus'>): boolean {
  return o.publicationStatus === 'approved' && PUBLISHABLE.has(o.verificationStatus);
}

/**
 * Parse and cross-check one game's content. Throws one error listing every problem, so a bad
 * file fails the build instead of reaching the site.
 */
export function validateGameBundle(
  rawGame: unknown, rawObjectives: unknown, platforms: Platform[], rawEntries: unknown = [], rawVideos: unknown = [], mapPinIds: ReadonlySet<string> = new Set(),
): GameBundle {
  const problems: string[] = [];
  const g = Game.safeParse(rawGame);
  const os = z.array(Objective).safeParse(rawObjectives);
  const gs = z.array(Entry).safeParse(rawEntries);
  const vs = z.array(Video).safeParse(rawVideos);
  const issues = (name: string, r: { success: boolean; error?: z.ZodError }) =>
    r.success ? [] : r.error!.issues.map((i) => `${name}.${i.path.join('.')}: ${i.message}`);
  problems.push(...issues('game', g), ...issues('objectives', os), ...issues('entries', gs), ...issues('videos', vs));
  if (!g.success || !os.success || !gs.success || !vs.success) throw new Error(problems.join('\n'));

  const game = g.data;
  const objectives = os.data;
  const entries = gs.data;
  const videos = vs.data;
  problems.push(...accessProblems(game));
  const platformIds = new Set(platforms.map((p) => p.id));
  const gamePlatforms = new Set(game.platforms.map((p) => p.platformId));
  const sourceIds = new Set<string>();
  for (const s of game.sources) {
    if (sourceIds.has(s.id)) problems.push(`duplicate source id ${s.id}`);
    sourceIds.add(s.id);
  }
  const categoryIds = new Set(game.categories.map((c) => c.id));
  if (categoryIds.size !== game.categories.length) problems.push('duplicate category id');

  for (const p of game.platforms) {
    if (!platformIds.has(p.platformId)) problems.push(`game platform ${p.platformId} is not in platforms.json`);
    for (const s of p.sourceIds) if (!sourceIds.has(s)) problems.push(`platform ${p.platformId}: unknown source ${s}`);
  }
  for (const s of game.availability.sourceIds) if (!sourceIds.has(s)) problems.push(`availability: unknown source ${s}`);
  const guideIds = new Set(game.guideCategories.map((c) => c.id));
  const hubIds = new Set<string>();
  const inHub = new Map<string, string>();
  for (const h of game.goalHubs ?? []) {
    if (hubIds.has(h.id)) problems.push(`goal hub ${h.id}: duplicate id`);
    hubIds.add(h.id);
    for (const c of h.categoryIds) {
      if (!guideIds.has(c)) problems.push(`goal hub ${h.id}: unknown guide section ${c}`);
      else if (inHub.has(c)) problems.push(`goal hub ${h.id}: guide section ${c} is already in hub ${inHub.get(c)}`);
      else inHub.set(c, h.id);
    }
  }
  for (const m of game.modes ?? []) {
    for (const s of m.sourceIds) if (!sourceIds.has(s)) problems.push(`mode ${m.id}: unknown source ${s}`);
    if (!m.available && (!m.note || !m.sourceIds.length || !m.checkedAt))
      problems.push(`mode ${m.id}: an unavailable mode needs a note, a source and a checkedAt date`);
  }

  const seen = new Set<string>();
  for (const o of objectives) {
    const at = `objective ${o.id}`;
    if (seen.has(o.id)) problems.push(`${at}: duplicate id`);
    seen.add(o.id);
    if (o.gameId !== game.id) problems.push(`${at}: gameId ${o.gameId} is not ${game.id}`);
    if (!o.id.startsWith(`${game.id}:`)) problems.push(`${at}: id must start with "${game.id}:"`);
    if (!categoryIds.has(o.category)) problems.push(`${at}: unknown category ${o.category}`);
    for (const p of o.platformIds) if (!gamePlatforms.has(p)) problems.push(`${at}: platform ${p} is not supported by ${game.id}`);
    for (const s of o.sourceIds) if (!sourceIds.has(s)) problems.push(`${at}: unknown source ${s}`);
    if (o.publicationStatus === 'approved' && (o.sourceIds.length === 0 || !o.checkedAt))
      problems.push(`${at}: approved entries need at least one source and a checkedAt date`);
    if (o.spoilerLevel !== 'none' && !o.protected)
      problems.push(`${at}: spoilerLevel ${o.spoilerLevel} needs "protected" text (the safe fields must stay spoiler-free)`);
    if (o.protected) {
      const safe = `${o.safeTitle} ${o.safeSummary}`.toLowerCase();
      if (safe.includes(o.protected.title.toLowerCase()))
        problems.push(`${at}: safeTitle/safeSummary contains the protected title`);
    }
  }

  const videoIds = new Set<string>();
  for (const v of videos) {
    if (videoIds.has(v.id)) problems.push(`video ${v.id}: duplicate id`);
    videoIds.add(v.id);
    if (!parseVideoUrl(v.url)) problems.push(`video ${v.id}: url isn't a supported single video (YouTube video, Twitch VOD/clip or TikTok post)`);
    if (v.status === 'approved' && (!v.checkedAt || v.availability !== 'available')) problems.push(`video ${v.id}: approved videos need checkedAt and availability "available"`);
    if (v.status === 'approved' && v.moments.some((m) => !m.verified)) problems.push(`video ${v.id}: approve only after every moment is verified (or remove unverified moments)`);
  }
  const guideCats = new Set(game.guideCategories.map((c) => c.id));
  const slugs = new Set<string>();
  for (const e of entries) {
    const at = `entry ${e.id}`;
    if (seen.has(e.id)) problems.push(`${at}: duplicate id`);
    seen.add(e.id);
    if (e.id !== `${game.id}:entry:${e.slug}`) problems.push(`${at}: id must be "${game.id}:entry:${e.slug}"`);
    if (e.gameId !== game.id) problems.push(`${at}: gameId ${e.gameId} is not ${game.id}`);
    if (slugs.has(e.slug)) problems.push(`${at}: duplicate slug`);
    slugs.add(e.slug);
    if (!guideCats.has(e.category)) problems.push(`${at}: unknown guide section ${e.category}`);
    for (const o of e.objectiveIds) if (!objectives.some((x) => x.id === o)) problems.push(`${at}: unknown objective ${o}`);
    for (const m of e.mapPinIds) if (mapPinIds.size && !mapPinIds.has(m)) problems.push(`${at}: unknown map pin ${m}`);
    if (e.spoilerLevel !== 'none' && !e.details)
      problems.push(`${at}: spoilerLevel ${e.spoilerLevel} needs "details" (keep title/summary/steps spoiler-free)`);
    if (e.spoilerLevel === 'none' && e.details)
      problems.push(`${at}: "details" is only for spoiler content; set spoilerLevel to minor or major, or move it into steps`);
    if (e.details) {
      const safe = `${e.title} ${e.summary} ${e.steps.join(' ')}`.toLowerCase();
      if (safe.includes(e.details.summary.toLowerCase().slice(0, 40)))
        problems.push(`${at}: spoiler details are repeated in the spoiler-free fields`);
    }
    if ((e.verification === 'rumor' || e.verification === 'theory') && /\bconfirmed\b/i.test(`${e.title} ${e.summary}`))
      problems.push(`${at}: a ${e.verification} can't call itself confirmed`);
    if (e.timing === 'limited-time' && !e.until) problems.push(`${at}: limited-time entries need an "until" date`);
    if (e.until && e.timing !== 'limited-time') problems.push(`${at}: "until" is only for limited-time entries`);
    if (e.mode === 'online' && e.status === 'published' && !(game.modes ?? []).some((m) => m.id === 'online' && m.available))
      problems.push(`${at}: mode "online" isn't available for ${game.id} (game.json modes); keep it as a draft until it is`);
    for (const p of e.platformIds ?? []) if (!gamePlatforms.has(p)) problems.push(`${at}: platform ${p} is not supported by ${game.id}`);
    if (e.controls && !e.controls.length) problems.push(`${at}: "controls" is empty; leave it out instead`);
    if (e.details) {
      // The card fields are shown before any reveal, so they must not repeat spoiler text either.
      const card = `${e.where ?? ''} ${(e.needs ?? []).join(' ')} ${e.reward ?? ''} ${(e.controls ?? []).map((c) => `${c.action} ${c.when ?? ''} ${c.note ?? ''}`).join(' ')}`.toLowerCase();
      if (card.trim() && card.includes(e.details.summary.toLowerCase().slice(0, 40)))
        problems.push(`${at}: spoiler details are repeated in the card fields (where/needs/reward/controls)`);
    }
  }

  const entryIds = new Set(entries.map((e) => e.id));
  if (game.endingPrep) {
    const ids = game.endingPrep.items.map((i) => i.id);
    if (new Set(ids).size !== ids.length) problems.push('endingPrep: duplicate item id');
    // Checked only when the entries are loaded with the game (the real bundle), so a game-only check still passes.
    if (entries.length) for (const sl of game.endingPrep.guideSlugs)
      if (!entries.some((e) => e.slug === sl)) problems.push(`endingPrep: guide entry ${sl} doesn't exist`);
  }
  for (const v of videos) for (const m of v.moments) {
    const ok = m.target.includes(':entry:') ? entryIds.has(m.target) : mapPinIds.size === 0 || mapPinIds.has(m.target);
    if (!ok) problems.push(`video ${v.id}: moment target ${m.target} doesn't exist`);
  }

  if (problems.length) throw new Error(`Content problems in ${game.id}:\n` + problems.join('\n'));
  return { game, objectives, entries, videos };
}

/**
 * Paid-guide settings that would sell something we can't deliver, or lock something the founder kept free, fail the build.
 * Premium content is only ever released by the server after an ownership check; these rules keep the config honest.
 */
export function accessProblems(game: Game): string[] {
  const a = game.access;
  const out: string[] = [];
  const at = `game ${game.id}: access`;
  const sections = new Set(game.guideCategories.map((c) => c.id));
  for (const s of a.freeSections) if (!sections.has(s)) out.push(`${at}: free section "${s}" is not a guide section`);
  // Founder, 29 Nov 2026: the map stays free until its data's commercial rights are confirmed.
  if (a.map !== 'free') out.push(`${at}: a paid map is not approved (the map stays free until its data rights are confirmed)`);
  if (a.tier === 'free') {
    if (a.grant) out.push(`${at}: a free guide has no grant`);
    if (a.tracking !== 'everyone') out.push(`${at}: a free guide can't limit tracking to owners`);
    return out;
  }
  if (a.grant !== `guide:${game.id}`) out.push(`${at}: a premium guide needs grant "guide:${game.id}"`);
  const product = productForGuide(game.id);
  if (!product) out.push(`${at}: a premium guide needs an active product in content/products.json`);
  else if (!product.grants.includes(`guide:${game.id}`)) out.push(`${at}: product ${product.id} doesn't grant guide:${game.id}`);
  if (a.freeSections.length === sections.size) out.push(`${at}: every section is free, so nothing is premium`);
  return out;
}
