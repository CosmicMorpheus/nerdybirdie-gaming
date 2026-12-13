import { z } from 'zod';

/* Shared vocab, from docs/04_CONTENT_AND_MEDIA.md */
export const VerificationStatus = z.enum([
  'official_confirmed',
  'independently_verified',
  'community_reported',
  'unverified',
  'outdated_or_patched',
]);
export const PublicationStatus = z.enum(['draft', 'review', 'approved', 'retired']);
export const SpoilerLevel = z.enum(['none', 'minor', 'major']);
export type SpoilerLevel = z.infer<typeof SpoilerLevel>;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use YYYY-MM-DD');
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'lowercase-with-dashes');
const httpsUrl = z.url({ protocol: /^https$/ });

export const Platform = z.strictObject({
  id: slug,
  label: z.string().min(1),
  shortLabel: z.string().min(1),
  family: z.enum(['xbox', 'playstation', 'pc', 'nintendo', 'other']),
  achievementSystem: z.enum(['xbox-achievements', 'playstation-trophies', 'steam', 'none']),
  /** What the platform calls its objectives: "Achievements", "Trophies". */
  objectiveNoun: z.string().min(1),
});
export type Platform = z.infer<typeof Platform>;

export const Source = z.strictObject({
  id: slug,
  url: httpsUrl,
  publisher: z.string().min(1),
  title: z.string().min(1),
  checkedAt: isoDate,
  /** The exact claim this source supports. */
  supportedClaim: z.string().min(1),
  official: z.boolean(),
});
export type Source = z.infer<typeof Source>;

export const Category = z.strictObject({ id: slug, label: z.string().min(1) });

export const Game = z.strictObject({
  schemaVersion: z.literal(1),
  id: slug,
  title: z.string().min(1),
  shortTitle: z.string().min(1),
  summary: z.string().min(1),
  /** Our guide's release state on the Games page (separate from the game's own release). */
  guideStatus: z.enum(['coming-soon', 'preview', 'available', 'archived']).default('available'),
  /** Featured on the home page. If no game is featured, every guide that isn't coming soon is shown. */
  featured: z.boolean().default(false),
  /**
   * Who can use this guide (founder, 29 Nov 2026: premium guides are sold per guide). Only takes effect in a paywall build
   * (PUBLIC_PAYWALL=true, the test site for now); every other build shows the whole guide free, as before.
   * - tier `premium` needs `grant: guide:<id>` and an active product in content/products.json.
   * - freeSections: guide sections shown in full to everyone; every other section shows entry titles only.
   * - map: kept separate from the guide grant so it can stay free (founder) or change later on its own.
   * - tracking: `owners` = ticking and progress tracking need the guide; the achievement list itself stays visible.
   * The real check happens on the server (netlify/functions/guide-content.mts); nothing in the browser is access control.
   */
  access: z
    .strictObject({
      tier: z.enum(['free', 'premium']),
      grant: z.string().regex(/^guide:[a-z0-9-]+$/).optional(),
      freeSections: z.array(slug).default([]),
      map: z.enum(['free', 'premium']).default('free'),
      tracking: z.enum(['everyone', 'owners']).default('everyone'),
    })
    .default({ tier: 'free', freeSections: [], map: 'free', tracking: 'everyone' }),
  availability: z.strictObject({
    status: z.enum(['released', 'announced', 'unknown']),
    date: isoDate.nullable(),
    sourceIds: z.array(slug),
  }),
  /** Platforms in display order. The first is the tracker's default. */
  platforms: z
    .array(
      z.strictObject({
        platformId: slug,
        verificationStatus: VerificationStatus,
        checkedAt: isoDate,
        sourceIds: z.array(slug).min(1),
      }),
    )
    .min(1),
  /** Optional note under the platform list on the game page, e.g. why a platform isn't listed. Must be sourced like any fact. */
  platformNote: z.string().min(1).optional(),
  /** Achievement/trophy categories. */
  categories: z.array(Category).min(1),
  /** Guide sections, in display order (from the original brief's site structure). */
  guideCategories: z.array(Category.extend({ blurb: z.string().min(1) })).min(1),
  /**
   * Goal hubs on the guide index and game page: guide sections grouped by what the player wants to do ("Fun tonight",
   * "Play the story"…). Sections keep their own pages and URLs; a section belongs to at most one hub, and any section
   * left out shows under "More guides". `tools` adds links to the game's other tools (achievements tracker, map).
   */
  /**
   * "Ready for the finale?" on My Progress: a self-check the player ticks (saved with their progress as
   * `<game>:check:ending-<id>`). Shown only once the player says they've reached `fromChapter`, so it never spoils
   * earlier chapters. `guideSlugs` link to the entries that explain each point; every label must be supported there.
   */
  endingPrep: z
    .strictObject({
      fromChapter: z.number().int().positive(),
      title: z.string().min(1),
      intro: z.string().min(1),
      items: z.array(z.strictObject({ id: slug, label: z.string().min(1) })).min(1),
      guideSlugs: z.array(slug).min(1),
    })
    .optional(),
  goalHubs: z
    .array(z.strictObject({ id: slug, label: z.string().min(1), blurb: z.string().min(1), categoryIds: z.array(slug).min(1), tools: z.array(z.enum(['achievements', 'map'])).optional() }))
    .optional(),
  /**
   * Game modes the guide can filter by (e.g. Story Mode, GTA Online). A mode that isn't out yet is listed with
   * available: false and a sourced note, so the filter can say so honestly instead of showing an empty list.
   */
  modes: z
    .array(z.strictObject({ id: z.enum(['story', 'online']), label: z.string().min(1), available: z.boolean(), note: z.string().min(1).optional(), checkedAt: isoDate.optional(), sourceIds: z.array(slug) }))
    .optional(),
  sources: z.array(Source),
});
export type Game = z.infer<typeof Game>;

