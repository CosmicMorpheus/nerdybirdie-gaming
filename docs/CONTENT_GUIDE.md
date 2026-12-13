# Adding guide content

All guide entries live in **`content/games/<game-id>/entries.json`** (GTA VI: `content/games/gta-vi/entries.json`), one object per entry. The site rebuilds from it; no layout
changes are needed. `npm run build` refuses bad data (missing source, unknown section, spoiler text in the wrong field, and so on)
and tells you what's wrong.

## Rules

1. **Write it yourself.** Use sources for facts, not wording. Don't copy sentences or lists from IGN or anyone else.
2. **Cite it.** Every entry needs at least one source with `publisher`, `title`, `url` and `checkedAt` (the day you opened the page).
3. **Be honest about certainty.** `verification`: `confirmed` (checked against a reliable source; for secrets and button
   combinations that means two independent sources agree), `unconfirmed` (reported, not checked), `theory` (what players think
   something *means*; the thing itself may be real) or `rumor` (leaks or speculation). The build refuses a rumor or theory whose text
   calls itself confirmed. Where sources disagree on a button or number, say so in `platformNote` instead of picking one.
4. **Keep spoilers out of the open fields.** `title`, `summary`, `steps` and `facts` must be spoiler-free. Story details go in
   `details`, with `spoilerLevel` set to `minor` (shown as "Mild") or `major`. Players see them only after pressing Reveal.
5. **Never rename an `id`.** It's what saves a player's tick. Fix the text, not the id.
6. Use `"status": "draft"` to keep an entry off the site while you work on it.
7. **Say how long it lasts.** `timing`: leave it out for permanent content; `limited-time` needs an `until` date; `may-change` is for
   glitches, exploits and anything a patch could change (put the version in `gameVersion` when you know it).
8. **Match the game, platform and mode.** `mode` is `story`, `online` or `any`; a published `online` entry fails the build until
   `game.json` → `modes` lists Online as available. `platformIds` only when it applies to some consoles (e.g. `["ps5"]` for a
   DualSense feature). Never list PC controls for a game with no PC release.
9. **Safe codes are never published.** Keypad and puzzle codes go only in `details` (behind Reveal).

## Template

```json
{
  "id": "gta-vi:entry:my-new-tip",
  "gameId": "gta-vi",
  "slug": "my-new-tip",
  "category": "tips",
  "title": "Short, spoiler-free title",
  "summary": "One or two sentences in your own words.",
  "steps": ["First do this.", "Then this."],
  "facts": [{ "label": "Available from", "value": "Chapter 2" }],
  "chapter": null,
  "mode": "story",
  "spoilerLevel": "none",
  "details": null,
  "verification": "confirmed",
  "sources": [
    { "publisher": "IGN", "title": "Page title", "url": "https://www.ign.com/...", "checkedAt": "2026-11-25", "supports": "Which part this backs up" }
  ],
  "platformNote": null,
  "gameVersion": null,
  "mapPinIds": [],
  "objectiveIds": [],
  "status": "published"
}
```

