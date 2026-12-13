import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { MOOD_LABEL, PLAY_TIME_LABEL, type ControlRow, type Game, type Mood, type PublicEntry, type SpoilerLevel } from '../lib/content/schema';
import type { PublicVideo } from '../lib/content/load';
import { contextKey, emptyContext, setBookmark, setCompleted, setPrefs, setResume } from '../lib/progress/model';
import { lastVerified } from '../lib/suggest';
import { tally } from '../lib/progress/totals';
import { searchSplit } from '../lib/search';
import { COZMC } from '../config';
import { isSpoilerMode, modeAllows, SPOILER_MODES } from '../lib/spoilers';
import { GUIDES_CONTEXT } from '../lib/progress/contexts';
import { isLaterChapter } from '../lib/story';
import StoryChapter from './StoryChapter';
import { SaveStatus } from './SaveStatus';
import { StorageNotice } from './StorageNotice';
import { useProgress } from './useProgress';
import VideoEmbed from './VideoEmbed';
import { ASK_SERVER } from '../config';
import { useOwnership } from './useOwnership';
import { authed } from '../lib/access/client';
import { OwnershipNotice } from './OwnershipNotice';
import './tracker.css';

interface Props {
  gameId: string;
  categories: { id: string; label: string }[];
  entries: PublicEntry[];
  videos: PublicVideo[];
  protectedUrl: string;
  /** Set on a section page: hides the section filter. */
  fixedCategory?: string;
  /** "Show on map" links per entry id, built at build time (entryMapLinks in lib/content/load). */
  mapLinks?: Record<string, { href: string; label: string }[]>;
  /** The game's platforms, for the platform filter and controls tables. */
  platforms?: { id: string; label: string; shortLabel: string }[];
  /** Game modes (Story / Online). Unavailable modes explain why when chosen. */
  modes?: Game['modes'];
  /** Ask "Where are you in the story?" above the list. Off where the page asks it elsewhere (the guide index). */
  askStory?: boolean;
  /** Put the search box and filters above the progress summary (the guide index, where search is the main way in). */
  searchFirst?: boolean;
  /**
   * Set only for a premium guide in a paywall build. Paid entries arrive as previews (title only); owners' full entries come
   * from the guide-content function. tracking = ticking needs the guide.
   */
  paywall?: { unlockHref: string; guideTitle: string; tracking: boolean };
}
/** 'all' = both consoles; 'pc' explains there's no PC version rather than hiding everything. */
type PlatformChoice = 'all' | 'pc' | string;
type Details = Record<string, { title: string; summary: string; steps?: string[] }>;
type Status = 'all' | 'todo' | 'done';

/** "Show on map: Delights →" for one place, "Show 20 places on the map →" for a set. */
const mapLinkText = (label: string) => (/^\d+ places on the map$/.test(label) ? `Show ${label} →` : `Show on map: ${label} →`);

export const SPOILER_LABEL: Record<SpoilerLevel, string> = { none: 'No spoilers', minor: 'Mild spoiler', major: 'Major spoiler' };
const VERIFY: Record<PublicEntry['verification'], { label: string; cls: string; hint: string }> = {
  confirmed: { label: '✓ Confirmed', cls: 'v-ok', hint: 'Checked against the sources listed' },
  unconfirmed: { label: '? Unconfirmed', cls: 'v-warn', hint: 'Reported, but not yet checked against a reliable source' },
  rumor: { label: '! Rumor', cls: 'v-bad', hint: 'A rumor or leak. Not confirmed.' },
  theory: { label: '◇ Fan theory', cls: 'v-theory', hint: "A theory about what something means. The thing itself may be real; the explanation isn't confirmed." },
};
const TIMING: Record<NonNullable<PublicEntry['timing']>, { label: string; cls: string; hint: string }> = {
  permanent: { label: 'Permanent', cls: 't-perm', hint: 'Part of the game, not a time-limited event' },
  'limited-time': { label: 'Limited time', cls: 't-limited', hint: 'An event or offer that ends' },
  'may-change': { label: 'May be patched', cls: 't-change', hint: 'Works on the current game version but could change in an update' },
};
const PRESS: Record<ControlRow['press'], string> = { tap: 'Tap', hold: 'Hold', 'double-tap': 'Double-tap', combo: 'Combo', stick: 'Stick' };
const PC_NOTE = "There's no PC version: Rockstar hasn't announced one, so there are no official keyboard or mouse controls. Bindings you may see online come from unofficial builds of leaked code, and we don't list them. Showing console controls.";

