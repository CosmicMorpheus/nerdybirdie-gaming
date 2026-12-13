import { useEffect, useState } from 'preact/hooks';
import { PLAY_TIME_LABEL, type PublicEntry } from '../lib/content/schema';
import { contextKey, emptyContext, setBookmark, setCompleted } from '../lib/progress/model';
import { GUIDES_CONTEXT } from '../lib/progress/contexts';
import { getStorage } from '../lib/progress/store';
import { BUDGETS, buildPlan, planLength, type Budget } from '../lib/plan';
import { useProgress } from './useProgress';
import { useCanTrack } from './useOwnership';
import './tracker.css';

type Idea = Pick<PublicEntry, 'id' | 'slug' | 'category' | 'title' | 'summary' | 'where' | 'needs' | 'reward' | 'play' | 'platformIds' | 'spoilerLevel' | 'chapter'>;
interface Props {
  gameId: string;
  gameName: string;
  ideas: Idea[];
  categories: { id: string; label: string }[];
  /** Guides base path, e.g. /games/gta-vi/guides/ */
  base: string;
  /** Paywall builds only: ticking and favorites need the full guide (src/lib/content/access.ts). */
  trackingNeedsGuide?: boolean;
  unlockHref?: string;
}

/** Tonight's plan is kept on this device for 12 hours, so it's still there after a reload or a quick check mid-session. */
const KEEP_MS = 12 * 60 * 60 * 1000;
const planKey = (gameId: string) => `nbg:tonight:${gameId}`;
interface Saved { minutes: Budget; ids: string[]; at: string }

function readSaved(gameId: string, ideas: Idea[]): Saved | null {
  try {
    const raw = getStorage()?.getItem(planKey(gameId));
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Saved>;
    if (!BUDGETS.some((b) => b.minutes === v.minutes) || !Array.isArray(v.ids) || typeof v.at !== 'string') return null;
    if (!(Date.now() - Date.parse(v.at) < KEEP_MS)) return null;
    const ids = v.ids.filter((id): id is string => typeof id === 'string' && ideas.some((i) => i.id === id)).slice(0, 3);
    return ids.length ? { minutes: v.minutes as Budget, ids, at: v.at } : null;
  } catch { return null; }
}
function writeSaved(gameId: string, s: Saved | null) {
  try {
    const st = getStorage();
    if (!st) return;
    if (s) st.setItem(planKey(gameId), JSON.stringify(s));
    else (st as unknown as Storage).removeItem(planKey(gameId));
  } catch { /* a plan is a convenience: if it can't be kept, it just lasts for this visit */ }
}

/**
 * "Tonight": pick how long you have, get a short plan (up to three ideas) you can tick off, favorite or shuffle.
 * Spoiler-free fields only; follows the player's console and "Where are you in the story?".
 */
export default function TonightPlanner({ gameId, gameName, ideas, categories, base, trackingNeedsGuide = false, unlockHref }: Props) {
  const canTrack = useCanTrack(gameId, trackingNeedsGuide);
  const state = useProgress();
  const { progress, update, ready } = state;
  const key = contextKey(gameId, GUIDES_CONTEXT);
  const ctx = progress.contexts[key] ?? emptyContext();
  const platformId = progress.prefs.platformByGame[gameId] ?? null;
  const storyPos = progress.prefs.storyByGame[gameId];
  const [minutes, setMinutes] = useState<Budget | null>(null);
  const [ids, setIds] = useState<string[]>([]);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (!ready) return;
    const s = readSaved(gameId, ideas);
    if (s) { setMinutes(s.minutes); setIds(s.ids); setTried(true); }
  }, [ready]);

  function plan(m: Budget, avoid: string[] = []) {
    const next = buildPlan(ideas, { minutes: m, completed: ctx.completed, platformId, storyPos, avoid }).map((i) => i.id);
    setMinutes(m); setIds(next); setTried(true);
    writeSaved(gameId, next.length ? { minutes: m, ids: next, at: new Date().toISOString() } : null);
  }
  function clear() { setIds([]); setTried(false); setMinutes(null); writeSaved(gameId, null); }

  const items = ids.map((id) => ideas.find((i) => i.id === id)).filter((i): i is Idea => !!i);
  const doneCount = items.filter((i) => i.id in ctx.completed).length;
  const label = (id: string) => categories.find((c) => c.id === id)?.label ?? id;

  return (
    <section class="tonight panel" aria-labelledby="tonight-h">
      <h2 id="tonight-h" class="tonight-h">Tonight in {gameName}</h2>
      <p class="small muted">How long have you got? We'll put together a short plan of things you haven't done yet, spoiler-free.</p>
      <div class="nextup-times" role="group" aria-label="How long have you got?">
        {BUDGETS.map((b) => (
          <button key={b.minutes} type="button" class="btn btn-primary" aria-pressed={minutes === b.minutes} disabled={!ready} onClick={() => plan(b.minutes)}>{b.label}</button>
        ))}
      </div>
      <div aria-live="polite">
        {items.length > 0 && (
          <>
            <p class="hud-label plan-head">Tonight's plan · {planLength(items)} · {doneCount} of {items.length} done</p>
            <ol class="plan">
              {items.map((i) => {
                const done = i.id in ctx.completed;
                const fav = ctx.bookmarks.includes(i.id);
                const inputId = `plan-${i.slug}`;
                return (
                  <li key={i.id} class={`plan-item${done ? ' done' : ''}`}>
                    <input id={inputId} class="check" type="checkbox" checked={done} disabled={!ready || !canTrack}
                      onChange={(ev) => update((p) => setCompleted(p, key, i.id, (ev.target as HTMLInputElement).checked))} />
                    <div class="plan-main">
                      <label for={inputId} class="title">{i.title}</label>
                      <p class="small muted plan-meta">{label(i.category)} · {PLAY_TIME_LABEL[i.play!.time]}{i.where ? ` · ${i.where}` : ''}</p>
                      <p class="desc">{i.summary}</p>
                      <div class="idea-actions">
                        <a class="btn btn-quiet" href={`${base}${i.category}/#entry-${i.slug}`}>Open the guide<span class="sr-only">: {i.title}</span> →</a>
                        {canTrack && (
                          <button type="button" class="btn btn-quiet" aria-pressed={fav} disabled={!ready} onClick={() => update((p) => setBookmark(p, key, i.id, !fav))}>
                            {fav ? '★ Saved' : '☆ Save to favorites'}<span class="sr-only">: {i.title}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
            {!canTrack && <p class="small muted">Checking things off and saving favorites come with the full guide.{unlockHref && <> <a href={unlockHref}>What's in the full guide</a></>}</p>}
            <div class="idea-actions">
              <button type="button" class="btn btn-quiet" onClick={() => minutes && plan(minutes, ids)}>Shuffle the plan</button>
              <button type="button" class="btn btn-quiet" onClick={clear}>Clear</button>
            </div>
            {doneCount === items.length && <p class="small"><span class="stamp">Plan cleared</span> Nice session. Shuffle for more, or check the guide for something bigger.</p>}
          </>
        )}
        {tried && items.length === 0 && (
          <p class="empty">Nothing left that fits that amount of time. Try a longer slot, or untick something in the guide to see it again.</p>
        )}
      </div>
      <p class="small muted">
        {typeof storyPos === 'number'
          ? <>Only things up to Chapter {storyPos}. <a href={base}>Change your chapter</a></>
          : storyPos === undefined
            ? <>Tip: <a href={base}>tell the guide which chapter you're on</a> and plans skip anything you haven't reached.</>
            : null}
        {' '}Plans and ticks are saved on this device only.
      </p>
    </section>
  );
}
