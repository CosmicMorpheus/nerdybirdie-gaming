# Customer accounts (Milestone 3)

**Status (30 Nov 2026): groundwork built and tested against a stand-in for Supabase; switched off until the founder's Supabase
staging project exists.** Nothing here touches the live site: account pages and the account switch are built only into the test site.

## What accounts do

| Feature | How | Where |
|---|---|---|
| Sign in | Emailed one-time link (no password); "Continue with Google" once set up | My Library, account-deletion page |
| Ownership on every device | The server checks the signed-in account against the purchase ledger in Postgres | `src/lib/access/supabase.ts`, `server.ts` |
| Cloud-saved progress | Owners of a guide only (founder's paid list). The browser asks first; the **database refuses** writes from non-owners | `useProgress.ts`, `supabase/migrations/20261130000000_cloud_progress_for_owners.sql` |
| Guest progress | Stays in the browser; offered once to merge into the account after sign-in (account data wins on conflicts) | Account page (built earlier) |
| Account deletion | On the web without the app (`/account/delete/`), type DELETE, server deletes | `netlify/functions/account-delete.mts` |
| Roles | `profiles.role` (customer / moderator / admin), set only by the service role; never read from the sign-in token | Migrations |

### What deletion removes and keeps

- **Removed:** the sign-in (email), progress saved to the account, profile, linked Discord account, support grants.
- **Kept, detached:** purchase records (guide, store, date, status) with the account link set to empty and the deletion time stamped,
  for accounting, tax and fraud prevention. **The retention period must be set by the founder and lawyer** and stated in the Privacy Policy.
- **Restoring later:** a detached Google Play purchase re-verified by Google attaches to the customer's new account, so nobody pays twice
  (founder decision pending, see `docs/DECISIONS.md`).
- A sign-in token issued before deletion stays valid until it expires (Supabase can't revoke it), but it unlocks nothing: ownership is
  looked up by account, and nothing belongs to the deleted account any more. Tested.

## Founder setup: Supabase staging project

Do these in order (Supabase's menu names may differ slightly from these). Nothing here is secret except the **service role / secret key**: paste that only into Netlify, never into chat,
email or this repository (it is public).

1. **Create the project** at supabase.com (free plan; note free projects pause after a week without use). Pick a US region.
2. **Authentication → Sign In / Providers:** keep **Email** on. **Authentication → URL Configuration:** Site URL
   `https://nerdybirdie-guides-staging.netlify.app`; add redirect URLs `https://nerdybirdie-guides-staging.netlify.app/library/`,
   `…/account/` and `…/account/delete/`.
3. **Project Settings → JWT Keys:** confirm the project uses asymmetric signing keys (the default for new projects); sign-in checks then
   run without an extra network call.
4. **SQL Editor:** run the four files in `supabase/migrations/`, oldest first:
   `20261124000000_progress.sql`, `20261127000000_entitlements.sql`, `20261129000000_commercial_foundation.sql`,
   `20261130000000_cloud_progress_for_owners.sql`. (They have not been run anywhere yet; tell me about any error.)
5. **Project Settings → API Keys:** note the project URL and the **publishable** (or "anon") key. These two are public by design.
6. **Netlify → nerdybirdie-guides-staging → Environment variables:**

   | Variable | Value | Scope |
   |---|---|---|
   | `PUBLIC_SUPABASE_URL` | project URL | Builds |
   | `PUBLIC_SUPABASE_ANON_KEY` | publishable / anon key | Builds |
   | `SUPABASE_URL` | project URL | Functions |
   | `SUPABASE_SERVICE_ROLE_KEY` | **secret / service role key** (mark as secret; production context) | Functions |
   | `NB_ACCOUNTS` | `on` | Functions |
   | `PUBLIC_TEST_STORE` and `NB_TEST_STORE` | `true` and `on`, to keep simulated purchases with real accounts | Builds / Functions |

   The six test personas switch off automatically once accounts are on. Then ask me to redeploy the test site.
7. **Make yourself an administrator:** sign in once on the test site, then in Supabase **Table Editor → profiles**, set your row's
   `role` to `admin`.
8. **Before real customers** (not needed for staging): custom SMTP for sign-in emails (Supabase's built-in sender is rate-limited and meant
   for testing; a new vendor needs your approval), and optionally Google sign-in (a Google Cloud OAuth client added under Supabase →
   Providers → Google, then `PUBLIC_GOOGLE_SIGNIN=true`).

## What I verify once it's set up

Sign in by email link; a second browser resumes the same progress (owner); a free account's progress stays on the device and the database
refuses its cloud writes; user B can't read user A's progress, purchases or profile through the API; an owner on two devices keeps
ownership; simulated purchase, refund and pending on a real account; account deletion removes the account, keeps the detached purchase,
and the old session can't read paid content; an admin can look up a customer. Results go in the Milestone 3 report.

## Tested so far (no Supabase needed)

`tests/unit/access-supabase.test.ts` (fake Supabase client): sign-in check (valid, invalid, anon role, role from our table), ledger
rules on the Postgres adapter, account deletion (confirmation, own account only, purchases detached, old token unlocks nothing, later
refund still applies), restore after deletion, which sign-in a deploy uses. `tests/e2e/paywall.spec.ts`: deletion page renders and is
accessible; the endpoint refuses where accounts aren't set up. Not verified: anything against a real Supabase project, including the SQL.
