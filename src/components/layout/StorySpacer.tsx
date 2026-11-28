/**
 * Breathing room between content blocks (STORY.md "PACING"): an empty, decorative gap where the
 * background story plays in full view. All gaps share one height (`--story-gap`), computed so the page
 * scrolls exactly STORY_SCROLL_VH viewport heights, whatever the content length, width or locale.
 */
export function StorySpacer() {
  return <div aria-hidden="true" className="story-gap" />;
}
