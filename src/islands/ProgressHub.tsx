import { useEffect, useState } from 'preact/hooks';
import { STAT_LABEL, type Game, type PublicEntry } from '../lib/content/schema';
import { contextKey, emptyContext, setCompleted } from '../lib/progress/model';
import { GUIDES_CONTEXT } from '../lib/progress/contexts';
import { getStorage } from '../lib/progress/store';
import { tally } from '../lib/progress/totals';
import { isLaterChapter } from '../lib/story';
import { checkId, newSince, prepUnlocked } from '../lib/hub';
import StoryChapter from './StoryChapter';
import { useProgress } from './useProgress';
import { useCanTrack } from './useOwnership';
import './tracker.css';

type Boost = Pick<PublicEntry, 'id' | 'slug' | 'category' | 'title' | 'chapter' | 'verification'> & { stats: NonNullable<PublicEntry['statBoosts']> };
interface Update { date: string; title: string; items: string[] }
interface Props {
  gameId: string;
  gameName: string;
  guidesHref: string;
  /** Highest chapter in the guide, for the story question. */
  chapters: number;
  entryIds: string[];
  boosts: Boost[];
  endingPrep: NonNullable<Game['endingPrep']> | null;
  /** The entries endingPrep links to (spoiler-safe titles). */
  prepLinks: { href: string; title: string }[];
  /** The game's update history, newest first. */
  updates: Update[];
  /** Spoiler-safe title and link for each guide entry, for favorites and recent ticks. */
  titles: Record<string, { t: string; h: string }>;
  /** Paywall builds only: ticking needs the full guide (src/lib/content/access.ts). */
  trackingNeedsGuide?: boolean;
  unlockHref?: string;
}

const seenKey = (gameId: string) => `nbg:seen-updates:${gameId}`;

/**
 * My Progress hub for one game: where you are in the story, how much of the guide you've done, permanent stat
 * boosts earned, a finale checklist (only once you've reached that chapter) and what's new since your last visit.
 * Everything comes from the progress already saved on this device.
 */
