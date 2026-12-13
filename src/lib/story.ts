/**
 * "Where are you in the story?": one answer per game, saved on the device with the rest of the progress.
 * A chapter number hides guide entries from later chapters; 'done' (finished the story) and 'all' (skipped the
 * question) show everything. No answer yet = everything shows, as before the setting existed.
 */
export type StoryPos = number | 'done' | 'all';

/** Highest chapter number we accept from storage or an import file. */
export const MAX_STORY_CHAPTER = 20;

export function isStoryPos(v: unknown): v is StoryPos {
  return v === 'done' || v === 'all' || (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_STORY_CHAPTER);
}

/** True when an entry belongs to a chapter the player hasn't reached. Entries with no chapter are never hidden. */
export function isLaterChapter(chapter: number | null | undefined, pos: StoryPos | undefined): boolean {
  return typeof pos === 'number' && typeof chapter === 'number' && chapter > pos;
}

/** Short description of the answer, for the "Story: …" line. */
export function storyPosLabel(pos: StoryPos): string {
  if (pos === 'done') return 'Finished the story';
  if (pos === 'all') return 'Showing every chapter';
  return `Up to Chapter ${pos}`;
}
