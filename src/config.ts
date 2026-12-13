import { ACCOUNTS_ENABLED } from './lib/account/config';

/**
 * Site settings: the one file to edit for links and names.
 * Never put a link here that hasn't been checked. An empty string means "not configured" and the
 * site shows an honest unavailable state instead of a broken link.
 */
export const SITE_NAME = 'Nerdy Birdie Gaming Guides';

/** Proposed, not final (docs/DECISIONS.md). */
export const TAGLINE = 'Play Smarter. Discover More.';

export const COZMC = {
  /** Checked 2026-11-24 via Discord's invite API: server "C0ZMC", expires_at null (never expires). */
  discord: 'https://discord.gg/VBeBE7MSSq',
  /** Approved in docs/02_PRODUCT_SPEC.md. */
  site: 'https://cozmc.us/',
  /** The GTA help channel invite, once it exists. Empty = ASK "COZMC" offers the main server invite instead. */
  gtaHelpChannel: '',
} as const;

/**
 * Crew callout per game, shown in the COZMC strip at the foot of the game page, the guide index and every guide section
 * (docs/COMMUNITY_PLAN.md). Uses the central invite above. Stage "interest" = case 1: Rockstar has confirmed no
 * invite-only sessions or community servers, so the copy promises no lobby, server or spot. Move to a later stage only
 * after an official Rockstar announcement and founder approval, recorded in docs/DECISIONS.md.
 */
export interface CrewCallout { stage: 'interest'; title: string; text: string; button: string; note: string }
export const CREW_CALLOUTS: Readonly<Record<string, CrewCallout>> = {
  'gta-vi': {
    stage: 'interest',
    title: 'Find your GTA crew.',
    text: 'Join the COZMC Discord to trade tips, meet players on your platform, and hear about future crew nights.',
    button: 'Join the COZMC Discord',
    note: 'Optional: the guides work the same whether you join or not.',
  },
};

/** The future central Nerdy Birdie site. Hidden everywhere until the founder supplies it. */
export const PARENT_SITE_URL = 'https://nerdy-birdie.com/';

/** Contact for corrections. Empty until the founder supplies one; the page then points to Discord. */
export const CONTACT_EMAIL = '';

/** True on the test site build (NB_ENV=staging). */
export const STAGING: boolean = typeof __NB_STAGING__ !== 'undefined' && __NB_STAGING__;

/** Search engines may index the site only when this is set at build time (launch, after approval). Never on the test site. */
export const INDEXABLE = import.meta.env.PUBLIC_INDEXABLE === 'true' && !STAGING;

/**
 * Paid guides (founder, 29 Nov 2026). Off unless PUBLIC_PAYWALL=true at build time; set only on the test site for now.
 * Off = every guide shows in full, exactly as before. On = premium guides show the free preview, and owners load the rest
 * from the guide-content function after it checks their account. Turning it on in production needs the founder's approval.
 */
export const PAYWALL = import.meta.env.PUBLIC_PAYWALL === 'true';

/**
 * Test accounts on the test site (Milestone 2): a persona picker instead of real sign-in, until the Supabase project exists.
 * The server side refuses outright off staging (src/lib/access/test-auth.ts); this flag only shows the picker.
 */
export const TEST_ACCOUNTS = STAGING && import.meta.env.PUBLIC_TEST_ACCOUNTS === 'true' && !ACCOUNTS_ENABLED;

/**
 * Simulated purchase buttons (test site only): with the test personas, or with real test accounts once Supabase is on
 * (PUBLIC_TEST_STORE=true). The server refuses them on production hosts either way.
 */
export const TEST_PURCHASES = STAGING && (TEST_ACCOUNTS || import.meta.env.PUBLIC_TEST_STORE === 'true');

/** "Continue with Google" on the sign-in form. Off until the Google provider is configured in Supabase (PUBLIC_GOOGLE_SIGNIN=true). */
export const GOOGLE_SIGNIN = ACCOUNTS_ENABLED && import.meta.env.PUBLIC_GOOGLE_SIGNIN === 'true';

/** Google Play listing for the Android app. Empty until the app is published; the button stays hidden until then. */
export const ANDROID_APP_URL = '';

/** Customer support. Empty until the founder supplies a support email; pages then point to Discord and Corrections. */
export const SUPPORT_EMAIL = '';

