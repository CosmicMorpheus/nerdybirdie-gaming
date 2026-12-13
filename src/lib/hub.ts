import type { StoryPos } from './story';

/** Progress id for one finale-prep tick, saved with the guide ticks (e.g. "gta-vi:check:ending-savings"). */
export const checkId = (gameId: string, id: string) => `${gameId}:check:ending-${id}`;

/** True once the player has said they've reached `from` (or finished, or chose to see every chapter). */
export function prepUnlocked(pos: StoryPos | undefined, from: number): boolean {
  return pos === 'done' || pos === 'all' || (typeof pos === 'number' && pos >= from);
}

/** Updates newer than the last one seen; on a first visit (nothing seen), just the latest one. */
export function newSince<T extends { date: string }>(updates: readonly T[], seen: string | null): { list: T[]; first: boolean } {
  const valid = seen && /^\d{4}-\d{2}-\d{2}$/.test(seen) ? seen : null;
  return { list: valid ? updates.filter((u) => u.date > valid) : updates.slice(0, 1), first: !valid };
}
