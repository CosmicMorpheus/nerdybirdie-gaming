import { describe, expect, it } from 'vitest';
import { buildPlan, planLength, PLAY_MINUTES } from '../../src/lib/plan';
import type { Suggestable } from '../../src/lib/suggest';

type Idea = Suggestable & { category: string };

const idea = (id: string, time: 'quick' | 'hour' | 'long', category: string, extra: Partial<Idea> = {}): Idea => ({ id, category, play: { time, moods: [] }, ...extra });
const ideas: Idea[] = [
  idea('q1', 'quick', 'fun'), idea('q2', 'quick', 'fun'), idea('q3', 'quick', 'secrets'), idea('q4', 'quick', 'tips'),
  idea('h1', 'hour', 'side-missions'), idea('h2', 'hour', 'money'), idea('l1', 'long', 'collectibles'),
  idea('later', 'quick', 'secrets', { chapter: 4 }), idea('ps', 'quick', 'fun', { platformIds: ['ps5'] }),
  { id: 'untagged', category: 'tips' },
];
const minutes = (plan: Idea[]) => plan.reduce((n, e) => n + PLAY_MINUTES[e.play!.time], 0);
const seeds = [0, 0.13, 0.37, 0.5, 0.71, 0.99];

describe('Tonight plan', () => {
  it('never goes over the time the player has, and holds at most three ideas', () => {
    for (const m of [30, 60, 180] as const) for (const r of seeds) {
      const plan = buildPlan(ideas, { minutes: m, completed: {}, random: () => r });
      expect(plan.length).toBeGreaterThan(0);
      expect(plan.length).toBeLessThanOrEqual(3);
      expect(minutes(plan)).toBeLessThanOrEqual(m);
    }
  });
  it('30 minutes means two 15-minute ideas', () => {
    for (const r of seeds) expect(buildPlan(ideas, { minutes: 30, completed: {}, random: () => r }).map((e) => e.play!.time)).toEqual(['quick', 'quick']);
  });
  it('an evening starts with the bigger activities, so the plan fills the time', () => {
    for (const r of seeds) {
      const plan = buildPlan(ideas, { minutes: 180, completed: {}, random: () => r });
      expect(minutes(plan)).toBeGreaterThanOrEqual(120);
      expect(plan[0]!.play!.time).toBe('long');
    }
  });
  it('prefers different sections', () => {
    for (const r of seeds) {
      const plan = buildPlan(ideas, { minutes: 30, completed: {}, random: () => r });
      expect(new Set(plan.map((e) => e.category)).size).toBe(plan.length);
    }
  });
  it('skips done ideas, the other console, later chapters and untagged entries', () => {
    const all = new Set<string>();
    for (const r of seeds) for (const e of buildPlan(ideas, { minutes: 180, completed: { q1: 1 }, platformId: 'xbox-series', storyPos: 2, random: () => r })) all.add(e.id);
    for (const id of ['q1', 'ps', 'later', 'untagged']) expect(all.has(id)).toBe(false);
  });
  it('shuffle moves on from the previous plan while anything else fits', () => {
    const first = buildPlan(ideas, { minutes: 30, completed: {}, random: () => 0 }).map((e) => e.id);
    const next = buildPlan(ideas, { minutes: 30, completed: {}, avoid: first, random: () => 0 }).map((e) => e.id);
    expect(next.some((id) => first.includes(id))).toBe(false);
  });
  it('returns an empty plan when nothing fits', () => {
    expect(buildPlan([idea('l', 'long', 'x')], { minutes: 60, completed: {} })).toEqual([]);
  });
  it('describes the length', () => {
    expect(planLength([idea('a', 'quick', 'x'), idea('b', 'quick', 'y')])).toBe('About 30 minutes');
    expect(planLength([idea('a', 'hour', 'x')])).toBe('About 1 hour');
    expect(planLength([idea('a', 'long', 'x'), idea('b', 'hour', 'y')])).toBe('About 3 hours');
  });
});