/** A controls table for one entry. Shows one column when a console is chosen, both otherwise. */
function ControlsTable({ rows, platform, caption }: { rows: ControlRow[]; platform: PlatformChoice; caption: string }) {
  const showPs = platform !== 'xbox-series';
  const showXb = platform !== 'ps5';
  const anyClassic = rows.some((r) => r.classic);
  return (
    <div class="controls-table-wrap">
      <table class="controls-table">
        <caption class="sr-only">{caption}</caption>
        <thead><tr><th scope="col">Action</th>{showPs && <th scope="col">PS5</th>}{showXb && <th scope="col">Xbox</th>}<th scope="col">How</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <th scope="row">{r.action}{r.when && <span class="when">{r.when}</span>}{r.note && <span class="when">{r.note}</span>}</th>
              {showPs && <td><kbd>{r.ps5}</kbd>{r.classic && <span class="classic">Classic: <kbd>{r.classic.ps5}</kbd></span>}</td>}
              {showXb && <td><kbd>{r.xbox}</kbd>{r.classic && <span class="classic">Classic: <kbd>{r.classic.xbox}</kbd></span>}</td>}
              <td><span class={`press press-${r.press}`}>{PRESS[r.press]}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p class="small muted">Default control scheme{anyClassic ? '; Classic shown where it differs' : ''}. Changed a button in your console's own accessibility settings? Use your remapped button instead.</p>
    </div>
  );
}

/** Searchable, filterable guide entries with checkboxes, "More details" and spoiler reveals. */
/** Above this many entries, the all-sections view waits for a search or a section instead of listing everything. */
const COLLAPSE_AT = 40;

