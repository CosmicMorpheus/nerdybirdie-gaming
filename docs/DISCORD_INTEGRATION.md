# COZMC Discord guide-owner roles

Founder decision, 29 Nov 2026 (§7). **Prepared, not connected.** No code talks to Discord, and the live COZMC server is unchanged.

## What a guide owner gets

- The option (never a requirement) to link their Discord account in My Library → Connected accounts.
- Two roles once linked: a general **Guide Owner** role and a game role (e.g. **GTA VI Guide Owner**), opening exclusive guide-owner
  support and discovery channels.
- The same benefits whatever approved payment method they used (Google Play today; others later, see `docs/PAYMENT_PROVIDERS.md`).

## Rules (enforced in `src/lib/discord/roles.ts`, unit tested)

| Rule | How |
|---|---|
| Existing COZMC members keep everything they have | The planner only ever adds or removes the roles this system manages (general + per-game). All other roles are untouched. |
| Refund or revocation removes purchase roles | Per-game role removed when that guide is no longer owned; general role removed only when no guide is owned. |
| Nothing happens until set up | With no role ids configured, the plan is empty (`configured: false`). |
| Discord never gates the guide | Ownership lives in our ledger; the guide works whether or not Discord is linked. |

## What's built

- `planDiscordRoles()`: works out which roles to add/remove for one customer.
- `discord_links` table (user, Discord id, username) in `supabase/migrations/20261129000000_commercial_foundation.sql` (not applied).
- My Library shows the link status. The test site's **Discord-linked customer** is simulated (no Discord account involved).

## To switch it on (needs founder approval and testing on a test server first)

1. **Founder:** create a Discord application owned by NerdyBirdie LLC (or the COZMC team) and a bot user. Create the roles on a
   **test server** first, with the bot's role above the guide-owner roles (Discord only lets bots manage roles below their own).
2. Store the bot token and OAuth client secret only as Netlify environment variables (functions scope), never in the repo.
3. Build: `GET /api/discord/link` (OAuth2 `identify` scope, with `state` checked against the session) and a callback that stores
   `discord_links`; a `POST /api/discord/unlink`.
4. Build the sync job: after any ownership change (purchase recorded, refund/revocation event, manual grant) and in a daily
   reconciliation, run the planner for linked customers and apply it with the bot (`PUT/DELETE /guilds/{guild}/members/{user}/roles/{role}`),
   with retries and an audit log entry per change. Members who aren't in the server are offered the invite, never added automatically.
5. Test on the test server with the test accounts, then the founder approves the live server roles and channels.

## Privacy

Store only the Discord user id and username. Linking is opt-in and can be undone; account deletion removes the link (cascade) and the
roles are removed by the next sync. The Privacy page must describe this before it goes live.
