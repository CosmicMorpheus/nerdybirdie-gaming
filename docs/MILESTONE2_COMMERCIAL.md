# Milestone 2: commercial foundation (test site)

**Status: approved by the founder, 30 Nov 2026, after hands-on acceptance testing (no defects).**

29 November 2026. Built on branch `claude/nifty-goldberg-mbaaze` from the founder's decisions of 29 Nov (per-guide purchases, free preview,
map free, `guide_unlock_001`, Google Play first, Discord prepared, test accounts) and the Nerdy Birdie / COZMC payment separation.
**Production was not touched.** Nothing was bought.

## What works now

| Area | State | Evidence |
|---|---|---|
| Free preview vs full guide | Paid sections ship as titles and labels only; Beginner tips & basics and Settings & controls in full; achievement list and map free | `tests/unit/access-split.test.ts`; leak check: 790 paid strings checked in 82 built files, 0 found |
| Server-checked ownership | `/api/guides/:id/content` returns the paid part only to a signed-in account that owns the guide; `private, no-store`; rate limited | `tests/unit/access-server.test.ts`, `tests/e2e/paywall.spec.ts` |
| Six test accounts | Guest, free user, owner, refunded, Discord-linked, administrator, each with exactly its permissions | Same tests (unit + browser) |
| Simulated purchases | Test store through the real ledger rules: pending and canceled don't unlock, purchase unlocks, refund locks again | Same tests |
| Unauthorised requests | Signed-out 401; not owned 403; forged, tampered, expired or wrong-secret tokens 401; `?owned=1`, `x-owned` headers and cookies ignored; non-admins can't use admin lookups | Same tests |
| Product registry | `content/products.json`: `guide_unlock_001` → GTA VI; `002`, `003` reserved (can't be sold); customer-facing names come from each guide's game.json | `tests/unit/entitlements.test.ts` |
| Ownership states | Not purchased / Purchase pending / Owned / Refunded or revoked, separate from release status; support grants shown as grants, never as purchases | Same tests + My Library |
| Customer pages | Product page (`/games/gta-vi/unlock/`), My Library (`/library/`) with connected accounts, COZMC access, restore and support; ownership notices on guide and achievement pages | Screenshots below; axe scan with no serious issues |
| Tracking for owners | Ticking, saved items and notes need the guide; the list stays visible | Browser tests |
| ASK "COZMC" | Public index has free entries only; owners' ASK adds the paid items from the server | Browser test |
| Discord | Role planner (adds/removes only guide-owner roles, never existing COZMC roles) and data table; **not connected** | Unit tests; `docs/DISCORD_INTEGRATION.md` |
| Production unchanged | With the paywall off (production), every page and data file matches the pre-milestone build after normalising JS/CSS file hashes; the JS contains the new code paths, switched off | Diff of 29 pages + data files: 0 differences |

### Screenshots (local test site, real access handlers)

`docs/qa/milestone2/`: guest preview, locked entries, owner's full guide, achievement tracking off for a free user, refunded customer's
library, Discord-linked library, product page on a phone, test-purchase panel.

## Test site on Netlify

- **Created:** project `nerdybirdie-guides-staging` (same team as the live site, id `247ee4a8-052e-4f74-99c9-399738e6779a`),
  https://nerdybirdie-guides-staging.netlify.app. **Visitor password on** for every deploy (the team-wide password did not carry over to
  the new project; anyone could otherwise pick the "owner" test account and read the paid guide).
- **Settings:** `NB_ENV=staging`, `PUBLIC_PAYWALL=true`, `PUBLIC_TEST_ACCOUNTS=true`, `NB_TEST_ACCOUNTS=on`, `NB_TEST_AUTH_SECRET` (secret,
  production context, functions scope). The secret isn't stored anywhere in the repo.
- **Deployed 30 Nov 2026** on the founder's go-ahead (deploy ids in `docs/DECISIONS.md`). Acceptance checklist:
  `docs/qa/MILESTONE2_ACCEPTANCE.md`.
- On staging the canonical address is the staging URL, nothing is indexable, and no sitemap is built (`astro.config.mjs`, `src/config.ts`).

## How to run it locally

```bash
npm run test-site:build
npm run test-site:serve   # http://localhost:4400, pick a test account on My Library
```

## Files

