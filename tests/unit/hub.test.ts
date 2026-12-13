import { describe, expect, it } from 'vitest';
import { checkId, newSince, prepUnlocked } from '../../src/lib/hub';
import { migrate, setCompleted, emptyProgress, contextKey } from '../../src/lib/progress/model';

describe('My Progress hub', () => {
  it('finale prep opens only once the player says they reached that chapter', () => {
    expect(prepUnlocked(undefined, 5)).toBe(false); // not answered: stay spoiler-safe
    expect(prepUnlocked(4, 5)).toBe(false);
    expect(prepUnlocked(5, 5)).toBe(true);
    expect(prepUnlocked('done', 5)).toBe(true);
    expect(prepUnlocked('all', 5)).toBe(true);
  });
  it('prep ticks are ordinary progress ids, so they survive save, backup and import', () => {
    const id = checkId('gta-vi', 'savings');
    expect(id).toBe('gta-vi:check:ending-savings');
    const p = setCompleted(emptyProgress(), contextKey('gta-vi', 'guides'), id, true);
    const m = migrate(JSON.parse(JSON.stringify(p)));
    expect(m.ok && id in m.progress.contexts['gta-vi|guides']!.completed).toBe(true);
  });
  it('"new since your last visit" lists newer updates; a first visit shows only the latest', () => {
    const ups = [{ date: '2026-12-13' }, { date: '2026-12-07' }, { date: '2026-11-30' }];
    expect(newSince(ups, null)).toEqual({ list: [ups[0]], first: true });
    expect(newSince(ups, 'garbage')).toEqual({ list: [ups[0]], first: true });
    expect(newSince(ups, '2026-12-01')).toEqual({ list: ups.slice(0, 2), first: false });
    expect(newSince(ups, '2026-12-13')).toEqual({ list: [], first: false });
  });
});
