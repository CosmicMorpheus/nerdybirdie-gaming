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
  the guide index and every guide section. It always sits after the guide content. No pop-ups.
- **Community page (13 Dec 2026, UX review):** `/community/` explains what COZMC is, how it connects to Nerdy Birdie, who it's
  for, what a new member can do first, and that it's free. Linked from the header ("Community"), the phone menu, the footer
  ("What is COZMC?") and every COZMC strip. Facts only: no member counts, activity, events, response times or testimonials.
  Future GTA community play is described only as an idea being explored, with no servers, dates or access promised.
- **Contextual invitations (13 Dec 2026):** game page crew callout asks "Looking for people to play with?"; an opened guide
  entry offers "Found another way? Share your discovery" (next to Report a problem); search with no results and the ASK
  "COZMC" panel offer "Need a hand? Ask the community". All use the one central invite.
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
> *Optional: the guides work the same whether you join or not.*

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

## Recommended Discord onboarding changes (13 Dec 2026, not applied)

The UX review did not authorise changing the Discord server. For the founder to consider:

1. **Welcome line for guide readers.** A short message in the first channel a new member sees: "Came from Nerdy Birdie Gaming
   Guides? Say hi and tell us what you're playing." So people arriving from `/community/` know where to start.
2. **A clear "ask for help" channel** added to the Server Guide, so "Ask the community" on the site leads somewhere obvious.
   Once it exists, put its invite in `COZMC.gtaHelpChannel` (`src/config.ts`) and ASK "COZMC" uses it.
3. **A "share a discovery" channel or thread** for "Found another way? Share your discovery", so finds are easy to spot
   and credit when they become guide entries.
4. **Platform roles** (case 1 above) so "meet players on your platform" works from day one.
5. **Check the first-time path on a phone** with a new Discord account: rules, join questions and the 5-minute wait
   (Medium verification) before posting. Consider saying so on `/community/` once confirmed.
