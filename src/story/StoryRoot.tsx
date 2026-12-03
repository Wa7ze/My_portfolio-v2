import { lazy, Suspense } from 'react';
import { StoryStage } from './StoryStage';
import { isDebug, StoryProvider } from './useStoryProgress';

const DebugOverlay = lazy(() => import('./DebugOverlay'));

/**
 * The whole story, loaded as its own chunk (App.tsx: React.lazy) so the site shell parses and
 * renders first: the stage, the master timeline / scroll driver and, under ?debug, the overlay.
 */
export default function StoryRoot() {
  return (
    <StoryProvider>
      <StoryStage />
      {isDebug() && (
        <Suspense fallback={null}>
          <DebugOverlay />
        </Suspense>
      )}
    </StoryProvider>
  );
}