Optional card fields (all spoiler-free; they show on the card before any reveal, and the build checks they don't repeat `details`):

```json
  "where": "Little Hardin Island lighthouse, NE Leonard County",
  "needs": ["After 10 PM", "Scuba gear"],
  "reward": "A unique knife",
  "timing": "may-change",
  "play": { "time": "quick", "moods": ["spooky", "explore"] },
  "platformIds": ["ps5"],
  "controls": [
    { "action": "Duck / hide in the seat", "ps5": "Circle", "xbox": "B", "press": "hold", "when": "In a vehicle",
      "classic": { "ps5": "Square", "xbox": "X" }, "note": "Cops still spot a car with heat" }
  ]
```

- `play` puts the entry into **What should I do next?** and the Activity filter. `time`: `quick` (about 15 minutes), `hour`, `long`.
  `moods`: `chill`, `chaos`, `explore`, `money`, `challenge`, `spooky`. Leave it out for reference entries.
- `controls` uses the **Default** scheme; add `classic` only where Classic differs. `press`: `tap`, `hold`, `double-tap`, `combo`, `stick`.

**Sections** (`category`): `tips`, `walkthrough`, `robberies`, `exploration`, `fun`, `secrets`, `controls`, `settings`, `money`, `vehicles`,
`weapons`, `collectibles`, `side-missions`, `videos`. They're set in `game.json` → `guideCategories`.

- **A walkthrough mission:** `"category": "walkthrough"` and `"chapter": 1`. Mission outcomes go in `details` with `spoilerLevel` `major`.
- **A permanent stat boost:** add `"statBoosts": ["health"]` (any of `health`, `stamina`, `focus`), only for stats the entry's sources say are boosted. It then appears under "Stat boosts earned" on My Progress.
- **`chapter` hides entries from players who haven't got there.** Players can tell the guide which chapter they're on ("Where are you in the story?", saved on their device). Any entry with a `chapter` higher than theirs is folded away in the guide, search and "What should I do next?" unless they choose to show it. So set `chapter` on anything that only opens up, or would spoil something, from a given chapter (side missions, secrets that need Chapter 3, and so on). Leave it `null` for things available from the start.
- **A weapon or vehicle:** use `facts` for things like type, location or cost, but only facts a source supports.
- **A map location:** put the pin id in `mapPinIds` (e.g. `"gta-vi:map:collectible-card-086"`). That turns on "Show on map".
  Pin ids come from the map snapshot (`content/games/gta-vi/map/pins.json`, field `id`).

## Adding a video (YouTube, Twitch or TikTok)

Add one record to `content/games/gta-vi/videos.json`, then one **moment** per thing it shows:

```json
{
  "id": "creator-short-name-videoid",
  "url": "https://www.youtube.com/watch?v=XXXXXXXXXXX",
  "title": "Spoiler-safe title you write",
  "creator": "Channel name",
  "channelUrl": "https://www.youtube.com/@Channel",
  "spoilerLevel": "none",
  "status": "review",
  "availability": "unknown",
  "checkedAt": null,
  "notes": "Where you found it, what still needs checking",
  "moments": [
    { "target": "gta-vi:map:collectible-card-086", "start": 49, "label": "Silver Pricilla Pace card", "verified": false }
  ]
}
```

- `url` must be one video: a YouTube watch link, a Twitch VOD (`twitch.tv/videos/…`) or clip, or a TikTok post. Channels and live streams are refused.
- `target` is a guide entry id or a map pin id. `start` is seconds into the video (49 = 0:49).
- **Approve it only after watching:** set each moment's `verified` to true, `availability` to `"available"`, `checkedAt` to today and `status` to `"approved"`.
  Until then it shows on the preview with a "Not yet checked" label and stays hidden on the live site.
- Prefer a short, focused clip over a long playthrough. Videos support the written guide; don't treat one as proof on its own.
- Videos that spoil the story get `spoilerLevel` `"minor"` or `"major"`: title and player stay hidden until the viewer chooses to see them.

## Updating the map data

```bash
npm run import:map -- --dry-run
```

```bash
npm run import:map
```

The source and pinned revision are in `content/games/gta-vi/map/source.json`. To update, change `revision` to a newer commit,
run the dry run, read the summary (added / changed / removed / duplicates / invalid), then run it for real. IDs are kept, so
players' progress survives; records removed upstream are kept as `retired`. If anything fails validation, nothing is written.
Chance spawns and pickups (`variableKinds` in source.json) are imported but not pinned until confirmed; see `/review/` on the preview.
- **An achievement or trophy:** these go in `objectives.json` and appear in the tracker, not the guide. See README → "Editing content".

## Check before publishing

```bash
npm run build
```

```bash
npm run verify
```

## Recording an update (Updates page and home "Recently updated")

Add an object at the **top** of `content/games/<id>/updates.json` (newest first; the build checks the order):

```json
{ "date": "2026-11-28", "title": "Short headline", "items": ["One spoiler-free line per change."] }
```

Only headlines appear on the home page; the full items appear on `/updates/`. Keep both spoiler-free.

## Adding another game

Nothing in the page code needs to change. Create `content/games/<new-id>/` with:

| File | Required | Notes |
|---|---|---|
| `game.json` | Yes | Copy GTA VI's and change every value. Optional `endingPrep` adds a "Ready for the finale?" checklist to My Progress, shown only once the player says they've reached `fromChapter`; every item must be supported by the entries in `guideSlugs`. Optional `goalHubs` group the guide sections on the quest board (each section in at most one hub; sections left out appear under "More guides"). Platforms must be officially confirmed, each with a source. Set `guideStatus` (`coming-soon` / `preview` / `available` / `archived`), `featured` (home page), `access` (`{ "tier": "free" }`; paid tiers fail the build until approved, see `docs/MONETIZATION.md`), optional `platformNote` |
| `entries.json` | Yes (can be `[]`) | Ids start with `<new-id>:entry:` |
| `objectives.json` | Yes (can be `[]`) | Ids start with `<new-id>:` |
| `videos.json` | Optional | |
| `updates.json` | Optional | Update history |
| `map/pins.json` | Optional | Without it the Map link is hidden for that game |
| `creators/youtube.json` | Optional | Daily creator feed |

Then add the game's card art in `src/components/GameArt.astro` (original art only; other games get a neutral cosmic card) and a row in
`docs/shared/PRODUCT_REGISTRY.md`. The library, game page, guides, tracker, search, ASK index and progress pick the game up automatically.
Map cross-checks are per game (`content/games/<id>/map/crossref-*.json`, optional). The in-guide creator panel only appears for
games with a `creators/youtube.json`.

**Before a second game goes live, still GTA VI-only:**
- The daily creator feed on the server (`netlify/lib/feed/`): creators file path, the "GTA VI" title filter, the title-to-section keyword
  map, and the storage key `gta-vi/daily-v1`. Make these per-game settings and give each game its own key (keep `gta-vi/daily-v1` so the
  saved feed isn't lost). The Updates page feed follows the primary game.
- Robbery checklist counts (e.g. "39 count toward 100%") are written in `src/pages/games/[game]/guides/[category].astro`; move them to the
  game's content if another game needs a checklist.
- ASK "COZMC" server features (off): `src/lib/ask/queue.ts`, `netlify/functions/ask.mts` and `source-check.mts` assume GTA VI.
