import { describe, expect, it } from 'vitest';
import { displayText, modeAllows } from '../../src/lib/spoilers';
import { didYouMean, search, searchSplit, stem, terms } from '../../src/lib/search';

const o = { id: 'gta-vi:x', safeTitle: 'Hidden objective', safeSummary: 'Hidden in spoiler-free mode.', spoilerLevel: 'major' as const, hasProtected: true };
const prot = { 'gta-vi:x': { title: 'SECRET', summary: 'SECRET SUMMARY' } };

describe('spoilers', () => {
  it('mode thresholds', () => {
    expect(modeAllows('none', 'safe')).toBe(true);
    expect(modeAllows('minor', 'safe')).toBe(false);
    expect(modeAllows('minor', 'minor')).toBe(true);
    expect(modeAllows('major', 'minor')).toBe(false);
    expect(modeAllows('major', 'all')).toBe(true);
  });
  it('safe by default, even when protected text is already loaded', () => {
    expect(displayText(o, 'safe', new Set(), prot)).toEqual({ title: 'Hidden objective', summary: 'Hidden in spoiler-free mode.', concealed: true });
  });
  it('a deliberate reveal shows one item only', () => {
    expect(displayText(o, 'safe', new Set(['gta-vi:x']), prot).title).toBe('SECRET');
    expect(displayText({ ...o, id: 'gta-vi:y' }, 'safe', new Set(['gta-vi:x']), { 'gta-vi:y': prot['gta-vi:x'] }).concealed).toBe(true);
  });
  it('stays concealed until the protected text has loaded', () => {
    expect(displayText(o, 'all', new Set(), null).concealed).toBe(true);
    expect(displayText(o, 'all', new Set(), prot).title).toBe('SECRET');
  });
});

describe('search', () => {
  const docs = [
    { title: 'Money guide', text: 'early game cash' },
    { title: 'Café locations', text: 'collectibles' },
    { title: 'Settings', text: 'money display options' },
  ];
  it('matches all words, ignores case and accents, ranks title hits first', () => {
    expect(search(docs, 'MONEY').map((d) => d.title)).toEqual(['Money guide', 'Settings']);
    expect(search(docs, 'cafe').map((d) => d.title)).toEqual(['Café locations']);
    expect(search(docs, 'money early').map((d) => d.title)).toEqual(['Money guide']);
    expect(search(docs, '   ')).toEqual([]);
  });

  const guide = [
    { title: 'Scuba diving and the metal detector', text: 'Exploration · Treasure diving opens up after Island Dreams.', keywords: "Take Kenton's boat: it always has scuba gear." },
    { title: 'Underwater discoveries (33)', text: 'Collectibles on the sea floor' },
    { title: 'Flip your car back over (or push a boat)', text: 'Controls' },
    { title: 'Standout boats, jet skis and aircraft', text: 'Rare vehicles' },
    { title: 'Gear Up', text: 'Mission' },
  ];
  it('word endings: "boats" finds "boat", "diving" finds "dive"', () => {
    expect(stem('diving')).toBe(stem('dive'));
    expect(stem('boats')).toBe(stem('boat'));
    expect(stem('shopping')).toBe('shop');
    expect(search(guide, 'boats').map((d) => d.title)).toContain('Flip your car back over (or push a boat)');
  });
  it('drops filler words but never empties the query', () => {
    expect(terms('how do I get the scuba gear')).toEqual(['scuba', 'gear']);
    expect(terms('the')).toEqual(['the']);
  });
  it('acceptance: "scuba" and "scuba gear" both reach the diving entry first', () => {
    expect(search(guide, 'scuba')[0]!.title).toBe('Scuba diving and the metal detector');
    expect(search(guide, 'scuba gear')[0]!.title).toBe('Scuba diving and the metal detector');
  });
  it('same-meaning words, partial words and small typos', () => {
    expect(search(guide, 'diving equipment')[0]!.title).toBe('Scuba diving and the metal detector');
    expect(search(guide, 'underwater')[0]!.title).toBe('Underwater discoveries (33)');
    expect(search(guide, 'scuba').map((d) => d.title)).toContain('Underwater discoveries (33)');
    expect(search(guide, 'metal det')[0]!.title).toBe('Scuba diving and the metal detector');
    expect(search(guide, 'detecter')[0]!.title).toBe('Scuba diving and the metal detector');
    // A partial word only counts at the end of the query (still typing) or from four letters.
    expect(search(guide, 'car')[0]!.title).toBe('Flip your car back over (or push a boat)');
    expect(search(guide, 'car').map((d) => d.title)).not.toContain('Scuba diving and the metal detector');
  });
  it('car words: tuning finds mod shops, NOS finds nitrous, sliding finds drifting', () => {
    const cars = [
      { title: 'Mod shops: which one to use, and what to do first', text: 'Tips' },
      { title: 'Nitrous boost: fit it, then hold the horn button while accelerating', text: 'Controls' },
      { title: 'How drifting works: handbrake, handling and drift cars', text: 'Tips' },
      { title: 'Enter a street race', text: 'Fun things to do' },
    ];
    expect(search(cars, 'tuning')[0]!.title).toBe('Mod shops: which one to use, and what to do first');
    expect(search(cars, 'upgrades')[0]!.title).toBe('Mod shops: which one to use, and what to do first');
    expect(search(cars, 'modding')[0]!.title).toBe('Mod shops: which one to use, and what to do first');
    expect(search(cars, 'NOS')[0]!.title).toBe('Nitrous boost: fit it, then hold the horn button while accelerating');
    expect(search(cars, 'sliding')[0]!.title).toBe('How drifting works: handbrake, handling and drift cars');
    expect(search(cars, 'racing').map((d) => d.title)).toContain('Enter a street race');
  });
  it('close matches when no result has every word, never mixed into the exact list', () => {
    const r = searchSplit(guide, 'gear shark');
    expect(r.exact).toEqual([]);
    expect(r.close.map((d) => d.title)).toContain('Gear Up');
    expect(searchSplit(guide, 'zzzz')).toEqual({ exact: [], close: [] });
  });
  it('did you mean: fixes a misspelt word from the titles, leaves known words alone', () => {
    expect(didYouMean(guide, 'scubba')).toBe('scuba');
    expect(didYouMean(guide, 'underwatr discoveries')).toBe('underwater discoveries');
    expect(didYouMean(guide, 'scuba gear')).toBeNull();
    expect(didYouMean(guide, 'qqqqqqq')).toBeNull();
  });
});

import { answerFromGuide, type AskDoc } from '../../src/lib/ask/retrieve';
describe('ASK guide search abstains instead of guessing', () => {
  const docs: AskDoc[] = [{ id: 'gta-vi:entry:x', kind: 'entry', title: 'GTA+ perks', text: 'Sell vehicles for 10% more.', category: 'Money', spoilerLevel: 'none',
    hasSpoilerDetails: false, verification: 'confirmed', answers: ['info', 'money'], sources: [], actions: [] }];
  it('unrelated question: no answer', () => {
    expect(answerFromGuide('Where is the best fishing spot?', docs, 'safe').coverage).toBe('none');
    expect(answerFromGuide('???', docs, 'safe').coverage).toBe('none');
  });
  it('related subject but different question: partial, not answered', () => {
    expect(answerFromGuide('Where do I find GTA+ perks?', docs, 'safe').coverage).toBe('partial');
  });
});
