import { useState } from 'preact/hooks';
import { setPrefs } from '../lib/progress/model';
import { storyPosLabel, type StoryPos } from '../lib/story';
import type { ProgressState } from './useProgress';

interface Props {
  gameId: string;
  /** Highest chapter in the guide: the question offers Chapter 1 to this. */
  chapters: number;
  state: ProgressState;
}

/**
 * "Where are you in the story?" Asked once per game, answered with one tap, skippable, saved on this device only.
 * Once answered it shrinks to a single "Story: Up to Chapter 3 · Change" line. Renders nothing until saved
 * progress has been read, so returning players never see the question flash up.
 */
export default function StoryChapter({ gameId, chapters, state }: Props) {
  const { progress, update, ready } = state;
  const pos = progress.prefs.storyByGame[gameId];
  const [changing, setChanging] = useState(false);
  if (!ready || chapters < 1) return null;

  const choose = (v: StoryPos) => { update((p) => setPrefs(p, { storyByGame: { [gameId]: v } })); setChanging(false); };

  if (pos !== undefined && !changing) {
    return (
      <p class="story-line small" role="status">
        <span class="hud-label">Story</span> <strong>{storyPosLabel(pos)}</strong>
        {typeof pos === 'number' && <span class="muted"> · entries from later chapters are hidden</span>}
        {' '}<button type="button" class="linkish" onClick={() => setChanging(true)}>Change<span class="sr-only"> where you are in the story</span></button>
      </p>
    );
  }

  const nums = Array.from({ length: chapters }, (_, i) => i + 1);
  return (
    <section class="story-ask panel" aria-labelledby="story-ask-h">
      <h2 id="story-ask-h" class="story-ask-h">Where are you in the story?</h2>
      <p class="small muted">We'll hide guide entries from chapters you haven't reached yet. Saved on this device only; change it any time.</p>
      <div class="story-choices" role="group" aria-label="Your chapter">
        {nums.map((n) => (
          <button key={n} type="button" class="chip" aria-pressed={pos === n} onClick={() => choose(n)}>
            {n === 1 ? 'Just started (Chapter 1)' : `Chapter ${n}`}
          </button>
        ))}
        <button type="button" class="chip" aria-pressed={pos === 'done'} onClick={() => choose('done')}>Finished the story</button>
      </div>
      <p class="small">
        <button type="button" class="linkish" onClick={() => choose('all')}>Skip: show every chapter</button>
        {changing && <> · <button type="button" class="linkish" onClick={() => setChanging(false)}>Cancel</button></>}
      </p>
    </section>
  );
}