- New: `content/products.json`; `src/lib/content/access.ts`; `src/lib/access/{server,test-auth,client}.ts`; `src/lib/discord/roles.ts`;
  `netlify/functions/{guide-content,me-library,admin-customer,test-session,test-purchase}.mts`; `netlify/lib/access/{content,deps,test-ledger}.mts`;
  `src/islands/{useOwnership.ts,OwnershipNotice,LibraryPanel,UnlockPanel,TestAccounts}.tsx`; `src/pages/library/[...rest].astro`;
  `src/pages/games/[game]/unlock.astro`; `supabase/migrations/20261129000000_commercial_foundation.sql`; `scripts/check-paywall-leaks.mjs`;
  `scripts/test-site-server.ts`; tests `tests/unit/{access-split,access-server}.test.ts`, `tests/e2e/paywall.spec.ts`;
  docs `DISCORD_INTEGRATION.md`, `PAYMENT_PROVIDERS.md`, this file.
- Changed: content schema/validation/loader, entitlement model/ledger, `game.json` access, EntryBrowser, Tracker, AskCozmc, GameCard,
  Header, Footer, Base, About/home/games/credits/achievements/guide pages, `astro.config.mjs`, `src/config.ts`, `playwright.config.ts`,
  `package.json`, `.gitignore`, `CLAUDE.md`, the unapplied entitlements migration.

## Technical decisions

1. **Build flag, not a fork.** `PUBLIC_PAYWALL=true` (test site only) turns the paywall on; production builds keep their pages and data.
2. **Premium content lives in the server functions**, imported as modules at deploy, never written to the public site. Content stays in Git
   (reviewed, versioned; rollback = redeploy). The same pure functions build the preview and the premium part, so they always fit.
3. **Map access is a separate grant** (`map:<id>`); the map stays free and the build rejects a paid map until approved.
4. **Test accounts instead of real sign-in** until the Supabase project exists: short-lived HMAC-signed sessions, staging only (refused on
   production hosts, without the switch, or without a 32+ character secret). The ledger on the test site is Netlify Blobs; same rules as the
   Supabase ledger that replaces it.
5. **Tracking for owners is a convenience gate, not security**: ticks are saved on the device; the paid content itself is what the server protects.
6. **Prices are never in code**: the product page says Google Play shows the local price.

## Dependencies introduced

- `esbuild` 0.28.2 (dev only, pinned): bundles the local test-site server and checks function bundles; the same bundler Netlify uses for
  functions. Not shipped to visitors. No runtime dependencies were added.

## Security considerations

- Premium content: only after the ownership check; `Cache-Control: private, no-store`; `X-Robots-Tag: noindex`; in memory only in the browser.
- Rate limits on every new function (Netlify `rateLimit`, per IP and domain).
- Admin lookup: role checked on the server; every lookup written to the audit log; purchase tokens masked.
- Test features: 404 in production; the test-site password stops the public from using the test accounts.
- Known limit: an owner can copy what they're allowed to read. This protects against unpaid access, not against owners.
- ASK server features (off): since 30 Nov, `/api/guide-overrides` and `/api/ask` give paid-section content only to signed-in owners,
  fail-closed on the server (`tests/unit/ask-entitlements.test.ts`).
- This repository is public: the test-site password and every secret stay out of it (Netlify settings and chat only).

## Estimated operating costs

No new paid services. The test site runs on the existing Netlify team plan and uses its shared credits (static pages, a few small functions,
a few kilobytes in Blobs). Expected extra cost: about $0 a month at test volumes. Running-cost estimates for launch are unchanged
(`docs/COMMERCIAL_FOUNDATION_M1.md` §11).

## Outstanding

- Founder's hands-on acceptance testing (`docs/qa/MILESTONE2_ACCEPTANCE.md`).
- Supabase staging project (founder creates the account) → real sign-in, Postgres ledger, cloud progress, account deletion (Milestone 3).
- Google Play verification, acknowledgement and Real-time Developer Notifications: need the Play Console account and service account.
- Privacy policy, Terms, purchase/refund and account-deletion pages: drafts need the legal company name, address and support email.
- Commercial rights audit of map data (CC BY 4.0), guide sources and creator content before taking payments.
- Product page claims cloud-saved progress: it must exist (Milestone 3) before any real sale.
- Discord: founder's Discord app, test server, roles; then the link/sync functions.
- PWA install and offline: to evaluate separately (founder §8).

## Decisions for the founder

| # | Decision | Recommendation |
|---|---|---|
| 1 | Hands-on acceptance testing, then approve Milestone 2 (or list fixes) | Use the checklist |
| 2 | Create the Supabase account (free plan, staging) | Yes; it unblocks Milestone 3 |
| 3 | Legal details for the policy pages (company name, address, support email) | Needed for Milestone 4 drafts |
| 4 | Review the free/paid split on the test site | Confirm before Milestone 3 |
