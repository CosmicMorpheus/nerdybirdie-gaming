import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { didYouMean, searchSplit, type SearchDoc } from '../lib/search';
import { isLaterChapter } from '../lib/story';
import { useProgress } from './useProgress';
import './tracker.css';

/** Guide sections offered as places to browse, from the search index's own "Guide section" docs. */
const sectionOf = (d: SearchDoc) => d.url.match(/\/games\/([^/]+)\/guides\/([^/#]+)\//)?.slice(1, 3).join('/') ?? null;

/**
 * Site search over a spoiler-safe index (titles, safe summaries and the card text that's never hidden).
 * Tolerant: word endings, a few same-meaning words, partial words and small typos; close matches when no result has every word.
 */
export default function SiteSearch({ indexUrl, discordUrl }: { indexUrl: string; discordUrl?: string }) {
  const [docs, setDocs] = useState<SearchDoc[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState('');
  const [game, setGame] = useState('all');
  const [kind, setKind] = useState('all');
  const input = useRef<HTMLInputElement>(null);
  // Guide entries from chapters the player hasn't reached stay out of results unless they ask ("Where are you in the story?").
  const { progress } = useProgress();
  const [showLater, setShowLater] = useState(false);
  const later = (d: SearchDoc) => !!d.gameId && isLaterChapter(d.chapter, progress.prefs.storyByGame[d.gameId]);

  useEffect(() => {
    const initial = new URLSearchParams(location.search).get('q') ?? '';
    setQ(initial);
    input.current?.focus();
    fetch(indexUrl).then((r) => (r.ok ? r.json() : Promise.reject())).then(setDocs).catch(() => setFailed(true));
  }, []);

  const setQuery = (v: string) => {
    setQ(v);
    history.replaceState(null, '', v ? `?q=${encodeURIComponent(v)}` : location.pathname);
  };

  const gamesList = useMemo(() => [...new Set((docs ?? []).map((d) => d.game).filter((g): g is string => !!g))], [docs]);
  const kinds = useMemo(() => [...new Set((docs ?? []).filter((d) => game === 'all' || d.game === game).map((d) => d.kind))].sort(), [docs, game]);
  const filtered = useMemo(() => (docs ?? []).filter((d) => (game === 'all' || d.game === game) && (kind === 'all' || d.kind === kind)), [docs, game, kind]);
  const { exact, close: closeAll } = useMemo(() => (docs ? searchSplit(filtered.filter((d) => showLater || !later(d)), q, 30, 8) : { exact: [], close: [] }),
    [filtered, q, showLater, progress]);
  const hidden = useMemo(() => {
    if (!docs || showLater) return { all: 0, exact: 0 };
    const s = searchSplit(filtered.filter(later), q, 500, 500);
    return { all: s.exact.length + s.close.length, exact: s.exact.length };
  }, [filtered, q, showLater, progress]);
  // Count what the player would get back: the full matches if there are any, otherwise the close ones.
  const hiddenLater = hidden.exact || hidden.all;
  // When the real matches are only hidden by "Where are you in the story?", loose matches would mislead: the note says where they went.
  const close = !exact.length && hidden.exact > 0 ? [] : closeAll;
  const suggestion = useMemo(() => (docs && q.trim() ? didYouMean(filtered, q) : null), [filtered, q]);
  const sections = useMemo(() => (docs ?? []).filter((d) => d.kind === 'Guide section' && (game === 'all' || d.game === game)), [docs, game]);
  // Sections the results come from, so a player can browse around what they found.
  const related = useMemo(() => {
    const keys = new Set([...exact, ...close].map(sectionOf).filter(Boolean));
    return sections.filter((s) => keys.has(sectionOf(s))).slice(0, 6);
  }, [exact, close, sections]);
  const sectionLabel = (s: SearchDoc) => s.title.replace(/ \(.*guide section\)$/, '');
  const has = q.trim() !== '' && !!docs;
  const total = exact.length + close.length;

  const resultList = (list: SearchDoc[]) => (
    <ul class="results">
      {list.map((r) => (
        <li key={r.id}><a href={r.url}><span class="tag">{r.kind}</span> <strong>{r.title}</strong></a><p class="muted small">{r.text}</p></li>
      ))}
    </ul>
  );
  const browse = (label: string, list: SearchDoc[]) => list.length > 0 && (
    <nav class="search-browse" aria-label={label}>
      <p class="small muted">{label}</p>
      <ul class="chip-row">{list.map((s) => <li key={s.id}><a class="chip" href={s.url}>{sectionLabel(s)}</a></li>)}</ul>
    </nav>
  );
  const community = (lead: string) => discordUrl && (
    <p class="small search-community">{lead}{' '}
      <a href={discordUrl} target="_blank" rel="noopener noreferrer">Ask the community on the COZMC Discord<span class="sr-only"> (opens in a new tab)</span></a>
      {' '}(free to join), or <a href="/corrections/#report">tell us what's missing</a>.
    </p>
  );

  return (
    <div class="tracker">
      <form role="search" onSubmit={(e) => e.preventDefault()}>
        <label class="search-field">
          <span class="sr-only">Search the site</span>
          <input ref={input} type="search" value={q} placeholder="Search guides and trackers, e.g. scuba gear"
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)} />
        </label>
        {docs && (
          <div class="toolbar filters search-filters">
            {gamesList.length > 0 && (
              <label class="field-label compact">Game
                <select value={game} onChange={(e) => { setGame((e.target as HTMLSelectElement).value); setKind('all'); }}>
                  <option value="all">All games</option>
                  {gamesList.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </label>
            )}
            <label class="field-label compact">Type
              <select value={kind} onChange={(e) => setKind((e.target as HTMLSelectElement).value)}>
                <option value="all">Everything</option>
                {kinds.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </label>
          </div>
        )}
      </form>
      {failed && <p class="notice error">Search couldn't load. Check your connection and reload.</p>}
      <p class="sr-only" aria-live="polite">{has ? (exact.length ? `${exact.length} results` : close.length ? `No exact results. ${close.length} close matches` : 'No results') : ''}</p>
      {!q.trim() && docs && browse('Or browse a guide section', sections.slice(0, 10))}
      {has && suggestion && (
        <p class="did-you-mean">Did you mean <button type="button" class="linkish" onClick={() => setQuery(suggestion)}>{suggestion}</button>?</p>
      )}
      {has && exact.length > 0 && resultList(exact)}
      {has && close.length > 0 && (
        <section class="close-matches" aria-labelledby="close-h">
          <h2 id="close-h" class="h-small">{exact.length ? 'Also related' : `No result has every word of “${q.trim()}”. Closest matches:`}</h2>
          {resultList(close)}
        </section>
      )}
      {has && total > 0 && browse('Related guide sections', related)}
      {has && total > 0 && community('Still stuck?')}
      {has && total === 0 && hiddenLater === 0 && (
        <div class="empty search-empty" role="status">
          <p><strong>Nothing we've published matches “{q.trim()}”.</strong></p>
          <p class="small">That doesn't mean it isn't in the game: we only publish what we've checked against sources, so it may not be covered yet.
            Try fewer words or a different word{game !== 'all' || kind !== 'all' ? ', or set Game and Type back to everything' : ''}.</p>
          {browse('Browse a guide section instead', sections.slice(0, 10))}
          {community('Need a hand?')}
        </div>
      )}
      {has && hiddenLater > 0 && (
        <div class="notice later-note" role="status">
          <p>{hiddenLater} more {hiddenLater === 1 ? 'result is' : 'results are'} from story chapters you haven't reached, so {hiddenLater === 1 ? "it's" : "they're"} hidden.</p>
          <button type="button" class="linkish" onClick={() => setShowLater(true)}>Show {hiddenLater === 1 ? 'it' : 'them'} anyway</button>
        </div>
      )}
    </div>
  );
}
