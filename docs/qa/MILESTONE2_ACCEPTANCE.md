# Milestone 2 acceptance checklist (test site)

For the founder's hands-on testing before approving Milestone 2. Tick each line, note anything wrong in the last column, and send the
results back (or edit this file). "Expected" is what should happen; anything else is a defect.

**Test site:** https://nerdybirdie-guides-staging.netlify.app (password shared with the founder in chat only; never write it in this public repo)
**Live site (must be unchanged):** https://gameguides-nerdy-birdie.live (its existing password)

## Before you start

- **Devices:** run every section on a **phone** (Android Chrome; iPhone Safari too if you have one) and on a **desktop/laptop** browser.
  Mark each line P (phone), D (desktop) or both.
- **Switching accounts:** open **My Library** (top menu, or the Menu button on a phone). The dashed **Test accounts** box lets you sign in
  as any of the six test accounts. The account is remembered in that browser until you switch.
- **Start clean:** on My Library press **Reset test purchases** before section C, and again whenever results get confusing.
  It puts every test account back to its starting state.
- **Expected on the test site (not defects):** the yellow "Preview · not yet launched" bar; the Test accounts box; "The Android app isn't
  available yet"; progress still saves on the device only (cloud saving comes with Supabase in Milestone 3); the Discord link is
  simulated; the guide legend's "Paid in game" tag means in-game purchases like GTA+, not our guide.

## The six test accounts

| Account | Should be able to | Should NOT be able to |
|---|---|---|
| Guest visitor | Browse everything free | Read paid entries, tick anything |
| Registered free user | Same as guest, plus test-buy the guide | Read paid entries until a purchase completes |
| GTA guide owner | Read the full guide, tick and track | Use admin lookups |
| Refunded customer | See "Refunded or revoked" | Read paid entries |
| Discord-linked customer | Full guide; sees a simulated linked Discord account and COZMC community box | Use admin lookups |
| Administrator | Full guide through a support grant ("Access granted by support") | (admin lookup is tested only by the automated tests) |

## A. Site, password and navigation

| # | Step | Expected | P | D | Notes |
|---|---|---|---|---|---|
| A1 | Open the test site in a fresh browser (or private window) | Netlify asks for a password before anything shows | ☐ | ☐ | |
| A2 | Enter the password | Home page loads; menu shows Games, Guides, Map, Achievements, My Progress, **My Library**, Updates | ☐ | ☐ | |
| A3 | Open the live site in a private window | Still asks for its own password; after entering it there is **no** My Library link and no "Full guide" tags anywhere | ☐ | ☐ | |
| A4 | Phone: open Menu, scroll every page in this checklist | Nothing scrolls sideways; buttons are easy to tap; text is readable | ☐ | — | |
| A5 | Games page | GTA VI card shows **Free preview** and a "What's in the full guide" link | ☐ | ☐ | |

## B. Free preview (signed in as **Guest visitor**, then repeat B2–B6 as **Registered free user**)

| # | Step | Expected | P | D | Notes |
|---|---|---|---|---|---|
| B1 | My Library → Guest visitor | "Sign in to see your guides"; GTA VI listed as **Not purchased** | ☐ | ☐ | |
| B2 | Guides → Walkthrough | Notice: "You're viewing the free preview…" with **What's in the full guide**; every entry shows its title, a green **Full guide** tag and "The details are in the full guide" | ☐ | ☐ | |
| B3 | Try to tick any walkthrough entry | Checkbox is greyed out and does nothing | ☐ | ☐ | |
| B4 | Guides → Beginner tips & basics, then Settings & controls | Entries in **full** (summary, More details, sources). No Full guide tags | ☐ | ☐ | |
| B5 | Robberies, Money, Collectibles sections | Titles only, like B2 | ☐ | ☐ | |
| B6 | Map | Works in full: pins, filters, place details (map is free) | ☐ | ☐ | |
| B7 | Search (magnifier) for "Gone Fishing" | Finds the mission by title; opening it shows the preview, not the steps | ☐ | ☐ | |

## C. Purchase simulation (press **Reset test purchases** first)

| # | Step | Expected | P | D | Notes |
|---|---|---|---|---|---|
| C1 | As **Guest visitor**, open the GTA VI card → What's in the full guide | Product page: what's included, what's free, "Google Play shows the price in your currency", no price written on the page; "pick a test account" hint instead of test buttons | ☐ | ☐ | |
| C2 | As **Registered free user**, product page → **Pending payment** | "Your purchase is pending with Google Play…" | ☐ | ☐ | |
| C3 | Open Walkthrough | Still locked; notice says the purchase is **pending**, "You won't be charged twice" | ☐ | ☐ | |
| C4 | My Library | GTA VI shows **Purchase pending** | ☐ | ☐ | |
| C5 | Reset test purchases; as Registered free user → product page → **Canceled** | Nothing unlocks; guide stays locked | ☐ | ☐ | |
| C6 | Product page → **Test purchase** | Message: server now says "owned"; panel shows "You own this guide" | ☐ | ☐ | |
| C7 | Open Walkthrough | No Full guide tags; every entry has its summary, steps and sources; ticking works | ☐ | ☐ | |
| C8 | My Library | GTA VI **Owned**, with **Open guide** | ☐ | ☐ | |
| C9 | Reload the page, close and reopen the browser tab | Still owned (ownership is on the server, not the page) | ☐ | ☐ | |

## D. Refunds

