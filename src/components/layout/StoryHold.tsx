import type { ReactNode } from 'react';

/**
 * One hold level (STORY.md "PACING"; src/lib/holds.ts): a sticky stack whose first child is the
 * section that holds, followed by a <StorySpacer /> and the rest of the page (the next hold level).
 * The trailing room gives the stack its hold length. `top` and the room height are set at runtime
 * by useStorySpacing().
 */
export function StoryHold({ children }: { children: ReactNode }) {
  return (
    <div className="story-hold">
      <div className="story-hold-stack">{children}</div>
      <div aria-hidden="true" className="story-hold-room" />
    </div>
  );
}