export default function EntryBrowser({ gameId, categories, entries: builtEntries, videos, protectedUrl, fixedCategory, mapLinks: builtLinks = {}, platforms = [], modes = [], askStory = true, searchFirst = false, paywall }: Props) {
  const own = useOwnership(gameId, !!paywall);
  const canTrack = !paywall?.tracking || own.state === 'owned';
  const mapLinks = own.premium ? { ...builtLinks, ...own.premium.mapLinks } : builtLinks;
  const state = useProgress();
  const { progress, update, remember, ready } = state;
  const key = contextKey(gameId, GUIDES_CONTEXT);
  const ctx = progress.contexts[key] ?? emptyContext();
  const mode = progress.prefs.spoilerMode;

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(fixedCategory ?? 'all');
  const [spoiler, setSpoiler] = useState<'all' | SpoilerLevel>('all');
  const [verify, setVerify] = useState<'all' | PublicEntry['verification']>('all');
  const [status, setStatus] = useState<Status>('all');
  const [platformPick, setPlatformPick] = useState<PlatformChoice | null>(null);
  // Until the player picks here, follow the console they chose anywhere else on the site (e.g. the tracker).
  const platform: PlatformChoice = platformPick ?? progress.prefs.platformByGame[gameId] ?? 'all';
  const [modeFilter, setModeFilter] = useState<'all' | 'story' | 'online'>('all');
  const [activity, setActivity] = useState<'all' | Mood>('all');
  const [favOnly, setFavOnly] = useState(false);
  // Story progress: entries past the player's chapter are folded away unless they ask, or followed a link to one.
  const storyPos = progress.prefs.storyByGame[gameId];
  const [showLater, setShowLater] = useState(false);
  const [linked, setLinked] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [details, setDetails] = useState<Details | null>(null);
  const [detailsError, setDetailsError] = useState(false);
  const loading = useRef<Promise<Details | null> | null>(null);
  const catLabel = (id: string) => categories.find((c) => c.id === id)?.label ?? id;
  // Changes approved in the Guide Updates queue show up here right away, before the next site build.
  const [approved, setApproved] = useState<PublicEntry[]>([]);
  useEffect(() => {
    if (!ASK_SERVER) return;
    authed('/api/guide-overrides').then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : [])).then((list: PublicEntry[]) => {
      if (Array.isArray(list)) setApproved(list.filter((e) => !fixedCategory || e.category === fixedCategory));
    }).catch(() => {});
  }, []);
  const entries = useMemo(() => {
    // Owners: swap each paid preview for the full entry the server returned. Everyone else keeps the preview.
    const full = own.premium ? new Map(own.premium.entries.map((e) => [e.id, e])) : null;
    const base = full ? builtEntries.map((e) => full.get(e.id) ?? e) : builtEntries;
    return approved.length ? base.filter((e) => !approved.some((a) => a.id === e.id)).concat(approved) : base;
  }, [builtEntries, approved, own.premium]);
  // A link to #entry-<slug> (from search or "What should I do next?") opens that entry and scrolls to it.
  useEffect(() => {
    const open = () => {
      const m = /^#entry-([a-z0-9-]+)$/.exec(location.hash);
      const e = m && entries.find((x) => x.slug === m[1]);
      if (!e) return;
      setQuery(''); setSpoiler('all'); setVerify('all'); setStatus('all'); setFavOnly(false); setActivity('all'); setModeFilter('all');
      if (!fixedCategory) setCategory(e.category);
      setOpen((o) => new Set(o).add(e.id));
      setLinked((l) => new Set(l).add(e.id));
      // The page leaves room for the sticky header (scroll-padding-top in global.css). Content loading above the entry
      // (the story question, suggestions) can push it down after the first scroll, so check again unless the player has moved.
      let moved = false;
      const stop = () => { moved = true; };
      for (const t of ['wheel', 'touchstart', 'keydown'] as const) addEventListener(t, stop, { once: true, passive: true });
      const go = () => { if (!moved) document.getElementById(`entry-${e.slug}`)?.scrollIntoView({ block: 'start' }); };
      requestAnimationFrame(go);
      setTimeout(go, 400);
      setTimeout(() => { go(); for (const t of ['wheel', 'touchstart', 'keydown'] as const) removeEventListener(t, stop); }, 1200);
    };
    open();
    addEventListener('hashchange', open);
    return () => removeEventListener('hashchange', open);
  }, [entries]);
  // Remember this section for "Continue where you left off".
  useEffect(() => {
    if (ready) remember((s) => setResume(s, { href: location.pathname, label: fixedCategory ? `Guide: ${catLabel(fixedCategory)}` : 'Guide: all entries', at: new Date().toISOString() }));
  }, [ready]);

  function loadDetails() {
    if (details) return Promise.resolve(details);
    loading.current ??= Promise.all([
      fetch(protectedUrl).then((r) => (r.ok ? r.json() : Promise.reject())),
      approved.length ? authed('/api/guide-overrides?protected=1').then((r) => (r.ok ? r.json() : {})).catch(() => ({})) : Promise.resolve({}),
    ]).then(([base, extra]: [Details, Details]) => ({ ...base, ...extra }))
      .then((d: Details) => { setDetails(d); setDetailsError(false); return d; })
      .catch(() => { loading.current = null; setDetailsError(true); return null; });
    return loading.current;
  }
  // Fetch spoiler text only when an open entry would show it under the chosen spoiler mode.
  useEffect(() => {
    if (ready && entries.some((e) => e.hasDetails && open.has(e.id) && modeAllows(e.spoilerLevel, mode))) void loadDetails();
  }, [ready, mode, open]);

  const inSection = useMemo(() => entries.filter((e) => category === 'all' || e.category === category), [entries, category]);
  const { list: visible, approx } = useMemo(() => {
    let list = inSection;
    if (spoiler !== 'all') list = list.filter((e) => e.spoilerLevel === spoiler);
    if (verify !== 'all') list = list.filter((e) => e.verification === verify);
    if (status === 'done') list = list.filter((e) => e.id in ctx.completed);
    if (status === 'todo') list = list.filter((e) => !(e.id in ctx.completed));
    if (favOnly) list = list.filter((e) => ctx.bookmarks.includes(e.id));
    if (activity !== 'all') list = list.filter((e) => e.play?.moods.includes(activity));
    if (modeFilter !== 'all') {
      // A mode that isn't out yet has nothing to show; the notice below explains why.
      const m = modes.find((x) => x.id === modeFilter);
      list = m && !m.available ? [] : list.filter((e) => e.mode === modeFilter || e.mode === 'any');
    }
    if (platform !== 'all' && platform !== 'pc') list = list.filter((e) => !e.platformIds || e.platformIds.includes(platform));
    if (query.trim()) {
      // Spoiler-free fields only, so results never hint at hidden details.
      const docs = list.map((e) => ({ e, title: e.title, text: [e.summary, ...e.steps, ...e.facts.map((f) => `${f.label} ${f.value}`), catLabel(e.category),
        e.where ?? '', ...(e.needs ?? []), e.reward ?? '', ...(e.controls ?? []).map((c) => `${c.action} ${c.ps5} ${c.xbox} ${c.when ?? ''}`)].join(' ') }));
      // Entries with every word; if there are none, the closest ones (some of the words), labelled as such below.
      const { exact, close } = searchSplit(docs, query, 500, 40);
      return { list: (exact.length ? exact : close).map((d) => d.e), approx: !exact.length && close.length > 0 };
    }
    return { list, approx: false };
  }, [inSection, spoiler, verify, status, query, ctx, favOnly, activity, modeFilter, platform, modes]);
  // Split off entries from chapters the player hasn't reached (after the filters, so counts match what they asked for).
  const isHidden = (e: PublicEntry) => !showLater && isLaterChapter(e.chapter, storyPos) && !linked.has(e.id);
  const shown = visible.filter((e) => !isHidden(e));
  const hiddenLater = visible.length - shown.length;
  const chapters = useMemo(() => entries.reduce((m, e) => Math.max(m, e.chapter ?? 0), 0), [entries]);
  const hasChapters = inSection.some((e) => e.chapter);
  const moodsHere = useMemo(() => (Object.keys(MOOD_LABEL) as Mood[]).filter((m) => inSection.some((e) => e.play?.moods.includes(m))), [inSection]);
  const chosenMode = modes.find((m) => m.id === modeFilter);

  const t = tally(inSection.map((e) => e.id), ctx.completed);
  const toggle = (set: Set<string>, id: string) => { const n = new Set(set); n.has(id) ? n.delete(id) : n.add(id); return n; };

  // One entry row (checkbox, tags, details, spoilers, videos, sources).
  const renderEntry = (e: PublicEntry) => {
              const done = e.id in ctx.completed;
              const isOpen = open.has(e.id);
              if (e.locked) return renderLocked(e);
              const det = own.premium?.details[e.id] ?? details?.[e.id];
              const showSpoiler = e.hasDetails && (revealed.has(`d:${e.id}`) || modeAllows(e.spoilerLevel, mode)) && det;
              const inputId = `e-${e.slug}`;
              const v = VERIFY[e.verification];
              const vids = videos.flatMap((x) => x.moments.filter((m) => m.target === e.id).map((m) => ({ x, m })));
              const fav = ctx.bookmarks.includes(e.id);
              const verified = lastVerified(e.sources);
              const timing = e.timing ? TIMING[e.timing] : null;
              return (
                <li key={e.id} id={`entry-${e.slug}`} class={`entry${done ? ' done' : ''}`}>
                  <div class="entry-head">
                    <input id={inputId} class="check" type="checkbox" checked={done} disabled={!ready || !canTrack}
                      onChange={(ev) => update((p) => setCompleted(p, key, e.id, (ev.target as HTMLInputElement).checked))} />
                    <div class="entry-main">
                      <div class="title-row">
                        <label for={inputId} class="title">{e.title}</label>
                        {canTrack && (<button type="button" class="fav" aria-pressed={fav} disabled={!ready}
                          onClick={() => update((p) => setBookmark(p, key, e.id, !fav))}>
                          <span aria-hidden="true">{fav ? '★' : '☆'}</span><span class="sr-only">Favorite: {e.title}</span>
                        </button>)}
                      </div>
                      <div class="tags">
                        <span class={`tag ${v.cls}`} title={v.hint}>{v.label}</span>
                        {e.spoilerLevel !== 'none' && <span class="tag miss">{SPOILER_LABEL[e.spoilerLevel]}</span>}
                        {e.paid && <span class="tag paid" title="Needs a real-money purchase or subscription in the game, like GTA+. Optional.">Paid in game</span>}
                        {category === 'all' && !fixedCategory && <span class="tag">{catLabel(e.category)}</span>}
                        {e.chapter && <span class={`tag${isLaterChapter(e.chapter, storyPos) ? ' ahead' : ''}`}>Chapter {e.chapter}{isLaterChapter(e.chapter, storyPos) ? ' · ahead of you' : ''}</span>}
                        {e.mode === 'online' && <span class="tag">Online</span>}
                        {timing && <span class={`tag ${timing.cls}`} title={timing.hint}>{timing.label}{e.until ? ` · until ${e.until}` : ''}</span>}
                        {e.play && <span class="tag">{PLAY_TIME_LABEL[e.play.time]}</span>}
                        {e.platformIds && <span class="tag">{e.platformIds.map((id) => platforms.find((p) => p.id === id)?.shortLabel ?? id).join(' · ')} only</span>}
                        {e.status === 'draft' && <span class="tag draft">Draft</span>}
                      </div>
                      <p class="desc">{e.summary}</p>
                      {(e.where || e.needs?.length || e.reward) && (
                        <dl class="card-keys">
                          {e.where && <div><dt>Where</dt><dd>{e.where}</dd></div>}
                          {e.needs?.length ? <div><dt>Needs</dt><dd>{e.needs.join(' · ')}</dd></div> : null}
                          {e.reward && <div><dt>Reward</dt><dd>{e.reward}</dd></div>}
                        </dl>
                      )}
                      {e.controls && <ControlsTable rows={e.controls} platform={platform} caption={`Controls: ${e.title}`} />}
                      {verified && <p class="verified small muted">Last verified {verified} · {e.sources.length} source{e.sources.length > 1 ? 's' : ''}</p>}
                      <button type="button" class="more" aria-expanded={isOpen} aria-controls={`${inputId}-more`} onClick={() => setOpen((o) => toggle(o, e.id))}>
                        {isOpen ? 'Hide details ▴' : 'More details ▾'}
                      </button>
                    </div>
                  </div>
                  {isOpen && (
                    <div class="entry-more" id={`${inputId}-more`}>
                      {e.steps.length > 0 && <ol class="howto">{e.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
                      {e.facts.length > 0 && (
                        <dl class="facts">{e.facts.map((f, i) => <div key={i}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>
                      )}
                      {mapLinks[e.id]?.length
                        ? (mapLinks[e.id]!.length === 1
                          ? <p><a class="btn btn-quiet" href={mapLinks[e.id]![0]!.href}>{mapLinkText(mapLinks[e.id]![0]!.label)}</a></p>
                          : <div class="map-links"><p class="small muted">Show on map:</p><ul>{mapLinks[e.id]!.map((l) => <li key={l.href}><a class="btn btn-quiet" href={l.href}>{l.label} →</a></li>)}</ul></div>)
                        : (e.category === 'collectibles' || e.category === 'weapons' || e.category === 'vehicles') && <p class="small muted">Show on map: not available yet. No verified location.</p>}
                      {e.platformNote && <p class="small muted">Platform note: {e.platformNote}</p>}
                      {e.gameVersion && <p class="small muted">Checked on game version {e.gameVersion}</p>}
                      {e.hasDetails && (showSpoiler ? (
                        <div class="spoiler-box">
                          <p class="hud-label">{SPOILER_LABEL[e.spoilerLevel]} · revealed</p>
                          <p>{det!.summary}</p>
                          {(det!.steps ?? []).length > 0 && <ul>{det!.steps!.map((s) => <li>{s}</li>)}</ul>}
                        </div>
                      ) : (
                        <div class="spoiler-box locked">
                          <p class="small">This entry has <strong>{SPOILER_LABEL[e.spoilerLevel].toLowerCase()}</strong> details. They stay hidden until you choose to see them.</p>
                          <button type="button" class="act reveal" onClick={async () => { if (own.premium?.details[e.id] || await loadDetails()) setRevealed((r) => new Set(r).add(`d:${e.id}`)); }}>
                            Reveal {SPOILER_LABEL[e.spoilerLevel].toLowerCase()}<span class="sr-only"> for {e.title}</span>
                          </button>
                        </div>
                      ))}
                      {vids.map(({ x, m }) => (modeAllows(x.spoilerLevel, mode) || revealed.has(`v:${e.id}`))
                        ? <VideoEmbed video={x} start={m.start} label={m.label} />
                        : (
                          <div class="spoiler-box locked">
                            <p class="small">A video for this entry has <strong>{SPOILER_LABEL[x.spoilerLevel].toLowerCase()}s</strong>. Its title and preview stay hidden until you choose to see it.</p>
                            <button type="button" class="act reveal" onClick={() => setRevealed((r) => new Set(r).add(`v:${e.id}`))}>Show video<span class="sr-only"> for {e.title}</span></button>
                          </div>
                        ))}
                      <details class="sources-box">
                        <summary>Sources and last checked ({e.sources.length})</summary>
                        <ul>
                          {e.sources.map((s) => (
                            <li><a href={s.url} target="_blank" rel="noopener">{s.publisher}: {s.title} ↗</a> · checked {s.checkedAt}{s.supports ? ` · ${s.supports}` : ''}</li>
                          ))}
                        </ul>
                      </details>
                      <p class="entry-foot">
                        {COZMC.discord && <a class="report-link" href={COZMC.discord} target="_blank" rel="noopener">Found another way? Share your discovery<span class="sr-only"> on the COZMC Discord (opens in a new tab)</span></a>}
                        <a class="report-link" href={`/corrections/?entry=${encodeURIComponent(e.slug)}`}>Report a problem with this entry</a>
                      </p>
                    </div>
                  )}
                </li>
              );
  };
  // A paid entry for someone who doesn't own the guide: its free title and labels, and where to get the rest.
  const renderLocked = (e: PublicEntry) => (
    <li key={e.id} id={`entry-${e.slug}`} class="entry locked-entry">
      <div class="entry-head">
        <input class="check" type="checkbox" checked={e.id in ctx.completed} disabled aria-label={`${e.title} (in the full guide)`} />
        <div class="entry-main">
          <span class="title">{e.title}</span>
          <div class="tags">
            <span class="tag full">Full guide</span>
            {e.spoilerLevel !== 'none' && <span class="tag miss">{SPOILER_LABEL[e.spoilerLevel]}</span>}
            {category === 'all' && !fixedCategory && <span class="tag">{catLabel(e.category)}</span>}
            {e.chapter && <span class="tag">Chapter {e.chapter}</span>}
          </div>
          {paywall && <p class="desc small muted">The details are in the full guide. <a href={paywall.unlockHref}>What's in the full guide<span class="sr-only"> ({e.title})</span></a></p>}
        </div>
      </div>
    </li>
  );
  // Browsing every section at once: group by section. One section: split by chapter ("Any chapter" first).
  const allSections = !fixedCategory && category === 'all';
  // On a big site the all-sections list starts empty: the quest board above is the way in, and this is for searching.
  const idle = allSections && inSection.length > COLLAPSE_AT && !query.trim() && spoiler === 'all' && verify === 'all' && status === 'all'
    && !favOnly && activity === 'all' && modeFilter === 'all';
  const groups = (() => {
    const done = (items: PublicEntry[]) => items.filter((e) => e.id in ctx.completed).length;
    if (allSections) {
      return categories.map((c) => ({ c, items: shown.filter((e) => e.category === c.id) })).filter((g) => g.items.length)
        .map(({ c, items }) => ({ anchor: `sec-${c.id}`, label: c.label, items, done: done(items) }));
    }
    const keys = [...new Set(shown.map((e) => e.chapter ?? 0))].sort((x, y) => x - y);
    return keys.map((k) => {
      const items = shown.filter((e) => (e.chapter ?? 0) === k);
      return { anchor: k ? `ch-${k}` : 'ch-any', label: k ? `Chapter ${k}` : 'Any chapter', items, done: done(items) };
    });
  })();

  const activeFilters = [platform !== 'all', modeFilter !== 'all', activity !== 'all', spoiler !== 'all', verify !== 'all'].filter(Boolean).length;
  const clearFilters = () => { setModeFilter('all'); setActivity('all'); setSpoiler('all'); setVerify('all'); setPlatformPick('all'); };
  const toolbar = inSection.length > 0 && (
        <div class="toolbar filters">
          <label class="search-field">
            <span class="sr-only">Search guide entries</span>
            <input type="search" placeholder="Search tips, missions, vehicles…" value={query} onInput={(e) => setQuery((e.target as HTMLInputElement).value)} />
          </label>
          {!fixedCategory && (
            <label class="field-label compact">Section
              <select value={category} onChange={(e) => setCategory((e.target as HTMLSelectElement).value)}>
                <option value="all">All sections</option>
                {categories.filter((c) => entries.some((e) => e.category === c.id)).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </label>
          )}
          <details class="more-filters">
            <summary>More filters{activeFilters > 0 ? ` · ${activeFilters} on` : ''}</summary>
            <div class="more-filters-body">
            {platforms.length > 0 && (
              <label class="field-label compact">Platform
                <select value={platform} onChange={(ev) => {
                  const v = (ev.target as HTMLSelectElement).value;
                  setPlatformPick(v);
                  if (platforms.some((p) => p.id === v)) update((s) => setPrefs(s, { platformByGame: { [gameId]: v } }));
                }}>
                  <option value="all">All consoles</option>
                  {platforms.map((p) => <option key={p.id} value={p.id}>{p.shortLabel}</option>)}
                  <option value="pc">PC</option>
                </select>
              </label>
            )}
            {modes.length > 0 && (
              <label class="field-label compact">Mode
                <select value={modeFilter} onChange={(ev) => setModeFilter((ev.target as HTMLSelectElement).value as typeof modeFilter)}>
                  <option value="all">Any mode</option>
                  {modes.map((m) => <option key={m.id} value={m.id}>{m.label}{m.available ? '' : ' (not out yet)'}</option>)}
                </select>
              </label>
            )}
            {moodsHere.length > 0 && (
              <label class="field-label compact">Activity
                <select value={activity} onChange={(ev) => setActivity((ev.target as HTMLSelectElement).value as typeof activity)}>
                  <option value="all">Any</option>
                  {moodsHere.map((m) => <option key={m} value={m}>{MOOD_LABEL[m]}</option>)}
                </select>
              </label>
            )}
            <label class="field-label compact">Filter by spoiler rating
              <select value={spoiler} onChange={(e) => setSpoiler((e.target as HTMLSelectElement).value as typeof spoiler)}>
                <option value="all">Any</option><option value="none">None</option><option value="minor">Mild</option><option value="major">Major</option>
              </select>
            </label>
            <label class="field-label compact">Verification
              <select value={verify} onChange={(e) => setVerify((e.target as HTMLSelectElement).value as typeof verify)}>
                <option value="all">Any</option><option value="confirmed">Confirmed</option><option value="unconfirmed">Unconfirmed</option><option value="theory">Fan theory</option><option value="rumor">Rumor</option>
              </select>
            </label>
              {activeFilters > 0 && <button type="button" class="linkish" onClick={clearFilters}>Clear these filters</button>}
            </div>
          </details>
          <div class="seg status" role="group" aria-label="Show">
            {(['all', 'todo', 'done'] as Status[]).map((s) => (
              <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}>{s === 'all' ? 'All' : s === 'todo' ? 'To do' : 'Done'}</button>
            ))}
            <button type="button" aria-pressed={favOnly} onClick={() => setFavOnly((f) => !f)}>★ Favorites</button>
          </div>
        </div>
  );

  return (
    <div class="tracker entries">
      {paywall && <OwnershipNotice own={own} unlockHref={paywall.unlockHref} guideTitle={paywall.guideTitle} />}
      {searchFirst && toolbar}
      <div class="summary panel">
        <div class="ranks">
          <p class="hud-label">{fixedCategory ? catLabel(fixedCategory) : 'All sections'}</p>
          <p class="big">{t.percent === null ? '—' : `${t.done}/${t.total}`}</p>
          <p class="muted small">{t.percent === null ? 'Nothing verified here yet' : `${t.percent}% checked off`}</p>
        </div>
        <div class="xp">
          {t.percent === 100 && <p><span class="stamp">Section cleared</span></p>}
          <div class="bar" role="progressbar" aria-label="Entries checked off" aria-valuemin={0} aria-valuemax={t.total} aria-valuenow={t.done}>
            <i style={{ width: `${t.percent ?? 0}%` }} />
          </div>
          <SaveStatus state={state} />
        </div>
        <label class="field-label">
          Show spoilers <span class="field-hint">What shows without a Reveal click, on every guide</span>
          <select value={mode} onChange={(e) => {
            const v = (e.target as HTMLSelectElement).value;
            if (isSpoilerMode(v)) { update((s) => setPrefs(s, { spoilerMode: v })); setRevealed(new Set()); }
          }}>
            {SPOILER_MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </label>
      </div>
      <StorageNotice state={state} />
      {askStory && hasChapters && <StoryChapter gameId={gameId} chapters={chapters} state={state} />}

      {inSection.length === 0 ? (
        <div class="empty" role="status">
          <strong>Nothing verified for {fixedCategory ? catLabel(fixedCategory) : 'this guide'} yet.</strong> We only add entries we can check against
          a reliable source, so this stays empty rather than guessing. New entries appear here as they're verified.
        </div>
      ) : (
        <>
          {!searchFirst && toolbar}
          {detailsError && <p class="notice error" role="status">Couldn't load spoiler details. Check your connection and try again.</p>}
          {platform === 'pc' && <p class="notice" role="status">{PC_NOTE}</p>}
          {chosenMode && !chosenMode.available && <p class="notice" role="status"><strong>{chosenMode.label} isn't available yet.</strong> {chosenMode.note} (checked {chosenMode.checkedAt})</p>}

          {idle ? (
            <p class="browse-hint" role="status">{searchFirst
              ? `Type above to search all ${inSection.length} entries, or pick a goal or section below.`
              : `Search all ${inSection.length} entries above, or pick a section from the board or the Section menu.`}</p>
          ) : (<>
          {approx && <p class="notice" role="status">No entry has every word of “{query.trim()}”, so these are the closest matches.</p>}
          {groups.length > 1 && (
            <nav class="chapter-jump" aria-label={allSections ? 'Jump to section' : 'Jump to chapter'}>
              {groups.map((g) => <a key={g.anchor} href={`#${g.anchor}`}>{g.label} <span class="muted">{g.done}/{g.items.length}</span></a>)}
            </nav>
          )}
          {groups.map((g) => (
            <section key={g.anchor} class="chapter-group" aria-labelledby={groups.length > 1 ? g.anchor : undefined}>
              {groups.length > 1 && <h2 id={g.anchor} class="chapter-h">{g.label} <span class="small muted">{g.done} of {g.items.length} done</span></h2>}
              <ul class="list entry-list">{g.items.map(renderEntry)}</ul>
            </section>
          ))}
          {hiddenLater > 0 && (
            <div class="notice later-note" role="status">
              <p>{shown.length === 0 ? 'Everything here is from chapters you haven\'t reached yet: ' : ''}{hiddenLater} {hiddenLater === 1 ? 'entry' : 'entries'} from Chapter {(storyPos as number) + 1} onwards {hiddenLater === 1 ? 'is' : 'are'} hidden, so nothing ahead of you is spoiled.</p>
              <button type="button" class="linkish" onClick={() => setShowLater(true)}>Show {hiddenLater === 1 ? 'it' : 'them'} anyway</button>
            </div>
          )}
          {showLater && typeof storyPos === 'number' && visible.some((e) => isLaterChapter(e.chapter, storyPos)) && (
            <p class="notice later-note" role="status">Showing later chapters too. <button type="button" class="linkish" onClick={() => setShowLater(false)}>Hide them again</button></p>
          )}
          </>)}
          {!idle && visible.length === 0 && !(chosenMode && !chosenMode.available) && <p class="empty">{favOnly && !ctx.bookmarks.length
            ? 'No favorites yet. Tap ☆ on any entry to keep it here.'
            : 'No entries match these filters.'}</p>}
        </>
      )}
    </div>
  );
}
