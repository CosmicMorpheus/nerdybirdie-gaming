# Commercial foundation: Milestone 1 report (per-guide purchases)

29 November 2026. Response to the "Master Development README — Commercial Platform Foundation" brief (updated copy, founder, 29 Nov).
**Founder decision (29 Nov 2026): each premium guide is sold as a one-time $1.99 purchase; GTA VI is the first.** This replaces decision A
(free guides + optional Android Pro). `docs/COMMERCIAL_PLATFORM_AUDIT.md` (27 Nov) is still correct where this report points to it.

Milestone 1 only: nothing commercial has been built or switched on, production was not touched, nothing was bought or deployed.

How this was checked: read the code on `claude/youthful-mendel-oohews` @ 7fb2abe (the deployed code plus one docs commit), the Netlify
project through Netlify's read-only tools, and Google's current Play requirements by web search (29 Nov). Not done: builds, tests, opening the
live pages (site password), re-checking prices.

---

## 1. Current architecture

| Part | Today |
|---|---|
| Site | Astro 7 static site, TypeScript, Preact islands. 28 pages. |
| Hosting | Netlify project `nerdybirdiegameguides` (team Pro plan), https://gameguides-nerdy-birdie.live. Deployed by upload from this repo; no Git link, no staging project. |
| Access control | Netlify's site-wide visitor password (temporary). Not in the code. |
| Content | JSON in `content/games/gta-vi/`: 230 guide entries (414 KB), achievements/trophies (98 KB), map pins (1.4 MB, CC BY 4.0 community data) and outlines (366 KB). Zod-validated at build; stable ids. |
| Server code | 6 Netlify Functions: daily creator feed (`nb-daily`, `nb-feed`, on); ASK server, guide-updates queue and source checks (built, **off**). Netlify Blobs storage. |
| Progress | Browser storage (schema v2), backup file, transfer link. Supabase account sync built and tested, **off**. |
| Ownership | Store-agnostic purchase/ownership core (`src/lib/entitlements/`), unit tested, **off**. Supports `guide:<id>` grants already. |
| Tests | Zod content checks, `astro check`, Vitest, feed tests, Playwright + axe e2e including phone widths. |

## 2. What can be reused

Unchanged from the 27 Nov audit §2, plus:

- **Ownership core:** `recordPurchase`, `applyStoreEvent` (refund/revoke), `grantManually`, `statusFor` and the Google Play state mapping all
  work per guide today. Switching from `pro` to `guide:gta-vi` is a product-table change, not a rewrite.
- **Database migration** `20261127000000_entitlements.sql` (purchases with a unique token, manual grants that need a reason, audit log,
  customers can only read their own rows). Never applied, so it can be revised freely.
- **Access field** in `game.json` (`access: { tier, grant }`) is already in the schema. The build currently rejects `premium`; that guard
  becomes "premium needs a preview definition and a product".
- **Public/protected split** (spoiler text served separately) is the pattern the paywall extends.

## 3. Security findings

The site holds no customer data today. These matter once the guide is paid:

| # | Finding | Fix |
|---|---|---|
| S1 | **Full guide text is built into every guide page.** The entries are passed to the `EntryBrowser` island as props, which Astro writes into the HTML. | Guide pages carry only the free preview. Full entries load from a server function after the ownership check. |
| S2 | **All content is in public static files:** `/data/gta-vi/entries.json`, `protected.json`, `map.json`, `map-checklist.json`, `robbery-spots.json`, `exploration-spots.json`, `ask-index.json`, `/data/search.json`. | Split each into a public preview file and a premium file. Premium files are bundled into the content function, never written to `dist/`. |
| S3 | **ASK's browser index contains the whole guide** (`ask-index.json`). | Public index covers preview content only; owners fetch the premium index from the content function. Brief §14. |
| S4 | **Shared visitor password** is site-wide and passable. | Replaced by sign-in + server-checked ownership at launch. Kept until then. |
| S5 | **Admin functions use one shared bearer token** (`GUIDE_ADMIN_TOKEN`). Fine while off. | Supabase admin role checked server-side; every action written to `audit_log`. |
| S6 | **Production is the only environment.** | Separate staging Netlify project + Supabase staging project before any account or purchase code runs. |
| S7 | No error monitoring or spending alerts. | Free-tier error monitoring, Netlify and Supabase usage alerts. |

