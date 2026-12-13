import StoryChapter from './StoryChapter';
import { useProgress } from './useProgress';

/** The story question as its own island, for pages where the guide list isn't near the top (the guide index). */
export default function StoryAsk({ gameId, chapters }: { gameId: string; chapters: number }) {
  const state = useProgress();
  return <StoryChapter gameId={gameId} chapters={chapters} state={state} />;
}
