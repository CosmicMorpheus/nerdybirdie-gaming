import { contextKey } from '../lib/progress/model';
import { tally } from '../lib/progress/totals';
import { GUIDES_CONTEXT } from '../lib/progress/contexts';
import type { Game } from '../lib/content/schema';
import { useProgress } from './useProgress';

type Section = { id: string; label: string; blurb: string; entryIds: string[] };
interface Props {
  gameId: string;
  base: string;
  categories: Section[];
  /** Goal hubs from game.json. Without them the board is one flat list, as before. */
  hubs?: NonNullable<Game['goalHubs']>;
  /** Links for a hub's `tools`, only for tools this game has. */
  toolLinks?: Partial<Record<'achievements' | 'map', { href: string; label: string }>>;
  /** Show the "Jump to a goal" chips above the hubs. Off where the page shows them itself (next to the search). */
  jump?: boolean;
}

/** Guide sections as a quest board, with your progress in each, grouped into goal hubs when the game has them. */
export default function GuideBoard({ gameId, base, categories, hubs = [], toolLinks = {}, jump = true }: Props) {
  const { progress, ready } = useProgress();
  const done = progress.contexts[contextKey(gameId, GUIDES_CONTEXT)]?.completed ?? {};
  const filled = categories.filter((c) => c.entryIds.length);
  const empty = categories.filter((c) => !c.entryIds.length);

  const card = (c: Section, H: 'h2' | 'h3') => {
    const t = tally(c.entryIds, done);
    return (
      <li key={c.id} class="quest">
        <a href={`${base}${c.id}/`} class="quest-link">
          <header>
            <H>{c.label}</H>
            {t.percent === 100 ? <span class="stamp">Cleared</span> : <span class="badge-px">{ready ? `${t.done}/${t.total}` : '…'}</span>}
          </header>
          <p class="small muted">{c.blurb}</p>
          <span class="bar" aria-hidden="true"><i style={{ width: `${t.percent ?? 0}%` }} /></span>
        </a>
      </li>
    );
  };
  const soon = empty.length > 0 && (
    <p class="small muted soon-line">Coming as we verify them: {empty.map((c, i) => <>{i ? ', ' : ''}<a href={`${base}${c.id}/`}>{c.label}</a></>)}.</p>
  );

  if (!hubs.length) return <><ul class="board">{filled.map((c) => card(c, 'h2'))}</ul>{soon}</>;

  const groups = hubs.map((h) => ({
    h,
    sections: h.categoryIds.map((id) => filled.find((c) => c.id === id)).filter((c): c is Section => !!c),
    tools: (h.tools ?? []).map((t) => toolLinks[t]).filter((l): l is { href: string; label: string } => !!l),
  })).filter((g) => g.sections.length || g.tools.length);
  const rest = filled.filter((c) => !hubs.some((h) => h.categoryIds.includes(c.id)));

  return (
    <>
      {jump && (
        <nav class="hub-jump" aria-label="Jump to a goal">
          {groups.map(({ h }) => <a key={h.id} class="chip" href={`#goal-${h.id}`}>{h.label}</a>)}
        </nav>
      )}
      {groups.map(({ h, sections, tools }) => (
        <section key={h.id} class="hub" aria-labelledby={`goal-${h.id}`}>
          <h2 id={`goal-${h.id}`} class="hub-h">{h.label}</h2>
          <p class="small muted hub-blurb">{h.blurb}</p>
          {sections.length > 0 && <ul class="board">{sections.map((c) => card(c, 'h3'))}</ul>}
          {tools.length > 0 && <p class="hub-tools">{tools.map((l) => <a key={l.href} class="btn btn-quiet" href={l.href}>{l.label} →</a>)}</p>}
        </section>
      ))}
      {rest.length > 0 && (
        <section class="hub" aria-labelledby="goal-more">
          <h2 id="goal-more" class="hub-h">More guides</h2>
          <ul class="board">{rest.map((c) => card(c, 'h3'))}</ul>
        </section>
      )}
      {soon}
    </>
  );
}
