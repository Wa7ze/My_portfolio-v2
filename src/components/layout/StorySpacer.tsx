/**
 * The gap between two content sections (STORY.md "SECTION SPACING"): `max(6rem, 24vh)` in CSS. The
 * trip between two story scenes plays while it scrolls by.
 */
export function StorySpacer() {
  return <div aria-hidden="true" className="story-gap" />;
}
