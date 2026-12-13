import type { PlayTime } from './content/schema';
import { candidates, type Suggestable } from './suggest';
import type { StoryPos } from './story';

/** Rough minutes per play-time tag, used only to fill a plan. "A longer project" counts as about two hours. */
export const PLAY_MINUTES: Record<PlayTime, number> = { quick: 15, hour: 60, long: 120 };

/** How long the player has tonight. */
export type Budget = 30 | 60 | 180;
export const BUDGETS: { minutes: Budget; label: string }[] = [
  { minutes: 30, label: '30 minutes' },
  { minutes: 60, label: 'About an hour' },
  { minutes: 180, label: 'An evening' },
];
export const MAX_PLAN = 3;

export interface PlanOptions {
  minutes: Budget;
  completed: Record<string, unknown>;
  platformId?: string | null;
  storyPos?: StoryPos;
  /** Ids to avoid (the previous plan), so "Shuffle" gives something new while anything else fits. */
  avoid?: readonly string[];
  random?: () => number;
}

/**
 * Tonight's plan: up to three ideas whose rough times add up to no more than the time the player has, from
 * different sections where possible. Uses the same rules as "What should I do next?": never something already
 * checked off, nothing for the other console, nothing past the player's chapter.
 */
export function buildPlan<T extends Suggestable & { category: string }>(items: readonly T[], o: PlanOptions): T[] {
  const random = o.random ?? Math.random;
  const pool = candidates(items, { time: 'any', mood: null, completed: o.completed, platformId: o.platformId, storyPos: o.storyPos })
    .filter((e) => PLAY_MINUTES[e.play!.time] <= o.minutes);
  // Shuffle (Fisher–Yates), then put ideas from the previous plan last.
  const order = [...pool];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const avoid = new Set(o.avoid ?? []);
  // With an evening free, bigger activities go first so the plan fills the time; shorter slots stay a random mix.
  const size = (e: T) => (o.minutes >= 180 ? -PLAY_MINUTES[e.play!.time] : 0);
  order.sort((a, b) => Number(avoid.has(a.id)) - Number(avoid.has(b.id)) || size(a) - size(b));

  const plan: T[] = [];
  let used = 0;
  const take = (sameSectionOk: boolean) => {
    for (const e of order) {
      if (plan.length >= MAX_PLAN) return;
      if (plan.includes(e)) continue;
      if (!sameSectionOk && plan.some((p) => p.category === e.category)) continue;
      const m = PLAY_MINUTES[e.play!.time];
      if (used + m > o.minutes) continue;
      plan.push(e);
      used += m;
    }
  };
  take(false); // variety first
  take(true); // then fill any time that's left
  return plan;
}

/** "About 45 minutes", "About 2 hours". */
export function planLength(items: readonly Suggestable[]): string {
  const m = items.reduce((n, e) => n + (e.play ? PLAY_MINUTES[e.play.time] : 0), 0);
  if (m < 60) return `About ${m} minutes`;
  const h = Math.round((m / 60) * 2) / 2;
  return `About ${h} hour${h === 1 ? '' : 's'}`;
}