/** A game guide's public update history (content/games/<id>/updates.json), newest first. Spoiler-safe text only. */
export const GameUpdates = z.strictObject({
  schemaVersion: z.literal(1),
  updates: z.array(z.strictObject({ date: isoDate, title: z.string().min(1), items: z.array(z.string().min(1)).min(1) })),
});
export type GameUpdate = z.infer<typeof GameUpdates>['updates'][number];

export const Objective = z.strictObject({
  /** Immutable, namespaced by game: `gta-vi:xbox:...`. Never reuse or rename. */
  id: z.string().regex(/^[a-z0-9-]+:[a-z0-9:-]+$/),
  gameId: slug,
  platformIds: z.array(slug).min(1),
  kind: z.enum(['achievement', 'trophy', 'completion', 'challenge']),
  category: slug,
  /** Always safe to show, index and put in metadata. */
  safeTitle: z.string().min(1),
  safeSummary: z.string(),
  spoilerLevel: SpoilerLevel,
  /** The platform marks it hidden/secret. */
  hidden: z.boolean(),
  missable: z.union([z.boolean(), z.literal('unknown')]),
  points: z.number().int().nonnegative().nullable(),
  /** PlayStation trophy grade. */
  grade: z.enum(['platinum', 'gold', 'silver', 'bronze']).nullable().optional(),
  /** Spoiler text. Never rendered into pages; served separately and fetched on reveal. */
  protected: z.strictObject({ title: z.string().min(1), summary: z.string(), tip: z.string().min(1).optional() }).nullable(),
  /** How to unlock it, in our own words. Spoiler-free (spoiler tips go in protected.tip). */
  tip: z.string().min(1).optional(),
  /** Links to our own guides, checklists or map filters (site paths only). */
  links: z.array(z.strictObject({ label: z.string().min(1), href: z.string().regex(/^\/[A-Za-z0-9\-_/?=#&.,]*$/) })).optional(),
  sourceIds: z.array(slug),
  verificationStatus: VerificationStatus,
  publicationStatus: PublicationStatus,
  checkedAt: isoDate.nullable(),
  founderVerifiedAt: isoDate.nullable(),
  revision: z.number().int().min(1),
});
export type Objective = z.infer<typeof Objective>;

/** What the browser gets: the protected text stripped out. */
export type PublicObjective = Omit<Objective, 'protected'> & { hasProtected: boolean; draft: boolean };

/** How sure we are. Shown on every entry. Rumors are never presented as confirmed. */
export const EntryVerification = z.enum(['confirmed', 'unconfirmed', 'rumor', 'theory']);
export type EntryVerification = z.infer<typeof EntryVerification>;

/** Roughly how long something takes, for "What should I do next?". quick ≈ 15 minutes, hour ≈ an hour, long = a longer project. */
export const PlayTime = z.enum(['quick', 'hour', 'long']);
export type PlayTime = z.infer<typeof PlayTime>;
/** What kind of fun it is. Used by the activity filter and the "What should I do next?" picker. */
export const Mood = z.enum(['chill', 'chaos', 'explore', 'money', 'challenge', 'spooky']);
export type Mood = z.infer<typeof Mood>;
export const PLAY_TIME_LABEL: Record<PlayTime, string> = { quick: 'About 15 minutes', hour: 'About an hour', long: 'A longer project' };
export const MOOD_LABEL: Record<Mood, string> = {
  chill: 'Chill', chaos: 'Chaos', explore: 'Exploring', money: 'Money', challenge: 'Challenge', spooky: 'Weird & spooky',
};

/**
 * One row of a controls table. Buttons are for the Default control scheme unless `classic` is given.
 * `press` says how: tap, hold, double-tap, or a combination (e.g. hold one button then press another).
 */
export const ControlRow = z.strictObject({
  action: z.string().min(1),
  ps5: z.string().min(1),
  xbox: z.string().min(1),
  press: z.enum(['tap', 'hold', 'double-tap', 'combo', 'stick']),
  /** Where it works, e.g. "In a vehicle", "While aiming". */
  when: z.string().min(1).optional(),
  /** Classic control scheme, only where it differs from Default. */
  classic: z.strictObject({ ps5: z.string().min(1), xbox: z.string().min(1) }).optional(),
  note: z.string().min(1).optional(),
});
export type ControlRow = z.infer<typeof ControlRow>;

/** Where an entry's facts came from. One entry can cite several pages. */
export const EntrySource = z.strictObject({
  publisher: z.string().min(1),
  title: z.string().min(1),
  url: httpsUrl,
  /** The date someone last opened this page and checked the claim. */
  checkedAt: isoDate,
  /** Optional: which part of the entry this page supports. */
  supports: z.string().optional(),
});

/**
 * One guide entry: a tip, a walkthrough mission, a money method, a weapon, a vehicle, a collectible, a video...
 * Every entry is checkable. Text in title/summary/steps/facts must be spoiler-free; anything that spoils goes in `details`.
 */
export const Entry = z.strictObject({
  /** Permanent: `gta-vi:entry:<slug>`. Never rename, or players lose the tick. */
  id: z.string().regex(/^[a-z0-9-]+:entry:[a-z0-9-]+$/),
  gameId: slug,
  slug,
  /** A guide section id from game.json guideCategories. */
  category: slug,
  title: z.string().min(1),
  summary: z.string().min(1),
  /** Step-by-step instructions, in our own words. */
  steps: z.array(z.string().min(1)),
  /** Type-specific details, e.g. { label: 'Available from', value: 'Chapter 3' }. */
  facts: z.array(z.strictObject({ label: z.string().min(1), value: z.string().min(1) })),
  chapter: z.number().int().positive().nullable(),
  mode: z.enum(['story', 'online', 'any']),
  /** none / minor ("Mild") / major. Mild and Major entries need `details`. */
  spoilerLevel: SpoilerLevel,
  /** Spoiler content: never rendered into the page; loaded only when the viewer reveals it. */
  details: z.strictObject({ summary: z.string().min(1), steps: z.array(z.string().min(1)) }).nullable(),
  verification: EntryVerification,
  sources: z.array(EntrySource).min(1),
  platformNote: z.string().nullable(),
  gameVersion: z.string().nullable(),
  /** Map pins for this entry (gta-vi:map:...). Empty = no verified location yet, so "Show on map" is unavailable. */
  mapPinIds: z.array(z.string().regex(/^[a-z0-9-]+:map:[a-z0-9-]+$/)),
  /** Related achievement/trophy ids in the tracker. */
  objectiveIds: z.array(z.string()),
  /** draft = hidden from the public site. */
  status: z.enum(['draft', 'published']),
  /** Needs a purchase or subscription (e.g. GTA+, a special edition). Shown as "Paid in game". */
  paid: z.boolean().optional(),
  /** Short, spoiler-free "where to go", shown on the card. */
  where: z.string().min(1).optional(),
  /** Spoiler-free prerequisites ("Chapter 2 finished", "Scuba gear", "After midnight"), shown on the card. */
  needs: z.array(z.string().min(1)).optional(),
  /** Spoiler-free reward summary, shown on the card. Leave out if the reward itself is the surprise. */
  reward: z.string().min(1).optional(),
  /**
   * permanent (default): part of the game. limited-time: an event or offer with an end date (`until`).
   * may-change: works now but depends on the current game version (a glitch, an exploit, a known bug) and could be patched.
   */
  timing: z.enum(['permanent', 'limited-time', 'may-change']).optional(),
  until: isoDate.optional(),
  /** For "What should I do next?" and the activity filter. */
  play: z.strictObject({ time: PlayTime, moods: z.array(Mood).min(1) }).optional(),
  /** Controls table (Default scheme), for the controls section. */
  controls: z.array(ControlRow).optional(),
  /** Only some platforms (e.g. a DualSense feature). Leave out when it applies to every platform the game is on. */
  platformIds: z.array(slug).min(1).optional(),
  /** Stats this entry permanently increases, for "Stat boosts earned" on My Progress. Only what its sources say. */
  statBoosts: z.array(z.enum(['health', 'stamina', 'focus'])).min(1).optional(),
});
export type Entry = z.infer<typeof Entry>;
export const STAT_LABEL = { health: 'Health', stamina: 'Stamina', focus: 'Focus' } as const;

/**
 * A creator video (YouTube, Twitch or TikTok). One record per video, with a separate start time ("moment")
 * for each guide entry or map pin it shows. Nothing loads from the provider until the viewer presses play.
 */
export const Video = z.strictObject({
  id: slug,
  /** Canonical link to the original (a single video, clip or post; never a channel or live stream). */
  url: httpsUrl,
  /** Our spoiler-safe title. The creator's own title can be a spoiler, so it isn't shown by default. */
  title: z.string().min(1),
  creator: z.string().min(1),
  channelUrl: httpsUrl,
  spoilerLevel: SpoilerLevel,
  /** review = queued until someone opens it and checks it; approved = shown; rejected = never shown. */
  status: z.enum(['review', 'approved', 'rejected']),
  availability: z.enum(['available', 'unavailable', 'unknown']),
  /** Date someone last watched it and confirmed the moments. null until reviewed. */
  checkedAt: isoDate.nullable(),
  /** Editor notes: where the link came from, what still needs checking. Not shown publicly. */
  notes: z.string(),
  moments: z.array(z.strictObject({
    /** A guide entry id (gta-vi:entry:...) or map pin id (gta-vi:map:...). */
    target: z.string().regex(/^[a-z0-9-]+:(entry|map):[a-z0-9-]+$/),
    start: z.number().int().nonnegative().nullable(),
    label: z.string().min(1),
    /** True once someone has watched this moment and confirmed it shows the target. */
    verified: z.boolean(),
  })),
});
export type Video = z.infer<typeof Video>;

/** What the browser gets: spoiler details removed. */
/**
 * What the browser gets: spoiler details removed. `locked` entries (paid sections, paywall builds only) carry the title and
 * labels but no summary, steps, facts, sources or map pins; owners load the rest from the server.
 */
export type PublicEntry = Omit<Entry, 'details'> & { hasDetails: boolean; locked?: boolean };

/** A trusted YouTube creator the daily check follows (content/games/<game>/creators/youtube.json). */
export const Creator = z.strictObject({
  channelId: z.string().regex(/^UC[A-Za-z0-9_-]{22}$/),
  handle: z.string().regex(/^@[A-Za-z0-9._-]{3,30}$/),
  name: z.string().min(1).max(80),
  focus: z.string().min(1).max(300),
  status: z.enum(['approved', 'paused']),
  addedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export const CreatorsFile = z.strictObject({ note: z.string().optional(), creators: z.array(Creator) });
export type Creator = z.infer<typeof Creator>;