/**
 * Brand images. Masters supplied by the founder live in assets/brand/supplied-<date>/ (never edited); these are web-sized
 * copies. Nerdy Birdie logo updated 2026-11-29 (assets/brand/supplied-2026-11-29/nerdy-birdie-logo.png; animated card-galaxy
 * version: nerdy-birdie-card-galaxy.gif). Earlier masters stay in their dated folders.
 * To swap one, replace the file at the same path or point the setting at a new file.
 */
export const BRAND = {
  /** Header mark (40px): the bird from the logo, cropped above the wordmark so it stays legible this small. */
  mark: { src: '/brand/nerdy-birdie-mark-96.webp', src2x: '/brand/nerdy-birdie-mark-192.webp' },
  /** Full Nerdy Birdie logo with wordmark: footer (96px). */
  logo: { src: '/brand/nerdy-birdie-logo-192.webp', src2x: '/brand/nerdy-birdie-logo-384.webp' },
  /** Large full logo for the About page. */
  fullLogo: '/brand/nerdy-birdie-logo-512.webp',
  fullLogo2x: '/brand/nerdy-birdie-logo-1024.webp',
  /** Animated logo (only the galaxy on the bird's card moves), for places the logo is shown large: footer (96px) and About (200px).
   * Served only to viewers who haven't asked for reduced motion; everyone else gets the still logo above. */
  animatedLogo: { small: '/brand/nerdy-birdie-logo-animated-192.webp', large: '/brand/nerdy-birdie-logo-animated-400.webp' },
  /** COZMC wordmark (912×241 master), shown 28–36px tall. */
  cozmcWordmark: { src: '/brand/cozmc/cozmc-wordmark-36.webp', src2x: '/brand/cozmc/cozmc-wordmark-72.webp', ratio: 912 / 241 },
  /** COZMC mascots (128px masters), shown at 64px. */
  cozmcMascotWave: '/brand/cozmc/cozmc-mascot-wave.webp',
  cozmcMascotFist: '/brand/cozmc/cozmc-mascot-fist.webp',
  /** "Brick by Brick, WE Build." banner: still image (transparent) and the animated version as a short looping video
   * on the footer colour (master: assets/brand/supplied-2026-11-25/brick-by-brick-animated.gif). */
  brickByBrick: { src: '/brand/brick-by-brick.webp', small: '/brand/brick-by-brick-680.webp', width: 1274, height: 149, video: '/brand/brick-by-brick.mp4', videoWidth: 960, videoHeight: 106 },
} as const;

/** Videos still in the review queue are shown (clearly labelled) on preview builds only, never once the site is indexable. */
export const SHOW_UNREVIEWED_MEDIA = !INDEXABLE;

/** Hosts allowed to embed Twitch players (Twitch requires every host to be listed). Add the production domain at launch. */
export const TWITCH_PARENTS = ['localhost', 'gameguides-nerdy-birdie.live', 'www.gameguides-nerdy-birdie.live', 'nerdybirdiegameguides.netlify.app'] as const;

/**
 * ASK "COZMC" server features (question queue, live AI research, approved overrides). OFF by default: ASK then runs
 * entirely in the player's browser, searches the published guide, and sends nothing anywhere (founder decision, option A).
 * Turning it on also needs ASK_SERVER_ENABLED=on in Netlify, a privacy page update and founder approval.
 */
export const ASK_SERVER = import.meta.env.PUBLIC_ASK_SERVER === 'true';

/**
 * Daily guide updates (What's New creator feed, docs/DAILY_FEED.md). The panel only reads the nb-feed function; the
 * daily check itself is switched by Netlify env vars on the staging project. On by default for the private preview,
 * OFF for an indexable (public) build unless PUBLIC_DISCOVERY_FEED=true. PUBLIC_DISCOVERY_FEED=false hides it anywhere.
 */
const FEED_FLAG = import.meta.env.PUBLIC_DISCOVERY_FEED;
export const DISCOVERY_FEED = FEED_FLAG === 'true' || (FEED_FLAG !== 'false' && !INDEXABLE);
/** Guide sections that show their discoveries: every section the daily check can sort videos into (founder, 24 Nov). */
export const DISCOVERY_SECTIONS: readonly string[] = ['walkthrough', 'robberies', 'exploration', 'side-missions', 'money', 'vehicles', 'weapons', 'collectibles', 'secrets', 'settings', 'tips'];
