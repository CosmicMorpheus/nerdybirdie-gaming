import { useMemo, useState } from 'preact/hooks';
import { MOOD_LABEL, PLAY_TIME_LABEL, type Mood, type PublicEntry } from '../lib/content/schema';
import { contextKey, emptyContext, setBookmark } from '../lib/progress/model';
import { GUIDES_CONTEXT } from '../lib/progress/contexts';
import { candidates, pickNext, type TimeChoice } from '../lib/suggest';
import { useProgress } from './useProgress';
import { useCanTrack } from './useOwnership';
import './tracker.css';

type Idea = Pick<PublicEntry, 'id' | 'slug' | 'category' | 'title' | 'summary' | 'where' | 'needs' | 'reward' | 'play' | 'platformIds' | 'spoilerLevel' | 'chapter'>;
interface Props {
  gameId: string;
  /** Spoiler-free fields of entries that have a `play` tag. */
  ideas: Idea[];
  categories: { id: string; label: string }[];
  /** Guides base path, e.g. /games/gta-vi/guides/ */
  base: string;
  /** Smaller heading level when embedded under another h2. */
  compact?: boolean;
  /** Paywall builds only: favorites need the full guide. */
  trackingNeedsGuide?: boolean;
}

const TIMES: { id: TimeChoice; label: string }[] = [
  { id: 'quick', label: 'I have 15 minutes' },
  { id: 'hour', label: 'I have an hour' },
  { id: 'any', label: 'Give me something random' },
];

/**
 * "What should I do next?": pick a time and (optionally) a mood, get one idea you haven't checked off.
 * Uses only spoiler-free fields, skips finished entries and remembers nothing beyond the existing favorites.
 */
export default function NextUp({ gameId, ideas, categories, base, compact, trackingNeedsGuide = false }: Props) {
  const canTrack = useCanTrack(gameId, trackingNeedsGuide);
  const state = useProgress();
  const { progress, update, ready } = state;
  const key = contextKey(gameId, GUIDES_CONTEXT);
  const ctx = progress.contexts[key] ?? emptyContext();
  const platformId = progress.prefs.platformByGame[gameId] ?? null;
  const storyPos = progress.prefs.storyByGame[gameId];
  const [time, setTime] = useState<TimeChoice | null>(null);
  const [mood, setMood] = useState<Mood | null>(null);
  const [pick, setPick] = useState<Idea | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [tried, setTried] = useState(false);

  const moods = useMemo(() => (Object.keys(MOOD_LABEL) as Mood[]).filter((m) => ideas.some((i) => i.play?.moods.includes(m))), [ideas]);
  const label = (id: string) => categories.find((c) => c.id === id)?.label ?? id;

  function suggest(t: TimeChoice, m: Mood | null) {
    setTime(t);
    setTried(true);
    const next = pickNext(ideas, { time: t, mood: m, completed: ctx.completed, recent, platformId, storyPos });
    setPick(next);
    if (next) setRecent((r) => [next.id, ...r.filter((x) => x !== next.id)].slice(0, 8));
  }
  const left = time ? candidates(ideas, { time, mood, completed: ctx.completed, platformId, storyPos }).length : null;
  const fav = pick ? ctx.bookmarks.includes(pick.id) : false;
  const H = compact ? 'h3' : 'h2';

  return (
    <section class="nextup panel" aria-labelledby="nextup-h">
      <H id="nextup-h" class="nextup-h">What should I do next?</H>
      <p class="small muted">Pick how long you've got. We'll suggest something you haven't checked off yet, spoiler-free.{typeof storyPos === 'number' ? ` Only ideas up to Chapter ${storyPos}.` : ''}</p>
      <div class="nextup-times" role="group" aria-label="How much time do you have?">
        {TIMES.map((t) => (
          <button key={t.id} type="button" class={`btn ${t.id === 'any' ? 'btn-quiet' : 'btn-primary'}`} aria-pressed={time === t.id}
            disabled={!ready} onClick={() => suggest(t.id, mood)}>{t.label}</button>
        ))}
      </div>
      {moods.length > 0 && (
        <div class="nextup-moods" role="group" aria-label="In the mood for">
          <span class="small muted">In the mood for:</span>
          <button type="button" class="chip" aria-pressed={mood === null} onClick={() => { setMood(null); if (time) suggest(time, null); }}>Anything</button>
          {moods.map((m) => (
            <button key={m} type="button" class="chip" aria-pressed={mood === m} onClick={() => { setMood(m); if (time) suggest(time, m); }}>{MOOD_LABEL[m]}</button>
          ))}
        </div>
      )}
      <div aria-live="polite">
        {pick ? (
          <article class="idea">
            <p class="hud-label">{label(pick.category)} · {PLAY_TIME_LABEL[pick.play!.time]}</p>
            <h3 class="idea-title">{pick.title}</h3>
            <p class="desc">{pick.summary}</p>
            {(pick.where || pick.needs?.length || pick.reward) && (
              <dl class="card-keys">
                {pick.where && <div><dt>Where</dt><dd>{pick.where}</dd></div>}
                {pick.needs?.length ? <div><dt>Needs</dt><dd>{pick.needs.join(' · ')}</dd></div> : null}
                {pick.reward && <div><dt>Reward</dt><dd>{pick.reward}</dd></div>}
              </dl>
            )}
            {pick.spoilerLevel !== 'none' && <p class="small muted">The guide has spoiler details for this one; they stay hidden until you choose to reveal them.</p>}
            <div class="idea-actions">
              <a class="btn btn-primary" href={`${base}${pick.category}/#entry-${pick.slug}`}>Open the guide →</a>
              <button type="button" class="btn btn-quiet" onClick={() => time && suggest(time, mood)}>Another idea</button>
              {canTrack && (
                <button type="button" class="btn btn-quiet" aria-pressed={fav} onClick={() => update((p) => setBookmark(p, key, pick.id, !fav))}>
                  {fav ? '★ Saved to favorites' : '☆ Save to favorites'}
                </button>
              )}
            </div>
            {left !== null && <p class="small muted">{left} idea{left === 1 ? '' : 's'} fit{left === 1 ? 's' : ''} right now.</p>}
          </article>
        ) : tried && (
          <p class="empty">Nothing left that fits{mood ? ` "${MOOD_LABEL[mood]}"` : ''} for that amount of time. Try another mood or time, or untick something to see it again.</p>
        )}
      </div>
    </section>
  );
}
