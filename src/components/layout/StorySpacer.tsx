/**
 * The short gap between two content sections (STORY.md "PACING": half the old spacing, the next
 * section peeks in at the bottom). Height `--story-gap`, set by useStorySpacing().
 */
export function StorySpacer() {
  return <div aria-hidden="true" className="story-gap" />;
}
