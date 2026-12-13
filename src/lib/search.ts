/** Search over spoiler-safe fields only. Protected text is never passed in, so it can't leak into results. */
export interface SearchDoc {
  id: string;
  title: string;
  /** Shown under the result. */
  text: string;
  /** Extra spoiler-safe words to match on (steps, "Where", "Needs"…), never shown in results. */
  keywords?: string;
  url: string;
  kind: string;
  /** Game short title, for the Game filter. Absent for site pages. */
  game?: string;
  /** Guide entries only: the game id and the entry's chapter, so search can respect "Where are you in the story?". */
  gameId?: string;
  chapter?: number;
}

type Searchable = { title: string; text: string; keywords?: string };

export function normalize(s: string): string {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Words that say nothing about what the player is looking for ("how do I get the…"). */
const STOP = new Set(['a', 'an', 'the', 'of', 'to', 'in', 'on', 'at', 'for', 'and', 'or', 'how', 'where', 'what', 'which', 'do', 'does', 'i', 'is', 'are',
  'my', 'me', 'can', 'you', 'with', 'from', 'it', 'its', 'find', 'get', 'gta', 'vi', '6']);

/** Light English stemming: enough that "boats" finds "boat" and "diving" finds "dive". */
export function stem(w: string): string {
  if (w.length <= 3 || /^\d+$/.test(w)) return w;
  let s = w;
  if (s.endsWith('ies') && s.length > 4) s = `${s.slice(0, -3)}y`;
  else if (s.endsWith('ing') && s.length > 5) s = undouble(s.slice(0, -3));
  else if (s.endsWith('ed') && s.length > 4) s = undouble(s.slice(0, -2));
  else if (/(ss|sh|ch|x|z)es$/.test(s)) s = s.slice(0, -2);
  else if (s.endsWith('s') && !s.endsWith('ss') && !s.endsWith('us')) s = s.slice(0, -1);
  // "dive", "diving" and "dives" all become "div".
  if (s.endsWith('e') && s.length > 3) s = s.slice(0, -1);
  return s;
}
/** "shopping" → "shop", "stopped" → "stop". */
function undouble(base: string): string {
  return base.length >= 4 && /([bdfgklmnprt])\1$/.test(base) ? base.slice(0, -1) : base;
}

/**
 * Words players use for the same thing. Each group is matched as one word, so "scuba gear" also finds "diving equipment".
 * Keep groups tight: a loose synonym makes results noisy.
 */
const SYNONYMS: readonly string[][] = [
  ['scuba', 'dive', 'diving', 'diver', 'underwater', 'snorkel'],
  ['gear', 'equipment', 'kit'],
  ['car', 'vehicle', 'auto'],
  ['motorbike', 'motorcycle'],
  ['plane', 'aircraft', 'airplane'],
  ['helicopter', 'heli', 'chopper'],
  ['boat', 'watercraft', 'jetski'],
  ['gun', 'weapon', 'firearm'],
  ['money', 'cash', 'dollars'],
  ['heist', 'robbery', 'rob'],
  ['police', 'cop', 'cops'],
  ['achievement', 'trophy'],
  ['collectible', 'collectable'],
  ['easter', 'secret'],
  ['health', 'heal', 'healing'],
  ['clothes', 'outfit', 'clothing'],
  ['settings', 'options'],
  ['controls', 'buttons', 'controller'],
  ['mod', 'modify', 'modding', 'mods', 'tune', 'tuning', 'upgrade', 'customize', 'customise', 'customization'],
  ['nitrous', 'nos'],
  ['drift', 'drifting', 'slide', 'sliding', 'sideways'],
  ['race', 'racing', 'racer'],
];
const SYN = new Map<string, string[]>();
for (const g of SYNONYMS) {
  const stems = [...new Set(g.map(stem))];
  for (const s of stems) SYN.set(s, [...new Set([...(SYN.get(s) ?? []), ...stems])]);
}

/** The meaningful, stemmed words of a query (or of any text). */
export function terms(q: string): string[] {
  const all = normalize(q).split(' ').filter(Boolean);
  const kept = all.filter((w) => !STOP.has(w));
  return (kept.length ? kept : all).map(stem);
}

/** One edit apart (insert, delete, change or swap two neighbours). Used for typos in longer words only. */
function oneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

/** How well one query term matches a document's words: 3 exact, 2 same meaning, 1 partial word or typo, 0 none. */
function termScore(term: string, words: ReadonlySet<string>, partial: boolean): number {
  if (words.has(term)) return 3;
  if ((SYN.get(term) ?? []).some((s) => words.has(s))) return 2;
  for (const w of words) {
    if (partial && term.length >= 3 && w.startsWith(term)) return 1;
    if (term.length >= 5 && w.length >= 5 && oneEdit(term, w)) return 1;
  }
  return 0;
}

export interface Match<T> {
  doc: T;
  /** How many of the query's words this result matches. */
  matched: number;
  /** How many meaningful words the query had. */
  of: number;
  score: number;
}

const wordCache = new WeakMap<object, { title: Set<string>; all: Set<string> }>();
function wordsOf(d: Searchable) {
  let w = wordCache.get(d);
  if (!w) {
    const title = new Set(terms(d.title));
    w = { title, all: new Set([...title, ...terms(`${d.text} ${d.keywords ?? ''}`)]) };
    wordCache.set(d, w);
  }
  return w;
}

/**
 * Ranked matches, most relevant first. A result matches some or all of the query's words; words can match exactly,
 * by meaning (a small synonym list), by word ending ("boats"/"boat"), as the start of a word, or with one typo.
 * Results that match every word come first; `matched < of` marks a close match.
 */
export function searchRanked<T extends Searchable>(docs: readonly T[], query: string, limit = 50): Match<T>[] {
  const q = terms(query);
  if (!q.length) return [];
  // The last word may still be being typed, so it can match the start of a word; earlier words need 4+ letters for that.
  const partialAt = (i: number) => i === q.length - 1 || q[i]!.length >= 4;
  const need = q.length <= 2 ? 1 : Math.ceil(q.length / 2);
  const out: Match<T>[] = [];
  for (const d of docs) {
    const { title, all } = wordsOf(d);
    let matched = 0, score = 0;
    q.forEach((t, i) => {
      const s = termScore(t, all, partialAt(i));
      if (!s) return;
      matched++;
      score += s + (termScore(t, title, partialAt(i)) ? 2 : 0);
    });
    if (matched < need) continue;
    out.push({ doc: d, matched, of: q.length, score: matched * 100 + score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Results that match every word of the query. Title matches rank first. */
export function search<T extends Searchable>(docs: readonly T[], query: string, limit = 50): T[] {
  return searchRanked(docs, query, Number.MAX_SAFE_INTEGER).filter((m) => m.matched === m.of).slice(0, limit).map((m) => m.doc);
}

/** Every match split into those with all the words and close matches with only some, each capped. */
export function searchSplit<T extends Searchable>(docs: readonly T[], query: string, limit = 30, closeLimit = 8): { exact: T[]; close: T[] } {
  const all = searchRanked(docs, query, Number.MAX_SAFE_INTEGER);
  return {
    exact: all.filter((m) => m.matched === m.of).slice(0, limit).map((m) => m.doc),
    close: all.filter((m) => m.matched < m.of).slice(0, closeLimit).map((m) => m.doc),
  };
}

/**
 * A spelling suggestion: each query word that matches nothing is swapped for the nearest word in the titles
 * ("scubba" → "scuba"). Returns null when there's nothing better to offer.
 */
export function didYouMean(docs: readonly Searchable[], query: string): string | null {
  const vocab = new Map<string, string>();
  for (const d of docs) for (const w of normalize(d.title).split(' ')) if (w.length >= 3 && !vocab.has(stem(w))) vocab.set(stem(w), w);
  const allWords = new Set<string>();
  for (const d of docs) for (const w of wordsOf(d).all) allWords.add(w);
  const raw = normalize(query).split(' ').filter(Boolean);
  let changed = false;
  const fixed = raw.map((w) => {
    const t = stem(w);
    if (STOP.has(w) || w.length < 4 || allWords.has(t) || (SYN.get(t) ?? []).some((s) => allWords.has(s))) return w;
    let best: string | null = null, bestD = 3;
    for (const [s, word] of vocab) {
      const dist = editDistance(t, s, bestD);
      if (dist < bestD) { best = word; bestD = dist; }
    }
    if (best && bestD <= (t.length >= 7 ? 2 : 1)) { changed = true; return best; }
    return w;
  });
  return changed ? fixed.join(' ') : null;
}

/** Levenshtein distance, giving up once it exceeds `max`. */
function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) >= max) return max;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]!);
    }
    if (rowMin >= max) return max;
    prev = cur;
  }
  return prev[b.length]!;
}