Good already: strict CSP, no third-party scripts, no service worker (so no accidental caching of premium content), secrets only in
Netlify env vars, Netlify's secret scan clean on the last deploy (257 files).

## 4. Missing infrastructure

Staging environment; live Supabase project; content function with ownership check; build split (preview vs premium); test purchase provider
(staging only); Google Play verification + Real-time Developer Notifications endpoint + daily reconciliation; My Library; account deletion
(in app and on a public page); admin roles and dashboard; privacy-friendly analytics; Terms, refund, support and account-deletion pages;
business email sending; error monitoring; documented backup restore. Android app (Milestone 6).

## 5. Recommended technology

Unchanged from the 27 Nov audit §5: **keep Astro + Netlify, add Supabase (auth + Postgres), Netlify Functions for anything private.**
Additions:

- **Premium content storage:** JSON bundled into the content function at deploy (`included_files`), not Blobs or a second database. Content
  stays in Git (reviewed, versioned, rollback = redeploy), no new service, and nothing premium is ever publicly addressable.
- **Analytics (brief §16):** our own small `events` table in Supabase (page-level counts, no device ids, no third-party tracker) plus revenue
  from Play Console reports. Netlify's built-in analytics only if the founder wants visitor counts (paid add-on).
- **Email:** Supabase's built-in email is rate-limited and meant for testing; production sign-in emails need a sending service on its free tier
  (e.g. Resend or Postmark). New vendor, founder approval.
- **Android billing (Milestone 6):** Capacitor has no official billing plugin. Options: a small own Kotlin plugin on Billing Library 8+, a
  community plugin, or RevenueCat (new vendor). Recommendation: own plugin (one product type, server already verifies). Decide in Milestone 6.

## 6. Proposed database (Supabase Postgres)

The brief's 15 entities, adapted. **Guide content itself stays in Git** (reviewed JSON, rollback by redeploy); the database holds people,
money and records of what was published.

| Brief entity | Where | Notes |
|---|---|---|
| Users | Supabase Auth | Email only. |
| Profiles | `profiles` (user_id, display_name, role: customer/moderator/admin, created_at) | Role is set only by the server. |
| Guides | `game.json` in Git, mirrored to `guides` (id, title, release_status, content_revision, updated_at) at deploy | Release status: coming-soon / preview / available / archived. |
| Guide Sections, Guide Items | Git (`guideCategories`, `entries.json`, `objectives.json`, map pins) | Stable ids (`gta-vi:entry:<slug>`) already. |
| Guide Products | `guide_products` (guide_id, store, store_product_id, grant_key, active) | No prices stored; Play supplies the local price. |
| Purchases | `purchases` (exists in migration) | Unique (store, token). |
| Entitlements | `grants` (exists) + view `entitlements` (owned/pending/revoked per user and guide, from purchases + grants) | What the content function checks. |
| User Progress | `progress` (exists, migration 20261124) | Per-item merge; ids survive content updates. |
| Content Sources | Git (`sources` on each entry, `docs/SOURCE_REGISTER.md`) | |
| Content Revisions | `content_revisions` (guide_id, revision, commit, published_at, notes) | Written at each deploy. Rollback = redeploy that commit. |
| Submissions, Reviews, Reports | Tables created in Milestone 8 | Not opened to the public until moderation exists (brief §13). |
| Audit Logs | `audit_log` (exists) | Admin actions, manual grants, refunds. |
| (new) Events | `events` (name, guide_id, day, count) | Aggregated analytics, no personal data. |

Row-level security on every table; customers read only their own rows; purchases, grants and roles are written only by server functions.
Backups: Supabase Pro daily backups; restore test documented and performed on staging before launch (brief §23).

## 7. Authentication

**Supabase Auth**, already integrated (27 Nov audit §7). Email magic link (passwordless) plus **Google sign-in**, which suits Android.
Covers creation, verification, recovery, persistent sessions and deletion without building a password system. Guest progress stays local
and merges into the account at sign-in (merge already built and tested). No Discord, wallet or blockchain.
In the Android app, sign-in returns through Android App Links (verified deep links) to the app.

## 8. Entitlement architecture

