import { describe, expect, it } from 'vitest';
import { isLaterChapter, isStoryPos, storyPosLabel } from '../../src/lib/story';
import { emptyProgress, migrate, setPrefs } from '../../src/lib/progress/model';
import { mergeGuestIntoAccount, syncMerge } from '../../src/lib/progress/merge';
import { candidates } from '../../src/lib/suggest';

describe('"Where are you in the story?"', () => {
  it('accepts chapters 1–20, "done" and "all"; rejects anything else', () => {
    for (const v of [1, 5, 20, 'done', 'all']) expect(isStoryPos(v)).toBe(true);
    for (const v of [0, -1, 2.5, 21, '3', null, undefined, {}, 'finished']) expect(isStoryPos(v)).toBe(false);
  });
  it('hides only entries from a later chapter, and only when a chapter is chosen', () => {
    expect(isLaterChapter(3, 2)).toBe(true);
    expect(isLaterChapter(2, 2)).toBe(false);
    expect(isLaterChapter(null, 1)).toBe(false); // no chapter: never hidden
    expect(isLaterChapter(5, 'done')).toBe(false);
    expect(isLaterChapter(5, 'all')).toBe(false);
    expect(isLaterChapter(5, undefined)).toBe(false); // not answered yet: everything shows, as before
  });
  it('labels the answer', () => {
    expect(storyPosLabel(3)).toBe('Up to Chapter 3');
    expect(storyPosLabel('done')).toBe('Finished the story');
    expect(storyPosLabel('all')).toBe('Showing every chapter');
  });
  it('is saved with the progress: kept by migrate when valid, dropped one by one when not', () => {
    const p = setPrefs(emptyProgress(), { storyByGame: { 'gta-vi': 3 } });
    expect(p.prefs.storyByGame).toEqual({ 'gta-vi': 3 });
    const m = migrate({ ...JSON.parse(JSON.stringify(p)), prefs: { ...p.prefs, storyByGame: { 'gta-vi': 3, other: 'done', 'Bad Id': 2, x: 99, y: 'soon' } } });
    expect(m.ok && m.progress.prefs.storyByGame).toEqual({ 'gta-vi': 3, other: 'done' });
    // Data saved before the setting existed still loads, with no answer.
    const old = migrate({ schemaVersion: 2, contexts: {}, prefs: { spoilerMode: 'safe', platformByGame: {} } });
    expect(old.ok && old.progress.prefs.storyByGame).toEqual({});
  });
  it('setPrefs keeps other games\' answers', () => {
    const p = setPrefs(setPrefs(emptyProgress(), { storyByGame: { a: 2 } }), { storyByGame: { b: 'done' } });
    expect(p.prefs.storyByGame).toEqual({ a: 2, b: 'done' });
  });
  it('survives sync and the guest-to-account merge', () => {
    const a = setPrefs(emptyProgress(), { storyByGame: { a: 2 } }, new Date('2026-12-01T00:00:00Z'));
    const b = setPrefs(emptyProgress(), { storyByGame: { b: 4 } }, new Date('2026-12-02T00:00:00Z'));
    expect(syncMerge(a, b).prefs.storyByGame).toEqual({ a: 2, b: 4 });
    expect(mergeGuestIntoAccount(b, a).merged.prefs.storyByGame).toEqual({ a: 2, b: 4 });
  });
  it('"What should I do next?" skips ideas from later chapters', () => {
    const ideas = [{ id: 'x', play: { time: 'quick' as const, moods: [] }, chapter: 4 }, { id: 'y', play: { time: 'quick' as const, moods: [] }, chapter: null }];
    expect(candidates(ideas, { time: 'any', mood: null, completed: {}, storyPos: 2 }).map((i) => i.id)).toEqual(['y']);
    expect(candidates(ideas, { time: 'any', mood: null, completed: {}, storyPos: 'done' }).map((i) => i.id)).toEqual(['x', 'y']);
  });
});
