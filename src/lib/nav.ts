import { mapData, publicObjectives } from './content/load';

/** Site-wide sections, the same for every game. Updates lives in the footer. */
export const SITE_NAV = [
  { href: '/games/', label: 'Games', key: 'games' },
  { href: '/community/', label: 'Community', key: 'community' },
  { href: '/progress/', label: 'My Progress', key: 'progress' },
] as const;

/** Keys of pages inside a game; on those, "Games" in the site nav stays highlighted. */
export const GAME_KEYS = ['overview', 'guides', 'map', 'achievements'] as const;

/** A game's own sections. Map and Achievements only once the game has them. */
export function gameLinks(gameId: string) {
  const g = `/games/${gameId}`;
  return [
    { href: `${g}/`, label: 'Overview', key: 'overview' },
    { href: `${g}/guides/`, label: 'Guides', key: 'guides' },
    ...(mapData(gameId) ? [{ href: `${g}/map/`, label: 'Map', key: 'map' }] : []),
    ...(publicObjectives(gameId).length ? [{ href: `${g}/achievements/`, label: 'Achievements', key: 'achievements' }] : []),
  ];
}
