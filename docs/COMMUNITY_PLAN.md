# GTA VI crew plan: COZMC Discord

Founder brief and approval, 13 Dec 2026. Goal: give GTA VI guide readers a reason to join the COZMC Discord now (swap tips,
find players on their platform, raise a hand for future crew nights) without promising a private server or a guaranteed spot.
Separate from guide access, Pro and the account work (`docs/ACCOUNTS.md`, `docs/PRO_UNLOCK.md`, `docs/MONETIZATION.md`).
The guides never require Discord.

## Where it lives on the site

- **One central invite:** `COZMC.discord` in `src/config.ts`. No other invite is added.
- **Copy:** `CREW_CALLOUTS['gta-vi']` in `src/config.ts`. Upgrading to a later case is a copy edit there, plus a row in
  `docs/DECISIONS.md` naming the Rockstar source and date.
- **Placement:** the COZMC strip (`src/components/CozmcInline.astro`) at the foot of three kinds of GTA VI page: the game page,
  the guide index and every guide section. It always sits after the guide content. The header, mobile menu, footer, the home
  page's community section and ASK "COZMC" are unchanged. No pop-ups and nothing inside entries.
- **Test:** `tests/e2e/real-site.spec.ts` "@phone GTA VI crew callout" checks the exact copy, the exact invite, that it opens
  in a new tab, that it never says server, lobby, reserve or guarantee in case 1, and that the guide works without joining.

## Where a new member lands (Discord's public invite data, checked 13 Dec 2026)

- Invite `VBeBE7MSSq`: valid, never expires, server "C0ZMC" (65 members, 13 online). It opens on **#⚖️rules**.
- **Join questions (Onboarding) on, with questions; Server Guide on.** New members answer those first, on phones too.
- **Verification: Medium.** A Discord account must be over 5 minutes old to post. A first-time joiner from the guide waits.
- **Not checked:** the join screens themselves, which need a Discord login. The founder checks once on a phone with a new account.

## Case 1: nothing confirmed (live from this change)

Site copy:

> **Find your GTA crew.**
> Join the COZMC Discord to trade tips, meet players on your platform, and hear about future crew nights.
> **[Join the COZMC Discord]** · cozmc.us
> *Optional: every guide here stays free and works without joining.*

In Discord (founder):
- A join question "Which platform do you play GTA VI on?" with Xbox and PlayStation, each giving a role.
- One pinned message in a GTA channel: "React 🎮 if you'd join a future crew night. This just tells us who's interested;
  it doesn't reserve a spot."
- That GTA channel added to the Server Guide.

## Case 2: Rockstar confirms invite-only sessions

**Trigger:** an announcement from Rockstar itself (Rockstar Newswire or Rockstar Support) that GTA VI's online play supports
invite-only or friends-only sessions, saying which platforms and whether there's crossplay. Leaks, press speculation and how
GTA V Online works are not enough. Online is also marked available in `game.json`, with that source.

Site copy (draft; needs founder approval):

> **Crew nights are on.**
> GTA VI now has invite-only sessions. We plan crew nights for each platform in the COZMC Discord. RSVP there, and a host
> sends in-game invites to a private lobby.
> **[See crew nights in Discord]**
> *Places depend on lobby size. Xbox and PlayStation nights are separate unless Rockstar confirms crossplay.*

In Discord: a Discord Event per platform night ("Interested" is the RSVP) and a host with that platform's role.
Always "private lobby", never "COZMC server". Crossplay is never assumed.

## Case 3: Rockstar confirms independently hosted community servers

**Trigger:** Rockstar's official announcement plus its published hosting terms (who may host, which platforms, moderation
duties, what's allowed).

**Then:** evaluate one small pilot for Discord members: role-based entry, hosting cost and who runs it, moderation, platform
support and Rockstar's rules. The site says nothing until the founder approves the pilot. After that (draft):

> **Testing a community server.**
> We're running a small pilot with COZMC Discord members. Details are in the Discord; places are limited and not guaranteed.
> **[Pilot details in Discord]**

## Never planned

Paid access, tokens, wallet checks, Discord sign-in on the site, or a custom bot or integration.