1. **Public build:** catalog, guide overview, section list with entry titles and counts, and the free preview (founder decision D2 below).
2. **Premium build output:** everything else, written to a folder bundled into `guide-content` and never into `dist/`.
3. **`GET /api/guides/<id>/content`**: checks the Supabase session token, then `entitlements` for `guide:<id>` = owned; returns premium JSON with
   `Cache-Control: private, no-store`. Rate-limited per account and IP; inputs Zod-validated.
4. **`GET /api/me/library`**: the signed-in customer's ownership states (Not Purchased / Purchase Pending / Owned / Refunded or Revoked).
5. **Pages:** guide pages render the preview, then fetch premium content if the customer owns the guide; otherwise show what's included and
   the purchase button (Android) or "buy in the app" (web, until a web checkout exists, decision D5).
6. **Never trusted:** client flags, localStorage, URL parameters, the app saying "I paid", passwords, Discord roles.
7. Honest limit: someone who owns the guide can still copy what they see. This protects against unpaid access, not against owners.

## 9. Google Play Billing strategy

As in the 27 Nov audit §9 (non-consumable product; server verifies package, product, state and token uniqueness with the Play Developer API;
acknowledges within Google's 3-day window or the purchase is refunded; never consumed; refunds/revocations via Real-time Developer
Notifications + daily reconciliation; test provider on staging only; keys only in server env vars).