| # | Step | Expected | P | D | Notes |
|---|---|---|---|---|---|
| D1 | As the free user who just bought (C6), product page → **Refund** | Red notice: earlier purchase refunded or revoked | ☐ | ☐ | |
| D2 | Open Walkthrough | Locked again; red notice "refunded or revoked… Your saved progress is kept" | ☐ | ☐ | |
| D3 | My Library | **Refunded or revoked**, with "What's in the full guide" | ☐ | ☐ | |
| D4 | Switch to **Refunded customer** | Same as D2–D3 without doing anything (starts refunded) | ☐ | ☐ | |
| D5 | Any ticks made while owned (C7) | Still shown, but the boxes are greyed out | ☐ | ☐ | |

## E. Achievement tracking

| # | Step | Expected | P | D | Notes |
|---|---|---|---|---|---|
| E1 | As **Guest** or **Registered free user**: Achievements | Full list visible (Xbox and PS5 tabs); notice says checking off, favorites and notes need the full guide; checkboxes greyed; no ☆ or ✎ buttons | ☐ | ☐ | |
| E2 | Spoiler setting and "Reveal" on a hidden achievement | Still work for everyone | ☐ | ☐ | |
| E3 | As **GTA guide owner**: Achievements | No notice; tick one, star one, add a note | ☐ | ☐ | |
| E4 | Reload | The tick, star and note are still there; rank bar moved | ☐ | ☐ | |
| E5 | Switch Xbox ↔ PS5 | Each platform keeps its own ticks | ☐ | ☐ | |

## F. My Library

| # | Step | Expected | P | D | Notes |
|---|---|---|---|---|---|
| F1 | Each account in turn | Guest: sign-in prompt. Free: Not purchased. Owner: Owned + Open guide. Refunded: Refunded or revoked. Discord: Owned. Admin: Owned + **Access granted by support** | ☐ | ☐ | |
| F2 | **Discord-linked customer** | Connected accounts: "cozmc_tester · Simulated on the test site"; **COZMC community** box with Join the COZMC Discord | ☐ | ☐ | |
| F3 | Other signed-in accounts | Connected accounts: Discord not connected (optional) | ☐ | ☐ | |
| F4 | Restore purchases and support box | Explains signing in with the same account restores purchases; Contact us and COZMC Discord links work | ☐ | ☐ | |
| F5 | Join the COZMC Discord | Opens the real COZMC invite in a new tab (don't need to join) | ☐ | ☐ | |

## G. ASK "COZMC" (green button, bottom right)

| # | Step | Expected | P | D | Notes |
|---|---|---|---|---|---|
| G1 | As **Guest**, ask "How do I turn on auto-drive?" | Answers from Settings (free section) | ☐ | ☐ | |
| G2 | As **Guest**, ask "How do I do the Gone Fishing mission?" | **No** answer from the paid Gone Fishing entry. It may show an unrelated free map place ("Fishing Shacks") plus the note "We couldn't find that in the free part of the guide…" | ☐ | ☐ | |
| G3 | As **GTA guide owner** (reload the page after switching), ask the same as G2 | Answers "Our guide (confirmed): Gone Fishing…" with chapter, approach and an Open checklist link | ☐ | ☐ | |
| G4 | As **Refunded customer**, ask the same as G2 | Same as G2 (no paid answer) | ☐ | ☐ | |

## H. Unauthorised access to paid content

These try to get paid text without owning the guide. Every one should fail.

| # | Step | Expected | P | D | Notes |
|---|---|---|---|---|---|
| H1 | Open `https://nerdybirdie-guides-staging.netlify.app/api/guides/gta-vi/content` in the address bar (any account) | `{"error":"sign-in-required"}`. The address bar never sends the test sign-in, so this is right even as the owner; the site itself sends it | ☐ | ☐ | |
| H2 | Open `/data/gta-vi/entries.json` and find "Gone Fishing" (Ctrl+F) | Its `"summary"` is `""` and `"steps"` is `[]` | ☐ | ☐ | |
| H3 | Desktop: as **GTA guide owner**, open Gone Fishing and copy one sentence from its steps. Switch to **Guest**, open Walkthrough, View source (Ctrl+U) and search for that sentence | Not found | — | ☐ | |
| H4 | As **Guest**, open `/games/gta-vi/guides/walkthrough/?owned=1&paid=true` | Still locked | ☐ | ☐ | |
| H5 | Open `/api/admin/customer?user=test-owner` in the address bar | `{"error":"sign-in-required"}` | ☐ | ☐ | |
| H6 | Open `/api/test/purchase` in the address bar | An error (the endpoint only accepts signed-in purchase requests) | ☐ | ☐ | |
| H7 | Live site: open `https://gameguides-nerdy-birdie.live/api/test/session` (after its password) | Not found: test accounts don't exist on the live site | ☐ | ☐ | |

Also covered by automated tests on every build (no action needed): forged, tampered and expired sign-ins are refused; a free user faking
"owned" in the address, headers or cookies gets nothing; non-administrators can't use admin lookups; a leak check searches every built file
for 790 pieces of paid text (0 found); ASK corrections from paid sections reach owners only.

Checked by Claude on the local test site before handing over (30 Nov 2026): G1–G4 behave as described above.

## Sign-off

| Item | Result |
|---|---|
| Phone tested on (device, browser) | |
| Desktop tested on (browser) | |
| Defects found (number, where) | None reported (founder, 30 Nov 2026: "everything tested well") |
| Milestone 2 approved? | ☑ Yes (founder, 30 Nov 2026: "Approved, Milestone 2") |
| Date and initials | 30 Nov 2026: testing passed, as reported by the founder in chat |
