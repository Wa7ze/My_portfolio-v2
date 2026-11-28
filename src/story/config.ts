/**
 * Story tuning constants (STORY.md "Architecture": SMOOTHED SCRUB).
 *
 * STORY_SCRUB_SMOOTHING: seconds the scrubbed master timeline takes to catch up with the scroll
 * position (ScrollTrigger `scrub: <seconds>`). LENIS_LERP: Lenis' own scroll smoothing (0..1, higher =
 * snappier). The two stack, so they are tuned together; ?debug has live sliders for both.
 */
// Pass 4 (PACING): a moderate scrub in STORY.md's 1.2–1.5 band; tuned with `shoot-story.mjs feel`.
export const STORY_SCRUB_SMOOTHING = 1.3;
export const LENIS_LERP = 0.1;

/**
 * PACING: total scrollable length of the page, in viewport heights. Story progress maps 1:1 onto it,
 * so every section gets (range × this) vh of scroll at EVERY viewport and locale. The content is
 * stretched to this length with breathing room between content blocks (src/components/layout/
 * StorySpacer.tsx), never by speeding the story up.
 */
export const STORY_SCROLL_VH = 30;
/** Smallest breathing gap between content blocks (vh), even when the content alone is long. */
export const STORY_GAP_MIN_VH = 0.35;

/** Scene colour themes, in story order (STORY.md "Scene color themes"). */
export const THEMES = ['blue', 'green', 'orange', 'purple', 'red', 'yellow'] as const;
export type Theme = (typeof THEMES)[number];

/** Debug-only persistence of the tuning sliders. */
export const TUNING_KEYS = { scrub: 'story.scrub', lerp: 'story.lerp' } as const;

export function debugTuning(): { scrub: number; lerp: number } {
  const read = (k: string, d: number) => {
    try {
      const v = Number(window.localStorage.getItem(k));
      return Number.isFinite(v) && v > 0 ? v : d;
    } catch {
      return d;
    }
  };
  const debug = new URLSearchParams(window.location.search).has('debug');
  return debug
    ? { scrub: read(TUNING_KEYS.scrub, STORY_SCRUB_SMOOTHING), lerp: read(TUNING_KEYS.lerp, LENIS_LERP) }
    : { scrub: STORY_SCRUB_SMOOTHING, lerp: LENIS_LERP };
}
