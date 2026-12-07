import { describe, expect, it } from 'vitest';
import { candidates, fitsTime, lastVerified, pickNext, type Suggestable } from '../../src/lib/suggest';

const ideas: Suggestable[] = [
  { id: 'a', play: { time: 'quick', moods: ['chill'] } },
  { id: 'b', play: { time: 'hour', moods: ['chaos', 'challenge'] } },
  { id: 'c', play: { time: 'long', moods: ['explore'] } },
  { id: 'd', play: { time: 'quick', moods: ['chaos'] }, platformIds: ['ps5'] },
  { id: 'e' }, // no play tag: never suggested
];
const none = {};

describe('What should I do next?', () => {
  it('an hour fits quick and hour ideas; 15 minutes fits only quick; random fits all', () => {
    expect(fitsTime('quick', 'hour')).toBe(true);
    expect(fitsTime('long', 'hour')).toBe(false);
    expect(fitsTime('hour', 'quick')).toBe(false);
    expect(fitsTime('long', 'any')).toBe(true);
  });
  it('filters by time, mood, completion and platform, and skips untagged entries', () => {
    expect(candidates(ideas, { time: 'any', mood: null, completed: none }).map((i) => i.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(candidates(ideas, { time: 'quick', mood: 'chaos', completed: none }).map((i) => i.id)).toEqual(['d']);
    expect(candidates(ideas, { time: 'quick', mood: 'chaos', completed: none, platformId: 'xbox-series' })).toEqual([]);
    expect(candidates(ideas, { time: 'quick', mood: null, completed: { a: 1 } }).map((i) => i.id)).toEqual(['d']);
  });
  it('prefers hour-long ideas when you have an hour', () => {
    for (const r of [0, 0.5, 0.99]) expect(pickNext(ideas, { time: 'hour', mood: null, completed: none, random: () => r })?.id).toBe('b');
  });
  it('falls back to quick ideas when no hour-long idea is left', () => {
    expect(pickNext(ideas, { time: 'hour', mood: null, completed: { b: 1 }, platformId: 'xbox-series', random: () => 0 })?.id).toBe('a');
  });
  it('"Another idea" moves on from recent picks while anything else fits', () => {
    expect(pickNext(ideas, { time: 'quick', mood: null, completed: none, recent: ['a'], random: () => 0 })?.id).toBe('d');
    // Everything recent: still suggests something rather than nothing.
    expect(pickNext(ideas, { time: 'quick', mood: null, completed: none, recent: ['a', 'd'], random: () => 0 })?.id).toBe('a');
  });
  it('returns null when nothing fits, never a guess', () => {
    expect(pickNext(ideas, { time: 'quick', mood: 'spooky', completed: none })).toBeNull();
    expect(pickNext([], { time: 'any', mood: null, completed: none })).toBeNull();
  });
  it('random() of 1 stays in range', () => {
    expect(pickNext(ideas, { time: 'any', mood: null, completed: none, random: () => 1 })).not.toBeNull();
  });
  it('last verified is the newest source check date', () => {
    expect(lastVerified([{ checkedAt: '2026-11-24' }, { checkedAt: '2026-12-07' }, { checkedAt: '2026-12-01' }])).toBe('2026-12-07');
    expect(lastVerified([])).toBeNull();
  });
});