Current requirements (Google's pages, searched 29 Nov 2026; re-check before submission):
- **Target API level:** new apps and updates must target **Android 16 (API 36)** since 31 Aug 2026 (extensions ended 1 Nov 2026).
  ([Play Console Help](https://support.google.com/googleplay/android-developer/answer/11926878), [Android Developers](https://developer.android.com/google/play/requirements/target-sdk))
- **Billing Library:** new apps and updates must use **version 8 or later** since 31 Aug 2026; version 9.1.0 is the latest (18 Jun 2026).
  ([release notes](https://developer.android.com/google/play/billing/release-notes), [deprecation FAQ](https://developer.android.com/google/play/billing/deprecation-faq))
- Fees unchanged from the 27 Nov audit: about 15% in the US/UK/EEA on the first $1M a year; a $1.99 sale nets about $1.69 before tax.

**Product id:** the brief proposes `gta_guide_unlock`. Ids are permanent and contain a trademark. Recommendation: `guide_unlock_001`,
mapped to `guide:gta-vi` on our server (decision D3).

## 10. Intellectual property and compliance

Selling the guide raises the stakes on the 27 Nov audit §10 items:

| Item | Free site | Paid guide |
|---|---|---|
| "GTA" in app name, icon, screenshots, product ids | Medium | **High** (Google Play IP policy; Take-Two enforces). Name the game only in descriptions. Legal check first. |
| Facts sourced from IGN (222 of 230 entries cite it) | Low (own words, cited) | **Medium-high**: a paid product built mostly from a free competitor's research. Needs more first-hand checking and original screenshots before launch. |
| Map data (Open GTA 6 Map, CC BY 4.0) | Credited | CC BY allows commercial use with credit, but forbids extra terms or technical measures that restrict others' licence rights. **Lawyer to confirm** putting it behind a paywall is fine, or keep the map free. |
| YouTube creator feed (YouTube API data) | Free | Keep it free and outside the paywall: YouTube's API policies restrict charging for API data. |
| Embedded videos | Click-to-play embeds | Fine; embeds stay free to view. |
| Game art, logos, screenshots | Not used | Keep it that way, including in the store listing. |
| Brand assets | Supplied by founder | Confirm NerdyBirdie LLC owns the logo artwork outright. |

Pages needed (brief §17): Privacy (update), Terms of Service, Purchase and refund information, Account deletion (reachable without the app),
Customer support, About (exists), Copyright and attribution (Credits exists), Content reporting (Corrections exists). I'll draft them for
founder and lawyer review once the founder supplies the legal company name, address and support email; nothing is presented as final.

## 11. Estimated operating costs (USD per month, estimates)

Netlify is already on a team Pro plan (existing cost, not counted). Supabase and email prices as checked 27 Nov; confirm before choosing.

| Stage | Supabase | Email | Monitoring | Other | New monthly cost |
|---|---|---|---|---|---|
| Development and testing | Free (2 projects; pauses after 1 week idle) | Free tier | Free tier | Play Console one-time $25 | ~$0 |
| 100 active customers | Pro $25 (no pausing, daily backups) | Free tier | Free tier | | ~$25 |
| 1,000 active customers | Pro $25 | ~$0–20 | Free tier | Netlify usage may rise | ~$25–60 |
| 10,000 active customers | Pro $25 + possible compute add-on ~$10–60 | ~$20 | ~$0–30 | Netlify credits for traffic | ~$60–150 |

Break-even on running costs: about 15–35 sales a month at $1.69 net. Not included: legal review, LLC/tax costs, D-U-N-S (free), AI.
Watch for: Supabase free projects pausing; Netlify credit overages (set alerts); email sender limits; AI costs if ASK goes server-side
(needs its own budget and per-customer limits, brief §14).

## 12. Implementation priorities

**Milestone 2: commercial foundation** (on staging only), in independently testable slices:

1. **Staging:** separate Netlify project and Supabase staging project (founder creates the Supabase account); apply revised migrations.
2. **Catalog + access config:** `game.json` gets `access: premium`, a preview definition and product mapping; validation updated;
   `guides` / `guide_products` tables.
3. **Build split:** preview-only pages and public data; premium bundle written outside `dist/`. Test: no premium text in `dist/` (HTML, JSON,
   search index, ASK index, metadata), extending the existing spoiler-leak tests.
4. **Content function + ownership check**, rate limits, `private, no-store`.
5. **Test purchase provider** (refuses to run on production hosts; already unit tested) and the purchase/ownership states end to end.
6. **Brief §23 tests** that don't need Android, run against staging.

Then Milestone 3 (My Library, cloud progress on, account page, account deletion), Milestone 4 (admin dashboard, analytics, legal page drafts),
Milestone 5 (pre-launch validation), Milestone 6 (Android).

## 13. Proposed repository changes (Milestone 2)

- `supabase/migrations/`: revise the unapplied entitlements migration (per-guide), add `profiles`, `guides`, `guide_products`,
  `content_revisions`, `entitlements` view.
- `src/lib/entitlements/model.ts`: products → `guide_unlock_001` grants `guide:gta-vi`; remove `pro`.
- `src/lib/content/`: schema/validation for premium + preview; split loader (`previewEntries`, `premiumEntries`).
- `src/pages/data/[game]/*`: emit preview-only data; new build step writes the premium bundle to `netlify/premium/`.
- `src/islands/EntryBrowser.tsx` (+ map/checklist islands): load premium content from the API when owned.
- `netlify/functions/guide-content.mts`, `me-library.mts`, `purchases-verify.mts` (test provider on staging only); `netlify.toml` `included_files`.
- Tests: leak tests for premium text in `dist/`, function auth tests, ownership-state tests.
- Docs: `docs/PAYMENTS.md` (how it works, runbooks), update `docs/MONETIZATION.md`.

## 14. Decisions requiring founder approval

| # | Decision | Recommendation |
|---|---|---|
| D1 | Approve this architecture and Milestone 2 slices | Yes |
| D2 | **What's free** (the preview) | Catalog, overview, every section's entry **titles** and counts, the achievement/trophy list with on-device ticking, and the "Beginner tips & basics" (15 entries) and "Settings & controls" (3) sections in full. Paid: all other entry text, spoiler details, checklists, map, cloud sync. |
| D3 | Product id and store name | `guide_unlock_001`; app "Nerdy Birdie Gaming Guides"; game named only in descriptions. Legal check before registering. |
| D4 | Map: paid or free | Keep the map **free** until a lawyer confirms CC BY data can sit behind the paywall (it's also strong marketing). |
| D5 | Website purchases | Launch with Google Play only; web visitors who bought in the app sign in to read. A web checkout (e.g. Stripe) later, separate approval. |
| D6 | Supabase account (free plan, staging) | Yes, founder creates it. Needed before slice 1. |
| D7 | Separate staging Netlify project | Yes (same team, no extra plan cost). |
| D8 | Email sending service | Decide at Milestone 3; free tier. |
| D9 | Legal review budget (name, IP, map licence, terms, refunds) | Yes, before Play registration. |
| D10 | Legal details for pages: legal company name, business address, support email | Needed for Milestone 4 drafts and the Play listing. |
| D11 | Play Console organization account (NerdyBirdie LLC, D-U-N-S) | Start now; verification can take weeks. |
