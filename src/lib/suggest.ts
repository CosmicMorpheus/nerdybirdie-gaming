import type { Mood, PlayTime } from './content/schema';
import { isLaterChapter, type StoryPos } from './story';

/** What the "What should I do next?" picker needs from an entry. Spoiler-free fields only. */
export interface Suggestable {
  id: string;
  play?: { time: PlayTime; moods: Mood[] };
  /** Only some platforms; absent = every platform. */
  platformIds?: string[];
  /** The chapter it belongs to, if any: skipped while the player hasn't reached it. */
  chapter?: number | null;
}

/** "I have 15 minutes", "I have an hour", or "Give me something random" (any length). */
export type TimeChoice = 'quick' | 'hour' | 'any';

export interface PickOptions {
  time: TimeChoice;
  /** null = any mood */
  mood: Mood | null;
  /** Checked-off entry ids: never suggested. */
  completed: Record<string, unknown>;
  /** Recently suggested ids, skipped while anything else fits, so "Another idea" moves on. */
  recent?: readonly string[];
  /** The player's console, if known. Platform-only entries for other consoles are skipped. */
  platformId?: string | null;
  /** "Where are you in the story?" (lib/story): ideas from later chapters are skipped. */
  storyPos?: StoryPos;
  /** Injected for tests; defaults to Math.random. */
  random?: () => number;
}

/** Which play times fit the time the player has. With an hour free, 15-minute ideas fit too. */
export function fitsTime(t: PlayTime, choice: TimeChoice): boolean {
  if (choice === 'any') return true;
  if (choice === 'quick') return t === 'quick';
  return t === 'quick' || t === 'hour';
}

/** Everything that could be suggested for these choices, ignoring the "recent" list. */
export function candidates<T extends Suggestable>(items: readonly T[], o: Omit<PickOptions, 'recent' | 'random'>): T[] {
  return items.filter((e) =>
    e.play
    && !(e.id in o.completed)
    && fitsTime(e.play.time, o.time)
    && (o.mood === null || e.play.moods.includes(o.mood))
    && (!e.platformIds || !o.platformId || e.platformIds.includes(o.platformId))
    && !isLaterChapter(e.chapter, o.storyPos));
}

/**
 * Pick one idea. With an hour free, hour-long ideas are preferred over 15-minute ones (they fit the time better).
 * Returns null when nothing fits, so the UI can say so instead of guessing.
 */
export function pickNext<T extends Suggestable>(items: readonly T[], o: PickOptions): T | null {
  const random = o.random ?? Math.random;
  let pool = candidates(items, o);
  if (!pool.length) return null;
  if (o.time === 'hour') {
    const exact = pool.filter((e) => e.play!.time === 'hour');
    if (exact.length) pool = exact;
  }
  const fresh = pool.filter((e) => !(o.recent ?? []).includes(e.id));
  const from = fresh.length ? fresh : pool;
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))]!;
}

/** The most recent date any source was checked: shown as "Last verified". */
export function lastVerified(sources: readonly { checkedAt: string }[]): string | null {
  return sources.reduce<string | null>((max, s) => (max === null || s.checkedAt > max ? s.checkedAt : max), null);
}