export default function ProgressHub({ gameId, gameName, guidesHref, chapters, entryIds, boosts, endingPrep, prepLinks, updates, titles, trackingNeedsGuide = false, unlockHref }: Props) {
  const canTrack = useCanTrack(gameId, trackingNeedsGuide);
  const state = useProgress();
  const { progress, update, ready } = state;
  const key = contextKey(gameId, GUIDES_CONTEXT);
  const ctx = progress.contexts[key] ?? emptyContext();
  const pos = progress.prefs.storyByGame[gameId];

  // "New since your last visit": read the newest update date seen last time, then remember today's newest.
  const [fresh, setFresh] = useState<{ list: Update[]; first: boolean } | null>(null);
  useEffect(() => {
    if (!ready) return;
    let seen: string | null = null;
    const st = getStorage();
    try { seen = st?.getItem(seenKey(gameId)) ?? null; } catch { /* storage blocked: treat as a first visit */ }
    setFresh(newSince(updates, seen));
    try { if (updates[0]) st?.setItem(seenKey(gameId), updates[0].date); } catch { /* fine: it just shows again next time */ }
  }, [ready]);

  const t = tally(entryIds, ctx.completed);
  const shownBoosts = boosts.filter((b) => !isLaterChapter(b.chapter, pos));
  const laterBoosts = boosts.length - shownBoosts.length;
  const boostDone = shownBoosts.filter((b) => b.id in ctx.completed).length;
  const prepOpen = endingPrep && prepUnlocked(pos, endingPrep.fromChapter);
  const prepDone = endingPrep ? endingPrep.items.filter((i) => checkId(gameId, i.id) in ctx.completed).length : 0;
  const resume = progress.prefs.resume;
  const favs = ctx.bookmarks.filter((id) => titles[id]);
  // Latest ticks first (the stored value is when it was ticked). Only guide entries: checklist items have no page of their own.
  const recent = Object.entries(ctx.completed).filter(([id]) => titles[id]).sort((a, b) => (a[1] < b[1] ? 1 : -1)).slice(0, 5);
  const ago = (iso: string) => {
    const days = Math.floor((Date.now() - Date.parse(iso)) / 864e5);
    return Number.isNaN(days) ? '' : days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 30 ? `${days} days ago` : fmt(iso.slice(0, 10));
  };
  const fmt = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

  return (
    <div class="tracker hub-page">
      <h2 class="hub-game">{gameName}</h2>
      <section class="panel hub-card hub-continue" aria-labelledby="hub-cont-h">
        <h3 id="hub-cont-h" class="h-small">Continue playing</h3>
        {ready && resume
          ? <a class="btn btn-primary" href={resume.href}>↻ Continue: {resume.label}</a>
          : <a class="btn btn-primary" href={guidesHref}>Open the {gameName} guides</a>}
        <p class={`save-line small${state.saveState === 'error' ? ' err' : ''}`} role="status">
          {!ready ? 'Loading your progress…' : state.saveState === 'error' ? "✕ Couldn't save your last change on this device."
            : '✓ Saved in this browser on this device, no account.'} <a href="#keep">Back up or move it ↓</a>
        </p>
      </section>

      <div class="hub-row">
        <section class="panel hub-card" aria-labelledby="hub-guide-h">
          <h3 id="hub-guide-h" class="h-small">Guide checklist</h3>
          <p class="big">{ready ? `${t.percent ?? 0}%` : '…'}</p>
          <div class="bar" role="progressbar" aria-label="Guide entries checked off" aria-valuemin={0} aria-valuemax={t.total} aria-valuenow={t.done}><i style={{ width: `${t.percent ?? 0}%` }} /></div>
          <p class="small muted">{t.done} of {t.total} guide entries checked off. <a href={guidesHref}>Quest board →</a></p>
          {!canTrack && <p class="small muted">Checking things off and saving favorites come with the full guide.{unlockHref && <> <a href={unlockHref}>What's in the full guide</a></>}</p>}
        </section>
        <section class="panel hub-card" aria-labelledby="hub-fav-h">
          <h3 id="hub-fav-h" class="h-small">Favorites{ready && favs.length ? ` · ${favs.length}` : ''}</h3>
          {!ready ? <p class="small muted">…</p> : favs.length ? (
            <ul class="hub-links">{favs.slice(0, 5).map((id) => <li key={id}><a href={titles[id]!.h}>★ {titles[id]!.t}</a></li>)}</ul>
          ) : <p class="small muted">{canTrack ? 'Tap ☆ on any guide entry to keep it here.' : 'Saving favorites comes with the full guide.'}</p>}
          {favs.length > 5 && <p class="small"><a href={guidesHref}>{favs.length - 5} more in the guides (Favorites filter) →</a></p>}
        </section>
        <section class="panel hub-card" aria-labelledby="hub-recent-h">
          <h3 id="hub-recent-h" class="h-small">Recently checked off</h3>
          {!ready ? <p class="small muted">…</p> : recent.length ? (
            <ul class="hub-links">{recent.map(([id, at]) => <li key={id}><a href={titles[id]!.h}>{titles[id]!.t}</a> <span class="small muted">{ago(at)}</span></li>)}</ul>
          ) : <p class="small muted">Nothing yet. Tick an entry in the guides and it shows up here.</p>}
        </section>
      </div>

      {chapters > 0 && <StoryChapter gameId={gameId} chapters={chapters} state={state} />}

      {boosts.length > 0 && (
        <section class="panel hub-card" aria-labelledby="hub-boosts-h">
          <h3 id="hub-boosts-h" class="h-small">Stat boosts earned · {boostDone} of {shownBoosts.length}</h3>
          <p class="small muted">Optional jobs and secrets that permanently lengthen your Health, Stamina or Focus bar. Tick one here or in the guide once you've got it.</p>
          <ul class="hub-list">
            {shownBoosts.map((b) => {
              const done = b.id in ctx.completed;
              const id = `boost-${b.slug}`;
              return (
                <li key={b.id} class={done ? 'done' : ''}>
                  <input id={id} class="check" type="checkbox" checked={done} disabled={!ready || !canTrack}
                    onChange={(ev) => update((p) => setCompleted(p, key, b.id, (ev.target as HTMLInputElement).checked))} />
                  <div>
                    <label for={id} class="title">{b.title}</label>
                    <p class="tags">
                      {b.stats.map((s) => <span key={s} class={`tag stat-${s}`}>+ {STAT_LABEL[s]}</span>)}
                      {b.verification !== 'confirmed' && <span class="tag v-warn" title="Reported, not yet checked against a second source">? Unconfirmed</span>}
                      {b.chapter && <span class="tag">Chapter {b.chapter}</span>}
                    </p>
                    <a class="small" href={`${guidesHref}${b.category}/#entry-${b.slug}`}>How to get it<span class="sr-only">: {b.title}</span> →</a>
                  </div>
                </li>
              );
            })}
          </ul>
          {laterBoosts > 0 && <p class="small muted">{laterBoosts} more {laterBoosts === 1 ? 'opens' : 'open'} up in later chapters.</p>}
        </section>
      )}

      {endingPrep && (
        <section class="panel hub-card" aria-labelledby="hub-prep-h">
          <h3 id="hub-prep-h" class="h-small">{endingPrep.title}{prepOpen ? ` · ${prepDone} of ${endingPrep.items.length}` : ''}</h3>
          {prepOpen ? (
            <>
              <p class="small muted">{endingPrep.intro}</p>
              <ul class="hub-list">
                {endingPrep.items.map((i) => {
                  const cid = checkId(gameId, i.id);
                  const done = cid in ctx.completed;
                  return (
                    <li key={i.id} class={done ? 'done' : ''}>
                      <input id={`prep-${i.id}`} class="check" type="checkbox" checked={done} disabled={!ready || !canTrack}
                        onChange={(ev) => update((p) => setCompleted(p, key, cid, (ev.target as HTMLInputElement).checked))} />
                      <label for={`prep-${i.id}`} class="title prep-label">{i.label}</label>
                    </li>
                  );
                })}
              </ul>
              <p class="small">{prepLinks.map((l, n) => <>{n ? ' · ' : ''}<a href={l.href}>{l.title} →</a></>)}</p>
            </>
          ) : (
            <p class="small muted">This checklist appears once you tell us you've reached Chapter {endingPrep.fromChapter}, so it never spoils anything before then.</p>
          )}
        </section>
      )}

      <section class="panel hub-card" aria-labelledby="hub-new-h">
        <h3 id="hub-new-h" class="h-small">{fresh?.first ? 'Latest in the guide' : 'New in the guide since your last visit'}</h3>
        {!fresh ? <p class="small muted">…</p> : fresh.list.length ? (
          <ul class="hub-news">
            {fresh.list.slice(0, 5).map((u) => (
              <li key={u.date + u.title}><time datetime={u.date}>{fmt(u.date)}</time> <strong>{u.title}</strong>
                <ul>{u.items.map((it, n) => <li key={n} class="small">{it}</li>)}</ul></li>
            ))}
          </ul>
        ) : <p class="small muted">Nothing new since your last visit.</p>}
        <p class="small"><a href="/updates/">All updates →</a></p>
      </section>
    </div>
  );
}
